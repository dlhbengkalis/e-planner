<?php
declare(strict_types=1);

/**
 * e-planner — koneksi database, konfigurasi, dan migrasi skema.
 * Kredensial TIDAK disimpan di repo. File konfigurasi dicari di:
 *   1. env EPLANNER_CONFIG
 *   2. <folder domain>/eplanner-config.php   (di luar public_html — disarankan)
 *   3. <public_html>/_private/config.php     (diblokir .htaccess, di-ignore git)
 */

const EP_LEVELS = ['visi', 'misi', 'tujuan_rpjmd', 'sasaran_rpjmd', 'tujuan', 'sasaran', 'program', 'kegiatan', 'subkegiatan', 'pk', 'rencana_aksi'];

function ep_config(): array
{
    static $cfg = null;
    if ($cfg !== null) return $cfg;
    $candidates = array_filter([
        getenv('EPLANNER_CONFIG') ?: null,
        dirname(__DIR__, 3) . '/eplanner-config.php',
        dirname(__DIR__, 2) . '/_private/config.php',
    ]);
    foreach ($candidates as $path) {
        if (is_file($path)) {
            $cfg = require $path;
            if (is_array($cfg)) return $cfg;
        }
    }
    throw new RuntimeException('Konfigurasi e-planner belum dipasang di server.');
}

function ep_db(): PDO
{
    static $pdo = null;
    if ($pdo) return $pdo;
    $c = ep_config();
    $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',
        $c['db_host'] ?? '127.0.0.1', (int)($c['db_port'] ?? 3306), $c['db_name']);
    $pdo = new PDO($dsn, $c['db_user'], $c['db_pass'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    ep_migrate($pdo);
    return $pdo;
}

function ep_migrate(PDO $db): void
{
    $db->exec("CREATE TABLE IF NOT EXISTS ep_settings (
        k VARCHAR(60) PRIMARY KEY,
        v TEXT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    $ver = (int)($db->query("SELECT v FROM ep_settings WHERE k='schema_version'")->fetchColumn() ?: 0);
    if ($ver >= 1) return;

    $db->exec("CREATE TABLE IF NOT EXISTS ep_users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        username VARCHAR(60) NOT NULL UNIQUE,
        nama VARCHAR(120) NOT NULL,
        jabatan VARCHAR(160) NULL,
        role ENUM('admin','editor','viewer') NOT NULL DEFAULT 'viewer',
        password_hash VARCHAR(255) NOT NULL,
        aktif TINYINT(1) NOT NULL DEFAULT 1,
        last_login DATETIME NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    $db->exec("CREATE TABLE IF NOT EXISTS ep_nodes (
        id INT AUTO_INCREMENT PRIMARY KEY,
        parent_id INT NULL,
        level VARCHAR(20) NOT NULL,
        kode VARCHAR(60) NULL,
        nomenklatur VARCHAR(500) NULL,
        kinerja VARCHAR(1000) NOT NULL,
        pj VARCHAR(200) NULL,
        pagu TEXT NULL,
        urutan INT NOT NULL DEFAULT 0,
        catatan TEXT NULL,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        updated_by VARCHAR(60) NULL,
        INDEX idx_parent (parent_id),
        CONSTRAINT fk_ep_parent FOREIGN KEY (parent_id) REFERENCES ep_nodes(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    $db->exec("CREATE TABLE IF NOT EXISTS ep_indikator (
        id INT AUTO_INCREMENT PRIMARY KEY,
        node_id INT NOT NULL,
        nama VARCHAR(500) NOT NULL,
        satuan VARCHAR(60) NULL,
        jenis VARCHAR(20) NULL,
        baseline VARCHAR(60) NULL,
        targets TEXT NULL,
        formula VARCHAR(1000) NULL,
        sumber_data VARCHAR(300) NULL,
        urutan INT NOT NULL DEFAULT 0,
        INDEX idx_node (node_id),
        CONSTRAINT fk_ep_ind_node FOREIGN KEY (node_id) REFERENCES ep_nodes(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    $db->exec("CREATE TABLE IF NOT EXISTS ep_login_attempts (
        ip VARCHAR(64) NOT NULL,
        at DATETIME NOT NULL,
        INDEX idx_ip_at (ip, at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    $db->exec("CREATE TABLE IF NOT EXISTS ep_log (
        id INT AUTO_INCREMENT PRIMARY KEY,
        at DATETIME DEFAULT CURRENT_TIMESTAMP,
        username VARCHAR(60) NULL,
        aksi VARCHAR(60) NOT NULL,
        detail VARCHAR(500) NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    $defaults = [
        'nama_instansi' => 'Dinas Lingkungan Hidup Kabupaten Bengkalis',
        'nama_pemda' => 'Pemerintah Kabupaten Bengkalis',
        'periode_awal' => '2025',
        'periode_akhir' => '2029',
        'tahun_aktif' => '2026',
        'dokumen' => 'Renstra DLH 2025–2029',
        'data_contoh' => '1',
    ];
    $st = $db->prepare('INSERT IGNORE INTO ep_settings (k, v) VALUES (?, ?)');
    foreach ($defaults as $k => $v) $st->execute([$k, $v]);

    // Admin awal (password dari file konfigurasi server)
    $c = ep_config();
    $count = (int)$db->query('SELECT COUNT(*) FROM ep_users')->fetchColumn();
    if ($count === 0) {
        $pw = $c['admin_password'] ?? null;
        if (!$pw || strlen($pw) < 10) throw new RuntimeException('admin_password di konfigurasi minimal 10 karakter.');
        $db->prepare('INSERT INTO ep_users (username, nama, jabatan, role, password_hash) VALUES (?,?,?,?,?)')
           ->execute([$c['admin_username'] ?? 'admin', 'Administrator', 'Perencana', 'admin', password_hash($pw, PASSWORD_DEFAULT)]);
    }

    $nodes = (int)$db->query('SELECT COUNT(*) FROM ep_nodes')->fetchColumn();
    if ($nodes === 0) {
        require_once __DIR__ . '/seed.php';
        ep_seed($db);
    }

    $db->exec("INSERT INTO ep_settings (k, v) VALUES ('schema_version','1') ON DUPLICATE KEY UPDATE v='1'");
}
