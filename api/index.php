<?php
/* e-planner DLH Kabupaten Bengkalis — API PHP + MySQL (Hostinger).
 * Satu titik masuk: POST api/?r=<rute> dengan badan JSON. Nama rute sama dengan lapisan data lama (Supabase).
 * Hak akses meniru RLS lama: viewer = baca, editor = ubah data, admin = semua + pengguna/pengaturan/log/reset. */
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

const LEVELS = ['visi', 'misi', 'tujuan_rpjmd', 'sasaran_rpjmd', 'tujuan', 'sasaran', 'program', 'kegiatan', 'subkegiatan', 'rencana_aksi'];
const PENDING_MSG = 'Akun Anda belum diaktifkan. Minta administrator e-planner mengaktifkan dan memberi peran.';

final class ApiError extends Exception {
    public int $status;
    public function __construct(string $m, int $status = 400) { parent::__construct($m); $this->status = $status; }
}

function cfg(): array {
    static $c = null;
    if ($c !== null) return $c;
    foreach ([__DIR__ . '/../../eplanner-config.php', __DIR__ . '/../_private/config.php'] as $f) {
        if (is_file($f)) { $c = require $f; return $c; }
    }
    throw new ApiError('Konfigurasi server belum dibuat (_private/config.php).', 500);
}

function db(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    $c = cfg();
    $pdo = new PDO(
        sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $c['db_host'] ?? '127.0.0.1', (int)($c['db_port'] ?? 3306), $c['db_name']),
        $c['db_user'], $c['db_pass'],
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false]
    );
    $pdo->exec("SET time_zone = '+00:00'");
    return $pdo;
}

function q(string $sql, array $p = []): PDOStatement { $s = db()->prepare($sql); $s->execute($p); return $s; }
function rows(string $sql, array $p = []): array { return q($sql, $p)->fetchAll(); }
function one(string $sql, array $p = []): ?array { $r = q($sql, $p)->fetch(); return $r === false ? null : $r; }
function now(): string { return gmdate('Y-m-d H:i:s'); }
function iso(?string $dt): ?string { return $dt ? str_replace(' ', 'T', $dt) . 'Z' : null; }
function nul($v): ?string { if ($v === null) return null; $v = trim((string)$v); return $v === '' ? null : $v; }
function js($v): string { return json_encode($v === null || $v === [] ? new stdClass() : $v, JSON_UNESCAPED_UNICODE); }
function jd(?string $s) { $v = $s ? json_decode($s, true) : null; return (is_array($v) && $v) ? $v : new stdClass(); }
function uuid4(): string { $b = random_bytes(16); $b[6] = chr((ord($b[6]) & 0x0f) | 0x40); $b[8] = chr((ord($b[8]) & 0x3f) | 0x80); return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($b), 4)); }
function ip(): string { return substr((string)($_SERVER['REMOTE_ADDR'] ?? ''), 0, 64); }

/* ---------- Sesi & peran ---------- */
function start_session(): void {
    session_name('EPSESS');
    session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'secure' => !empty($_SERVER['HTTPS']) || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https', 'httponly' => true, 'samesite' => 'Lax']);
    session_start();
}
function current_user(): ?array {
    static $u = false;
    if ($u !== false) return $u;
    $id = $_SESSION['uid'] ?? null;
    $u = $id ? one('SELECT * FROM ep_users WHERE id = ?', [$id]) : null;
    return $u;
}
function role(): ?string { $u = current_user(); return ($u && (int)$u['aktif'] === 1) ? $u['role'] : null; }
function need_login(): array {
    $u = current_user();
    if (!$u) throw new ApiError('Sesi berakhir.', 401);
    if ((int)$u['aktif'] !== 1) throw new ApiError(PENDING_MSG, 403);
    return $u;
}
function need_edit(): void { need_login(); if (!in_array(role(), ['admin', 'editor'], true)) throw new ApiError('Anda tidak berwenang untuk aksi ini.', 403); }
function need_admin(): void { need_login(); if (role() !== 'admin') throw new ApiError('Anda tidak berwenang untuk aksi ini.', 403); }
function user_out(array $u): array { return ['id' => $u['id'], 'username' => $u['email'], 'nama' => $u['nama'] !== '' ? $u['nama'] : $u['email'], 'jabatan' => $u['jabatan'], 'role' => $u['role']]; }

function logx(string $aksi, ?string $detail = null): void {
    try {
        $u = current_user();
        q('INSERT INTO ep_log (at, user_id, username, aksi, detail) VALUES (?,?,?,?,?)',
          [now(), $u['id'] ?? null, $u['email'] ?? null, $aksi, $detail !== null ? mb_substr($detail, 0, 500) : null]);
    } catch (Throwable $e) { /* log tidak kritis */ }
}

function settings() {
    $s = [];
    foreach (rows('SELECT k, v FROM ep_settings') as $r) $s[$r['k']] = $r['v'];
    return $s ?: new stdClass();
}

/* Pemutakhiran skema otomatis (sekali): kolom pj master + tabel indikator master */
function ensure_schema(): void {
    static $done = false;
    if ($done) return;
    $done = true;
    $v = one("SELECT v FROM ep_settings WHERE k = 'skema'");
    if ($v && (int)$v['v'] >= 2) return;
    $cols = array_column(rows('SHOW COLUMNS FROM ep_master'), 'Field');
    if (!in_array('pj', $cols, true)) db()->exec('ALTER TABLE ep_master ADD COLUMN pj TEXT NULL');
    db()->exec("CREATE TABLE IF NOT EXISTS ep_master_ind (
      id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
      master_id BIGINT NOT NULL,
      nama TEXT NOT NULL,
      satuan VARCHAR(100) NULL,
      jenis VARCHAR(10) NULL,
      formula TEXT NULL,
      urutan INT NOT NULL DEFAULT 0,
      KEY ep_master_ind_master (master_id),
      CONSTRAINT ep_master_ind_master_fk FOREIGN KEY (master_id) REFERENCES ep_master(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    q("INSERT INTO ep_settings (k, v) VALUES ('skema', '2') ON DUPLICATE KEY UPDATE v = VALUES(v)");
}

/* ---------- Bentuk keluaran (sama dengan Supabase/PostgREST) ---------- */
function cast_rows(array $rs, array $ints = [], array $bools = [], array $jsons = [], array $dates = []): array {
    foreach ($rs as &$r) {
        foreach ($ints as $k) if (array_key_exists($k, $r) && $r[$k] !== null) $r[$k] = (int)$r[$k];
        foreach ($bools as $k) if (array_key_exists($k, $r)) $r[$k] = (bool)(int)$r[$k];
        foreach ($jsons as $k) if (array_key_exists($k, $r)) $r[$k] = jd($r[$k]);
        foreach ($dates as $k) if (array_key_exists($k, $r)) $r[$k] = iso($r[$k]);
    }
    return $rs;
}

/* ---------- Validasi jenjang cascading (pengganti trigger ep_check_node) ---------- */
function check_node(array $row, ?int $id): void {
    if (!in_array($row['level'], LEVELS, true)) throw new ApiError('Level tidak dikenal.');
    if (trim((string)$row['kinerja']) === '') throw new ApiError('Pernyataan kinerja wajib diisi.');
    if ($row['parent_id'] === null) return;
    $p = one('SELECT level FROM ep_nodes WHERE id = ?', [$row['parent_id']]);
    if (!$p) throw new ApiError('Induk tidak ditemukan.');
    if (array_search($p['level'], LEVELS, true) >= array_search($row['level'], LEVELS, true)) throw new ApiError('Level induk harus lebih tinggi dari level node.');
    if ($id) {
        $cur = $row['parent_id']; $guard = 0;
        while ($cur !== null && $guard < 50) {
            if ((int)$cur === $id) throw new ApiError('Perpindahan menimbulkan siklus.');
            $r = one('SELECT parent_id FROM ep_nodes WHERE id = ?', [$cur]);
            $cur = $r ? $r['parent_id'] : null; $guard++;
        }
    }
}

function insert_tree(array $nodes, ?int $parent): int {
    $cnt = 0; $k = 0; $u = current_user();
    foreach ($nodes as $n) {
        $k++;
        $row = ['parent_id' => $parent, 'level' => (string)($n['level'] ?? ''), 'kinerja' => (string)($n['kinerja'] ?? '')];
        check_node($row, null);
        q('INSERT INTO ep_nodes (parent_id, level, kode, nomenklatur, kinerja, pj, pagu, pagu_renja, urutan, catatan, lokasi, sumber_dana, updated_at, updated_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)', [
            $parent, $row['level'], nul($n['kode'] ?? null), nul($n['nomenklatur'] ?? null), $row['kinerja'], nul($n['pj'] ?? null),
            js($n['pagu'] ?? null), js($n['pagu_renja'] ?? null), isset($n['urutan']) && $n['urutan'] !== null ? (int)$n['urutan'] : $k,
            nul($n['catatan'] ?? null), nul($n['lokasi'] ?? null), nul($n['sumber_dana'] ?? null), now(), $u['email'] ?? null,
        ]);
        $nid = (int)db()->lastInsertId(); $cnt++;
        foreach (($n['inds'] ?? []) as $i) {
            q('INSERT INTO ep_indikator (node_id, nama, satuan, jenis, baseline, targets, formula, sumber_data, urutan) VALUES (?,?,?,?,?,?,?,?,?)', [
                $nid, (string)($i['nama'] ?? ''), nul($i['satuan'] ?? null), in_array($i['jenis'] ?? null, ['impact', 'outcome', 'output'], true) ? $i['jenis'] : null,
                nul($i['baseline'] ?? null), js($i['targets'] ?? null), nul($i['formula'] ?? null), nul($i['sumber_data'] ?? null), (int)($i['urutan'] ?? 0),
            ]);
        }
        $cnt += insert_tree($n['children'] ?? [], $nid);
    }
    return $cnt;
}

/* Simpan baris (insert/update) dengan daftar kolom yang diizinkan */
function save_row(string $table, array $row, $id): int {
    $cols = array_keys($row);
    if ($id) {
        q("UPDATE $table SET " . implode(', ', array_map(fn($c) => "`$c` = ?", $cols)) . ' WHERE id = ?', [...array_values($row), (int)$id]);
        return (int)$id;
    }
    q("INSERT INTO $table (`" . implode('`, `', $cols) . '`) VALUES (' . implode(',', array_fill(0, count($cols), '?')) . ')', array_values($row));
    return (int)db()->lastInsertId();
}

function tx(callable $f) {
    $pdo = db(); $pdo->beginTransaction();
    try { $r = $f(); $pdo->commit(); return $r; } catch (Throwable $e) { $pdo->rollBack(); throw $e; }
}

/* ---------- Rute ---------- */
$R = [];

$R['me'] = function (array $b) {
    $u = current_user(); $s = [];
    try { $s = settings(); } catch (Throwable $e) { }
    if ($u && (int)$u['aktif'] !== 1) return ['ok' => true, 'user' => null, 'pending' => PENDING_MSG, 'settings' => $s];
    return ['ok' => true, 'user' => $u ? user_out($u) : null, 'settings' => $s];
};

$R['login'] = function (array $b) {
    q('DELETE FROM ep_login_attempts WHERE at < ?', [gmdate('Y-m-d H:i:s', time() - 900)]);
    $n = (int)one('SELECT COUNT(*) c FROM ep_login_attempts WHERE ip = ?', [ip()])['c'];
    if ($n >= 10) throw new ApiError('Terlalu banyak percobaan masuk. Coba lagi 15 menit lagi.', 429);
    $email = mb_strtolower(trim((string)($b['username'] ?? '')));
    $u = one('SELECT * FROM ep_users WHERE email = ?', [$email]);
    if (!$u || !password_verify((string)($b['password'] ?? ''), $u['pass_hash'])) {
        q('INSERT INTO ep_login_attempts (ip, at) VALUES (?,?)', [ip(), now()]);
        usleep(400000);
        throw new ApiError('Email atau kata sandi salah.', 401);
    }
    if ((int)$u['aktif'] !== 1) throw new ApiError(PENDING_MSG, 403);
    if (password_needs_rehash($u['pass_hash'], PASSWORD_DEFAULT)) q('UPDATE ep_users SET pass_hash = ? WHERE id = ?', [password_hash((string)$b['password'], PASSWORD_DEFAULT), $u['id']]);
    session_regenerate_id(true);
    $_SESSION['uid'] = $u['id'];
    q('UPDATE ep_users SET last_login = ? WHERE id = ?', [now(), $u['id']]);
    q('DELETE FROM ep_login_attempts WHERE ip = ?', [ip()]);
    logx('login');
    return ['ok' => true, 'user' => user_out($u), 'settings' => settings()];
};

$R['register'] = function (array $b) {
    $email = mb_strtolower(trim((string)($b['email'] ?? '')));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) throw new ApiError('Email tidak valid.');
    if (strlen((string)($b['password'] ?? '')) < 8) throw new ApiError('Kata sandi minimal 8 karakter.');
    if (one('SELECT id FROM ep_users WHERE email = ?', [$email])) throw new ApiError('Email sudah terdaftar.');
    $first = (int)one('SELECT COUNT(*) c FROM ep_users')['c'] === 0; // pengguna pertama menjadi admin aktif
    $nama = nul($b['nama'] ?? null) ?? explode('@', $email)[0];
    q('INSERT INTO ep_users (id, email, pass_hash, nama, role, aktif, created_at) VALUES (?,?,?,?,?,?,?)',
      [uuid4(), $email, password_hash((string)$b['password'], PASSWORD_DEFAULT), $nama, $first ? 'admin' : 'viewer', $first ? 1 : 0, now()]);
    return ['ok' => true, 'confirm' => false];
};

$R['logout'] = function (array $b) {
    $_SESSION = [];
    if (session_status() === PHP_SESSION_ACTIVE) session_destroy();
    return ['ok' => true];
};

$R['data'] = function (array $b) {
    need_login();
    ensure_schema();
    $nodes = cast_rows(rows('SELECT * FROM ep_nodes ORDER BY id'), ['id', 'parent_id', 'urutan'], [], ['pagu', 'pagu_renja'], ['updated_at']);
    $ind = cast_rows(rows('SELECT * FROM ep_indikator ORDER BY id'), ['id', 'node_id', 'urutan'], [], ['targets']);
    $master = cast_rows(rows('SELECT * FROM ep_master ORDER BY id'), ['id']);
    $mi = [];
    foreach (cast_rows(rows('SELECT id, master_id, nama, satuan, jenis, formula, urutan FROM ep_master_ind ORDER BY master_id, urutan, id'), ['id', 'master_id', 'urutan']) as $x) $mi[$x['master_id']][] = $x;
    foreach ($master as &$mm) $mm['inds'] = $mi[$mm['id']] ?? [];
    unset($mm);
    $pk = cast_rows(rows('SELECT * FROM ep_pk ORDER BY urutan, id'), ['id', 'tahun', 'urutan', 'atasan_id', 'p1_pegawai_id', 'p2_pegawai_id'], ['tampil_anggaran'], [], ['created_at']);
    $pkSub = cast_rows(rows('SELECT * FROM ep_pk_sub ORDER BY node_id'), ['pk_id', 'node_id', 'tahun']);
    $peg = cast_rows(rows('SELECT * FROM ep_pegawai ORDER BY urutan, id'), ['id', 'urutan'], ['aktif'], [], ['created_at']);
    return ['ok' => true, 'nodes' => $nodes, 'indikator' => $ind, 'settings' => settings(), 'master' => $master, 'pk' => $pk, 'pkSub' => $pkSub, 'pegawai' => $peg];
};

$R['node_save'] = function (array $b) {
    need_edit();
    $id = !empty($b['id']) ? (int)$b['id'] : null;
    $row = [
        'parent_id' => !empty($b['parent_id']) ? (int)$b['parent_id'] : null, 'level' => (string)($b['level'] ?? ''), 'kode' => nul($b['kode'] ?? null),
        'nomenklatur' => nul($b['nomenklatur'] ?? null), 'kinerja' => nul($b['kinerja'] ?? null), 'pj' => nul($b['pj'] ?? null),
        'pagu' => js($b['pagu'] ?? null), 'urutan' => (int)($b['urutan'] ?? 0), 'catatan' => nul($b['catatan'] ?? null),
    ];
    if (!$row['kinerja']) throw new ApiError('Pernyataan kinerja wajib diisi.');
    if (array_key_exists('pagu_renja', $b)) $row['pagu_renja'] = js($b['pagu_renja']);
    elseif (!$id) $row['pagu_renja'] = '{}';
    if (array_key_exists('lokasi', $b)) $row['lokasi'] = nul($b['lokasi']);
    if (array_key_exists('sumber_dana', $b)) $row['sumber_dana'] = nul($b['sumber_dana']);
    check_node($row, $id);
    $row['updated_at'] = now(); $row['updated_by'] = current_user()['email'];
    $id = save_row('ep_nodes', $row, $id);
    logx(!empty($b['id']) ? 'ubah_node' : 'tambah_node', "#$id {$row['kinerja']}");
    return ['ok' => true, 'id' => $id];
};

$R['node_delete'] = function (array $b) { need_edit(); q('DELETE FROM ep_nodes WHERE id = ?', [(int)$b['id']]); logx('hapus_node', '#' . (int)$b['id']); return ['ok' => true]; };

$R['ind_save'] = function (array $b) {
    need_edit();
    $row = [
        'node_id' => (int)($b['node_id'] ?? 0), 'nama' => nul($b['nama'] ?? null), 'satuan' => nul($b['satuan'] ?? null),
        'jenis' => in_array($b['jenis'] ?? null, ['impact', 'outcome', 'output'], true) ? $b['jenis'] : null,
        'baseline' => nul($b['baseline'] ?? null), 'targets' => js($b['targets'] ?? null), 'formula' => nul($b['formula'] ?? null),
        'sumber_data' => nul($b['sumber_data'] ?? null), 'urutan' => (int)($b['urutan'] ?? 0),
    ];
    if (!$row['nama']) throw new ApiError('Nama indikator wajib diisi.');
    if (!one('SELECT id FROM ep_nodes WHERE id = ?', [$row['node_id']])) throw new ApiError('Node tidak ditemukan.');
    return ['ok' => true, 'id' => save_row('ep_indikator', $row, $b['id'] ?? null)];
};

$R['ind_delete'] = function (array $b) { need_edit(); q('DELETE FROM ep_indikator WHERE id = ?', [(int)$b['id']]); return ['ok' => true]; };

$R['pk_save'] = function (array $b) {
    need_edit();
    $f = ['tahun', 'urutan', 'lampiran', 'unit', 'p1_nama', 'p1_nip', 'p1_pangkat', 'p1_jabatan', 'atasan_id', 'p1_pegawai_id', 'p2_pegawai_id', 'p2_nama', 'p2_nip', 'p2_pangkat', 'p2_jabatan', 'sasaran_label', 'tanggal'];
    $row = [];
    foreach ($f as $k) {
        if (!array_key_exists($k, $b)) continue;
        if (in_array($k, ['tahun', 'urutan'], true)) $row[$k] = (int)$b[$k];
        elseif (in_array($k, ['atasan_id', 'p1_pegawai_id', 'p2_pegawai_id'], true)) $row[$k] = !empty($b[$k]) ? (int)$b[$k] : null;
        else $row[$k] = nul($b[$k]);
    }
    if (array_key_exists('tampil_anggaran', $b)) $row['tampil_anggaran'] = $b['tampil_anggaran'] ? 1 : 0;
    if (isset($row['lampiran']) && !in_array($row['lampiran'], ['program', 'kegiatan', 'subkegiatan'], true)) $row['lampiran'] = 'subkegiatan';
    if (array_key_exists('lampiran', $row) && $row['lampiran'] === null) unset($row['lampiran']);
    if (empty($b['id']) && (empty($row['p1_nama']) || empty($row['p1_jabatan']))) throw new ApiError('Nama dan jabatan pihak pertama wajib diisi.');
    if (empty($b['id']) && !isset($row['tahun'])) throw new ApiError('Tahun wajib diisi.');
    if (empty($b['id'])) $row['created_at'] = now();
    $id = save_row('ep_pk', $row, $b['id'] ?? null);
    logx(!empty($b['id']) ? 'ubah_pk' : 'tambah_pk', "#$id " . ($row['p1_jabatan'] ?? ''));
    return ['ok' => true, 'id' => $id];
};

$R['pk_delete'] = function (array $b) { need_edit(); q('DELETE FROM ep_pk WHERE id = ?', [(int)$b['id']]); logx('hapus_pk', '#' . (int)$b['id']); return ['ok' => true]; };

$R['pk_subs_set'] = function (array $b) {
    need_edit();
    $pk = (int)$b['pk_id']; $tahun = (int)$b['tahun'];
    $ids = array_values(array_unique(array_map('intval', $b['node_ids'] ?? [])));
    tx(function () use ($pk, $tahun, $ids) {
        q('DELETE FROM ep_pk_sub WHERE pk_id = ?', [$pk]);
        if ($ids) {
            $in = implode(',', array_fill(0, count($ids), '?'));
            q("DELETE FROM ep_pk_sub WHERE tahun = ? AND node_id IN ($in)", [$tahun, ...$ids]);
            foreach ($ids as $nid) q('INSERT INTO ep_pk_sub (pk_id, node_id, tahun) VALUES (?,?,?)', [$pk, $nid, $tahun]);
        }
    });
    return ['ok' => true];
};

function pegawai_row(array $b, bool $withAll): array {
    $row = ['nama' => nul($b['nama'] ?? null), 'nip' => nul($b['nip'] ?? null), 'pangkat' => nul($b['pangkat'] ?? null), 'jabatan' => nul($b['jabatan'] ?? null)];
    foreach (['golongan', 'sub_unit', 'no_hp', 'email', 'ket'] as $k) if ($withAll || array_key_exists($k, $b)) $row[$k] = nul($b[$k] ?? null);
    return $row;
}

$R['pegawai_save'] = function (array $b) {
    need_edit();
    $row = pegawai_row($b, false);
    $row['urutan'] = (int)($b['urutan'] ?? 0);
    $row['aktif'] = (($b['aktif'] ?? true) === false) ? 0 : 1;
    if (!$row['nama'] || !$row['jabatan']) throw new ApiError('Nama dan jabatan wajib diisi.');
    if (empty($b['id'])) $row['created_at'] = now();
    $id = save_row('ep_pegawai', $row, $b['id'] ?? null);
    logx(!empty($b['id']) ? 'ubah_pegawai' : 'tambah_pegawai', "#$id {$row['nama']}");
    return ['ok' => true, 'id' => $id];
};

$R['pegawai_import'] = function (array $b) {
    need_edit();
    return tx(function () use ($b) {
        $ex = rows('SELECT id, nama, nip, urutan FROM ep_pegawai ORDER BY urutan, id');
        $byNip = []; $byNama = []; $urut = 0;
        foreach ($ex as $x) { if ($x['nip']) $byNip[$x['nip']] = $x; $byNama[mb_strtolower((string)$x['nama'])] = $x; $urut = max($urut, (int)$x['urutan']); }
        $baru = 0; $upd = 0;
        foreach (($b['rows'] ?? []) as $r) {
            $row = pegawai_row($r, true);
            if (!$row['nama']) continue;
            if (!$row['jabatan']) $row['jabatan'] = '-';
            $o = ($row['nip'] && isset($byNip[$row['nip']])) ? $byNip[$row['nip']] : ($byNama[mb_strtolower($row['nama'])] ?? null);
            if ($o) { save_row('ep_pegawai', $row, $o['id']); $upd++; }
            else { $row['urutan'] = !empty($r['urutan']) ? (int)$r['urutan'] : ++$urut; $row['aktif'] = 1; $row['created_at'] = now(); save_row('ep_pegawai', $row, null); $baru++; }
        }
        logx('impor_pegawai', "$baru baru, $upd diperbarui");
        return ['ok' => true, 'baru' => $baru, 'diperbarui' => $upd];
    });
};

$R['pegawai_delete'] = function (array $b) { need_edit(); q('DELETE FROM ep_pegawai WHERE id = ?', [(int)$b['id']]); logx('hapus_pegawai', '#' . (int)$b['id']); return ['ok' => true]; };

function master_ok(array $r): bool { return in_array($r['level'] ?? null, ['program', 'kegiatan', 'subkegiatan'], true) && nul($r['kode'] ?? null) && nul($r['nomenklatur'] ?? null); }

// Indikator master: [{nama, satuan, jenis (impact|outcome|output), formula}]; baris tanpa nama dilewati
function master_inds($a): array {
    $out = [];
    foreach ((is_array($a) ? $a : []) as $i) {
        if (!is_array($i) || !nul($i['nama'] ?? null)) continue;
        $out[] = ['nama' => nul($i['nama']), 'satuan' => nul($i['satuan'] ?? null), 'jenis' => in_array($i['jenis'] ?? null, ['impact', 'outcome', 'output'], true) ? $i['jenis'] : null, 'formula' => nul($i['formula'] ?? null)];
    }
    return $out;
}
function master_set_inds(int $mid, array $inds): void {
    q('DELETE FROM ep_master_ind WHERE master_id = ?', [$mid]);
    foreach ($inds as $k => $i) q('INSERT INTO ep_master_ind (master_id, nama, satuan, jenis, formula, urutan) VALUES (?,?,?,?,?,?)', [$mid, $i['nama'], $i['satuan'], $i['jenis'], $i['formula'], $k + 1]);
}
// Simpan satu baris master (upsert berdasarkan level+kode bila tanpa id); mengembalikan id
function master_upsert(array $row, $id): int {
    if ($id) { save_row('ep_master', $row, $id); return (int)$id; }
    q('INSERT INTO ep_master (level, kode, nomenklatur, pj) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE nomenklatur = VALUES(nomenklatur), pj = COALESCE(VALUES(pj), pj)', [$row['level'], $row['kode'], $row['nomenklatur'], $row['pj']]);
    return (int)one('SELECT id FROM ep_master WHERE level = ? AND kode = ?', [$row['level'], $row['kode']])['id'];
}

$R['master_save'] = function (array $b) {
    need_edit();
    ensure_schema();
    if (!master_ok($b)) throw new ApiError('Level, kode, dan nomenklatur wajib diisi.');
    $row = ['level' => $b['level'], 'kode' => nul($b['kode']), 'nomenklatur' => nul($b['nomenklatur']), 'pj' => nul($b['pj'] ?? null)];
    $id = tx(function () use ($b, $row) {
        $mid = master_upsert($row, !empty($b['id']) ? (int)$b['id'] : null);
        if (array_key_exists('inds', $b)) master_set_inds($mid, master_inds($b['inds']));
        return $mid;
    });
    return ['ok' => true, 'id' => $id];
};

$R['master_delete'] = function (array $b) { need_edit(); q('DELETE FROM ep_master WHERE id = ?', [(int)$b['id']]); return ['ok' => true]; };

$R['master_import'] = function (array $b) {
    need_edit();
    ensure_schema();
    $rs = array_values(array_filter($b['rows'] ?? [], 'master_ok'));
    tx(function () use ($rs) {
        foreach ($rs as $r) {
            $mid = master_upsert(['level' => $r['level'], 'kode' => nul($r['kode']), 'nomenklatur' => nul($r['nomenklatur']), 'pj' => nul($r['pj'] ?? null)], null);
            $inds = master_inds($r['inds'] ?? []);
            if ($inds) master_set_inds($mid, $inds); // indikator lama hanya diganti bila file memuat indikator untuk kode ini
        }
    });
    return ['ok' => true, 'n' => count($rs)];
};

$R['settings_save'] = function (array $b) {
    need_admin();
    $pa = (int)($b['periode_awal'] ?? 0); $pz = (int)($b['periode_akhir'] ?? 0); $ta = (int)($b['tahun_aktif'] ?? 0);
    if ($pa < 2000 || $pz < $pa || $pz - $pa > 9) throw new ApiError('Periode tidak valid (maks. 10 tahun).');
    if ($ta < $pa || $ta > $pz) throw new ApiError('Tahun aktif harus berada dalam periode.');
    foreach (['nama_instansi', 'nama_pemda', 'periode_awal', 'periode_akhir', 'tahun_aktif', 'dokumen'] as $k) {
        if (array_key_exists($k, $b)) q('INSERT INTO ep_settings (k, v) VALUES (?,?) ON DUPLICATE KEY UPDATE v = VALUES(v)', [$k, trim((string)$b[$k])]);
    }
    logx('ubah_pengaturan');
    return ['ok' => true, 'settings' => settings()];
};

// Mengganti seluruh data pohon (reset / muat contoh / pulihkan cadangan) — admin saja
$R['replace_all'] = function (array $b) {
    need_admin();
    $n = tx(function () use ($b) {
        q('DELETE FROM ep_nodes WHERE parent_id IS NULL'); // turunan ikut terhapus (ON DELETE CASCADE)
        q('DELETE FROM ep_nodes');
        $n = insert_tree($b['tree'] ?? [], null);
        q('INSERT INTO ep_settings (k, v) VALUES (?,?) ON DUPLICATE KEY UPDATE v = VALUES(v)', ['data_contoh', (string)($b['data_contoh'] ?? '0')]);
        return $n;
    });
    logx((string)($b['aksi'] ?? 'impor_data'), (string)($b['detail'] ?? ($n . ' node')));
    return ['ok' => true, 'nodes' => $n];
};

// Impor RENAKSI: items = [{sub_id, ras:[node rencana aksi]}]; sub kegiatan yang tidak ditemukan dilewati
$R['import_renaksi'] = function (array $b) {
    need_edit();
    $matched = tx(function () use ($b) {
        $m = 0;
        foreach (($b['items'] ?? []) as $it) {
            $sid = (int)($it['sub_id'] ?? 0);
            if (!$sid || !one("SELECT id FROM ep_nodes WHERE id = ? AND level = 'subkegiatan'", [$sid])) continue;
            $m++;
            q("DELETE FROM ep_nodes WHERE parent_id = ? AND level = 'rencana_aksi'", [$sid]);
            insert_tree($it['ras'] ?? [], $sid);
        }
        return $m;
    });
    logx('impor_renaksi', $matched . ' sub kegiatan, ' . (int)($b['n_ra'] ?? 0) . ' RA');
    return ['ok' => true, 'matched' => $matched];
};

$R['users'] = function (array $b) {
    need_admin();
    $rs = rows('SELECT id, email, nama, jabatan, role, aktif, last_login FROM ep_users ORDER BY created_at');
    return ['ok' => true, 'users' => array_map(fn($p) => ['id' => $p['id'], 'username' => $p['email'], 'nama' => $p['nama'], 'jabatan' => $p['jabatan'], 'role' => $p['role'], 'aktif' => (int)$p['aktif'], 'last_login' => iso($p['last_login'])], $rs)];
};

$R['user_save'] = function (array $b) {
    need_admin();
    $me = current_user();
    if (!in_array($b['role'] ?? '', ['admin', 'editor', 'viewer'], true)) throw new ApiError('Peran tidak valid.');
    if (($b['id'] ?? '') === $me['id'] && (($b['role'] ?? '') !== 'admin' || empty($b['aktif']))) throw new ApiError('Anda tidak dapat menurunkan peran atau menonaktifkan akun sendiri.');
    q('UPDATE ep_users SET nama = ?, jabatan = ?, role = ?, aktif = ? WHERE id = ?', [nul($b['nama'] ?? null) ?? '', nul($b['jabatan'] ?? null), $b['role'], !empty($b['aktif']) ? 1 : 0, (string)$b['id']]);
    logx('simpan_pengguna', (string)($b['username'] ?? ''));
    return ['ok' => true];
};

$R['user_delete'] = function (array $b) { // dinonaktifkan, tidak dihapus
    need_admin();
    if (($b['id'] ?? '') === current_user()['id']) throw new ApiError('Tidak dapat menonaktifkan akun sendiri.');
    q('UPDATE ep_users SET aktif = 0 WHERE id = ?', [(string)$b['id']]);
    logx('nonaktifkan_pengguna', (string)$b['id']);
    return ['ok' => true];
};

$R['password'] = function (array $b) {
    $u = need_login();
    if (!password_verify((string)($b['lama'] ?? ''), $u['pass_hash'])) throw new ApiError('Kata sandi lama salah.');
    if (strlen((string)($b['baru'] ?? '')) < 8) throw new ApiError('Kata sandi baru minimal 8 karakter.');
    q('UPDATE ep_users SET pass_hash = ? WHERE id = ?', [password_hash((string)$b['baru'], PASSWORD_DEFAULT), $u['id']]);
    logx('ganti_sandi');
    return ['ok' => true];
};

$R['log'] = function (array $b) {
    need_admin();
    $rs = rows('SELECT at, username, aksi, detail FROM ep_log ORDER BY id DESC LIMIT 200');
    foreach ($rs as &$l) $l['at'] = iso($l['at']);
    return ['ok' => true, 'log' => $rs];
};

/* ---------- Pemasangan & migrasi satu kali dari Supabase ---------- */
$R['_migrate'] = function (array $b) {
    $c = cfg();
    $tok = (string)($_SERVER['HTTP_X_MIGRATE_TOKEN'] ?? '');
    if (empty($c['migrate_token']) || !hash_equals((string)$c['migrate_token'], $tok)) throw new ApiError('Tidak dikenal.', 404);
    foreach (array_filter(array_map('trim', explode(';', (string)file_get_contents(__DIR__ . '/schema.sql')))) as $sql) {
        $sql = trim(preg_replace('/^--.*$/m', '', $sql));
        if ($sql !== '') db()->exec($sql);
    }
    $out = ['ok' => true, 'schema' => 'siap'];
    if ((int)one('SELECT COUNT(*) c FROM ep_users')['c'] > 0) { $out['import'] = 'dilewati (data sudah ada)'; return $out; }
    if (empty($c['supabase_url']) || empty($c['supabase_key']) || empty($c['export_token'])) { $out['import'] = 'tidak dikonfigurasi'; return $out; }

    $ch = curl_init(rtrim($c['supabase_url'], '/') . '/rest/v1/rpc/ep_export_all');
    curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 60,
        CURLOPT_HTTPHEADER => ['apikey: ' . $c['supabase_key'], 'Authorization: Bearer ' . $c['supabase_key'], 'Content-Type: application/json'],
        CURLOPT_POSTFIELDS => json_encode(['p_token' => $c['export_token']])]);
    $raw = curl_exec($ch); $code = curl_getinfo($ch, CURLINFO_HTTP_CODE); curl_close($ch);
    $d = json_decode((string)$raw, true);
    if ($code !== 200 || !is_array($d)) throw new ApiError('Gagal mengambil data dari Supabase (HTTP ' . $code . ').', 502);

    $dt = function ($v) { if (!$v) return null; try { return (new DateTime((string)$v))->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s'); } catch (Throwable $e) { return null; } };
    $bool = fn($v) => $v ? 1 : 0;
    $plan = [
        'ep_users' => ['profiles', fn($r) => ['id' => $r['id'], 'email' => mb_strtolower((string)$r['email']), 'pass_hash' => $r['pass_hash'] ?: password_hash(bin2hex(random_bytes(16)), PASSWORD_DEFAULT), 'nama' => (string)($r['nama'] ?? ''), 'jabatan' => $r['jabatan'] ?? null, 'role' => $r['role'], 'aktif' => $bool($r['aktif']), 'last_login' => $dt($r['last_login'] ?? null), 'created_at' => $dt($r['created_at']) ?? now()]],
        'ep_settings' => ['settings', fn($r) => ['k' => $r['k'], 'v' => $r['v']]],
        'ep_nodes' => ['nodes', fn($r) => ['id' => $r['id'], 'parent_id' => $r['parent_id'], 'level' => $r['level'], 'kode' => $r['kode'], 'nomenklatur' => $r['nomenklatur'], 'kinerja' => $r['kinerja'], 'pj' => $r['pj'], 'pagu' => js($r['pagu'] ?? null), 'urutan' => (int)$r['urutan'], 'catatan' => $r['catatan'], 'updated_at' => $dt($r['updated_at']) ?? now(), 'updated_by' => $r['updated_by'], 'pagu_renja' => js($r['pagu_renja'] ?? null), 'lokasi' => $r['lokasi'] ?? null, 'sumber_dana' => $r['sumber_dana'] ?? null]],
        'ep_indikator' => ['indikator', fn($r) => ['id' => $r['id'], 'node_id' => $r['node_id'], 'nama' => $r['nama'], 'satuan' => $r['satuan'], 'jenis' => $r['jenis'], 'baseline' => $r['baseline'], 'targets' => js($r['targets'] ?? null), 'formula' => $r['formula'], 'sumber_data' => $r['sumber_data'], 'urutan' => (int)$r['urutan']]],
        'ep_master' => ['master', fn($r) => ['id' => $r['id'], 'level' => $r['level'], 'kode' => $r['kode'], 'nomenklatur' => $r['nomenklatur']]],
        'ep_pegawai' => ['pegawai', fn($r) => ['id' => $r['id'], 'nama' => $r['nama'], 'nip' => $r['nip'], 'pangkat' => $r['pangkat'], 'jabatan' => $r['jabatan'], 'urutan' => (int)$r['urutan'], 'aktif' => $bool($r['aktif']), 'created_at' => $dt($r['created_at']) ?? now(), 'golongan' => $r['golongan'] ?? null, 'sub_unit' => $r['sub_unit'] ?? null, 'no_hp' => $r['no_hp'] ?? null, 'email' => $r['email'] ?? null, 'ket' => $r['ket'] ?? null]],
        'ep_pk' => ['pk', fn($r) => ['id' => $r['id'], 'tahun' => (int)$r['tahun'], 'urutan' => (int)$r['urutan'], 'lampiran' => $r['lampiran'], 'unit' => $r['unit'], 'p1_nama' => $r['p1_nama'], 'p1_nip' => $r['p1_nip'], 'p1_pangkat' => $r['p1_pangkat'], 'p1_jabatan' => $r['p1_jabatan'], 'atasan_id' => $r['atasan_id'], 'p2_nama' => $r['p2_nama'], 'p2_nip' => $r['p2_nip'], 'p2_pangkat' => $r['p2_pangkat'], 'p2_jabatan' => $r['p2_jabatan'], 'sasaran_label' => $r['sasaran_label'], 'tanggal' => $r['tanggal'], 'tampil_anggaran' => $bool($r['tampil_anggaran']), 'created_at' => $dt($r['created_at']) ?? now(), 'p1_pegawai_id' => $r['p1_pegawai_id'] ?? null, 'p2_pegawai_id' => $r['p2_pegawai_id'] ?? null]],
        'ep_pk_sub' => ['pk_sub', fn($r) => ['pk_id' => $r['pk_id'], 'node_id' => $r['node_id'], 'tahun' => (int)$r['tahun']]],
        'ep_log' => ['log', fn($r) => ['id' => $r['id'], 'at' => $dt($r['at']) ?? now(), 'user_id' => $r['user_id'], 'username' => $r['username'], 'aksi' => $r['aksi'], 'detail' => $r['detail']]],
    ];
    $counts = [];
    $pdo = db();
    $pdo->exec('SET FOREIGN_KEY_CHECKS = 0');
    $pdo->beginTransaction();
    try {
        foreach ($plan as $table => [$key, $map]) {
            q('DELETE FROM ' . $table);
            $n = 0;
            foreach (($d[$key] ?? []) as $r) { save_row($table, $map($r), null); $n++; }
            $counts[$table] = $n;
        }
        $pdo->commit();
    } catch (Throwable $e) { $pdo->rollBack(); $pdo->exec('SET FOREIGN_KEY_CHECKS = 1'); throw $e; }
    $pdo->exec('SET FOREIGN_KEY_CHECKS = 1');
    $out['import'] = $counts;
    return $out;
};

/* ---------- Dispatcher ---------- */
try {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') throw new ApiError('Metode tidak diizinkan.', 405);
    if (($_SERVER['HTTP_X_EP'] ?? '') !== '1') throw new ApiError('Permintaan ditolak.', 403); // penahan CSRF (header khusus)
    $r = (string)($_GET['r'] ?? '');
    if (!isset($R[$r])) throw new ApiError('Rute tidak dikenal: ' . $r, 404);
    $body = json_decode((string)file_get_contents('php://input'), true);
    if (!is_array($body)) $body = [];
    start_session();
    echo json_encode($R[$r]($body), JSON_UNESCAPED_UNICODE);
} catch (ApiError $e) {
    http_response_code($e->status);
    echo json_encode(['ok' => false, 'error' => $e->getMessage()], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('e-planner: ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    http_response_code(500);
    $m = $e->getMessage();
    if ($e instanceof PDOException && str_contains($m, 'foreign key')) $m = 'Data terkait tidak ditemukan atau masih dipakai.';
    elseif ($e instanceof PDOException && ($r ?? '') !== '_migrate') $m = 'Kesalahan basis data.';
    echo json_encode(['ok' => false, 'error' => $m], JSON_UNESCAPED_UNICODE);
}

