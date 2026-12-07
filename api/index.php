<?php
declare(strict_types=1);

require __DIR__ . '/lib/db.php';

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

$https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
session_name('EPSESS');
session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'secure' => $https, 'httponly' => true, 'samesite' => 'Strict']);
session_start();

function out($data, int $code = 200): never
{
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}
function fail(string $msg, int $code = 400): never { out(['ok' => false, 'error' => $msg], $code); }
function body(): array
{
    static $b = null;
    if ($b === null) {
        $b = json_decode(file_get_contents('php://input') ?: '[]', true);
        if (!is_array($b)) $b = [];
    }
    return $b;
}
function user(): ?array { return $_SESSION['user'] ?? null; }
function need(string ...$roles): array
{
    $u = user();
    if (!$u) fail('Sesi berakhir. Silakan masuk kembali.', 401);
    if ($roles && !in_array($u['role'], $roles, true)) fail('Anda tidak berwenang untuk aksi ini.', 403);
    return $u;
}
function str(?string $v, int $max = 1000): ?string
{
    if ($v === null) return null;
    $v = trim($v);
    return $v === '' ? null : mb_substr($v, 0, $max);
}
function logx(string $aksi, string $detail = ''): void
{
    ep_db()->prepare('INSERT INTO ep_log (username, aksi, detail) VALUES (?,?,?)')
        ->execute([user()['username'] ?? null, $aksi, mb_substr($detail, 0, 500)]);
}
function settings(): array
{
    $s = [];
    foreach (ep_db()->query('SELECT k, v FROM ep_settings') as $r) $s[$r['k']] = $r['v'];
    unset($s['schema_version']);
    return $s;
}

$r = $_GET['r'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];

// Perlindungan CSRF: semua permintaan POST wajib membawa header khusus (memicu preflight lintas domain)
if ($method === 'POST' && ($_SERVER['HTTP_X_EPLANNER'] ?? '') !== '1') fail('Permintaan tidak valid.', 400);

try {
    $db = ep_db();

    switch ($r) {
        case 'ping':
            out(['ok' => true, 'app' => 'e-planner', 'time' => date('c')]);

        case 'me':
            out(['ok' => true, 'user' => user(), 'settings' => user() ? settings() : ['nama_instansi' => settings()['nama_instansi'] ?? '']]);

        case 'login': {
            if ($method !== 'POST') fail('Metode salah', 405);
            $ip = $_SERVER['REMOTE_ADDR'] ?? '-';
            $st = $db->prepare('SELECT COUNT(*) FROM ep_login_attempts WHERE ip = ? AND at > (NOW() - INTERVAL 15 MINUTE)');
            $st->execute([$ip]);
            if ((int)$st->fetchColumn() >= 8) fail('Terlalu banyak percobaan. Coba lagi 15 menit lagi.', 429);
            $b = body();
            $st = $db->prepare('SELECT * FROM ep_users WHERE username = ? AND aktif = 1');
            $st->execute([trim((string)($b['username'] ?? ''))]);
            $u = $st->fetch();
            if (!$u || !password_verify((string)($b['password'] ?? ''), $u['password_hash'])) {
                $db->prepare('INSERT INTO ep_login_attempts (ip, at) VALUES (?, NOW())')->execute([$ip]);
                fail('Nama pengguna atau kata sandi salah.', 401);
            }
            $db->prepare('DELETE FROM ep_login_attempts WHERE ip = ?')->execute([$ip]);
            $db->prepare('UPDATE ep_users SET last_login = NOW() WHERE id = ?')->execute([$u['id']]);
            session_regenerate_id(true);
            $_SESSION['user'] = ['id' => (int)$u['id'], 'username' => $u['username'], 'nama' => $u['nama'], 'jabatan' => $u['jabatan'], 'role' => $u['role']];
            logx('login');
            out(['ok' => true, 'user' => $_SESSION['user'], 'settings' => settings()]);
        }

        case 'logout':
            $_SESSION = [];
            session_destroy();
            out(['ok' => true]);

        case 'data': {
            need();
            $nodes = $db->query('SELECT id, parent_id, level, kode, nomenklatur, kinerja, pj, pagu, urutan, catatan, updated_at, updated_by FROM ep_nodes ORDER BY urutan, id')->fetchAll();
            foreach ($nodes as &$n) {
                $n['id'] = (int)$n['id'];
                $n['parent_id'] = $n['parent_id'] === null ? null : (int)$n['parent_id'];
                $n['urutan'] = (int)$n['urutan'];
                $n['pagu'] = $n['pagu'] ? (json_decode($n['pagu'], true) ?: new stdClass) : new stdClass;
            }
            unset($n);
            $inds = $db->query('SELECT * FROM ep_indikator ORDER BY urutan, id')->fetchAll();
            foreach ($inds as &$i) {
                $i['id'] = (int)$i['id'];
                $i['node_id'] = (int)$i['node_id'];
                $i['urutan'] = (int)$i['urutan'];
                $i['targets'] = $i['targets'] ? (json_decode($i['targets'], true) ?: new stdClass) : new stdClass;
            }
            unset($i);
            out(['ok' => true, 'nodes' => $nodes, 'indikator' => $inds, 'settings' => settings()]);
        }

        case 'node_save': {
            $u = need('admin', 'editor');
            $b = body();
            $id = isset($b['id']) ? (int)$b['id'] : 0;
            $level = (string)($b['level'] ?? '');
            if (!in_array($level, EP_LEVELS, true)) fail('Level tidak dikenal.');
            $kinerja = str($b['kinerja'] ?? null, 1000);
            if (!$kinerja) fail('Pernyataan kinerja wajib diisi.');
            $parent = isset($b['parent_id']) && $b['parent_id'] !== '' && $b['parent_id'] !== null ? (int)$b['parent_id'] : null;
            if ($parent !== null) {
                $st = $db->prepare('SELECT level FROM ep_nodes WHERE id = ?');
                $st->execute([$parent]);
                $pl = $st->fetchColumn();
                if (!$pl) fail('Induk tidak ditemukan.');
                if (array_search($pl, EP_LEVELS, true) >= array_search($level, EP_LEVELS, true)) fail('Level induk harus lebih tinggi dari level node.');
                if ($id && $parent === $id) fail('Node tidak boleh menjadi induk dirinya sendiri.');
                // cegah siklus
                $cur = $parent;
                while ($cur && $id) {
                    if ($cur === $id) fail('Perpindahan menimbulkan siklus.');
                    $st = $db->prepare('SELECT parent_id FROM ep_nodes WHERE id = ?');
                    $st->execute([$cur]);
                    $cur = (int)$st->fetchColumn();
                }
            }
            $pagu = [];
            foreach ((array)($b['pagu'] ?? []) as $y => $v) {
                if (preg_match('/^\d{4}$/', (string)$y)) $pagu[(string)$y] = (float)$v;
            }
            $vals = [$parent, $level, str($b['kode'] ?? null, 60), str($b['nomenklatur'] ?? null, 500), $kinerja,
                str($b['pj'] ?? null, 200), $pagu ? json_encode($pagu) : null, (int)($b['urutan'] ?? 0), str($b['catatan'] ?? null, 5000), $u['username']];
            if ($id) {
                $vals[] = $id;
                $db->prepare('UPDATE ep_nodes SET parent_id=?, level=?, kode=?, nomenklatur=?, kinerja=?, pj=?, pagu=?, urutan=?, catatan=?, updated_by=? WHERE id=?')->execute($vals);
                logx('ubah_node', "#$id $kinerja");
            } else {
                $db->prepare('INSERT INTO ep_nodes (parent_id, level, kode, nomenklatur, kinerja, pj, pagu, urutan, catatan, updated_by) VALUES (?,?,?,?,?,?,?,?,?,?)')->execute($vals);
                $id = (int)$db->lastInsertId();
                logx('tambah_node', "#$id $kinerja");
            }
            out(['ok' => true, 'id' => $id]);
        }

        case 'node_delete': {
            need('admin', 'editor');
            $id = (int)(body()['id'] ?? 0);
            $db->prepare('DELETE FROM ep_nodes WHERE id = ?')->execute([$id]);
            logx('hapus_node', "#$id");
            out(['ok' => true]);
        }

        case 'ind_save': {
            need('admin', 'editor');
            $b = body();
            $id = isset($b['id']) ? (int)$b['id'] : 0;
            $node = (int)($b['node_id'] ?? 0);
            $nama = str($b['nama'] ?? null, 500);
            if (!$nama) fail('Nama indikator wajib diisi.');
            $st = $db->prepare('SELECT COUNT(*) FROM ep_nodes WHERE id = ?');
            $st->execute([$node]);
            if (!$st->fetchColumn()) fail('Node tidak ditemukan.');
            $t = [];
            foreach ((array)($b['targets'] ?? []) as $y => $v) {
                if (preg_match('/^\d{4}$/', (string)$y)) $t[(string)$y] = mb_substr(trim((string)$v), 0, 60);
            }
            $jenis = in_array($b['jenis'] ?? '', ['impact', 'outcome', 'output'], true) ? $b['jenis'] : null;
            $vals = [$node, $nama, str($b['satuan'] ?? null, 60), $jenis, str($b['baseline'] ?? null, 60), json_encode($t),
                str($b['formula'] ?? null, 1000), str($b['sumber_data'] ?? null, 300), (int)($b['urutan'] ?? 0)];
            if ($id) {
                $vals[] = $id;
                $db->prepare('UPDATE ep_indikator SET node_id=?, nama=?, satuan=?, jenis=?, baseline=?, targets=?, formula=?, sumber_data=?, urutan=? WHERE id=?')->execute($vals);
            } else {
                $db->prepare('INSERT INTO ep_indikator (node_id, nama, satuan, jenis, baseline, targets, formula, sumber_data, urutan) VALUES (?,?,?,?,?,?,?,?,?)')->execute($vals);
                $id = (int)$db->lastInsertId();
            }
            logx('simpan_indikator', "#$id $nama");
            out(['ok' => true, 'id' => $id]);
        }

        case 'ind_delete': {
            need('admin', 'editor');
            $id = (int)(body()['id'] ?? 0);
            $db->prepare('DELETE FROM ep_indikator WHERE id = ?')->execute([$id]);
            logx('hapus_indikator', "#$id");
            out(['ok' => true]);
        }

        case 'settings_save': {
            need('admin');
            $allowed = ['nama_instansi', 'nama_pemda', 'periode_awal', 'periode_akhir', 'tahun_aktif', 'dokumen'];
            $b = body();
            $pa = (int)($b['periode_awal'] ?? 0); $pz = (int)($b['periode_akhir'] ?? 0); $ta = (int)($b['tahun_aktif'] ?? 0);
            if ($pa < 2000 || $pz < $pa || $pz - $pa > 9) fail('Periode tidak valid (maks. 10 tahun).');
            if ($ta < $pa || $ta > $pz) fail('Tahun aktif harus berada dalam periode.');
            $st = $db->prepare('INSERT INTO ep_settings (k, v) VALUES (?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)');
            foreach ($allowed as $k) if (array_key_exists($k, $b)) $st->execute([$k, str((string)$b[$k], 300)]);
            logx('ubah_pengaturan');
            out(['ok' => true, 'settings' => settings()]);
        }

        case 'data_reset': {
            need('admin');
            $mode = body()['mode'] ?? '';
            if (!in_array($mode, ['kosong', 'contoh'], true)) fail('Mode tidak dikenal.');
            $db->exec('DELETE FROM ep_nodes');
            if ($mode === 'contoh') {
                require_once __DIR__ . '/lib/seed.php';
                ep_seed($db);
            }
            $db->prepare("INSERT INTO ep_settings (k, v) VALUES ('data_contoh', ?) ON DUPLICATE KEY UPDATE v = VALUES(v)")->execute([$mode === 'contoh' ? '1' : '0']);
            logx('reset_data', $mode);
            out(['ok' => true]);
        }

        case 'import': {
            need('admin');
            $b = body();
            $nodes = $b['nodes'] ?? null; $inds = $b['indikator'] ?? null;
            if (!is_array($nodes) || !is_array($inds)) fail('Berkas cadangan tidak valid.');
            $db->beginTransaction();
            $db->exec('DELETE FROM ep_nodes');
            $map = [];
            $byParent = [];
            foreach ($nodes as $n) $byParent[$n['parent_id'] ?? 0][] = $n;
            $insN = $db->prepare('INSERT INTO ep_nodes (parent_id, level, kode, nomenklatur, kinerja, pj, pagu, urutan, catatan, updated_by) VALUES (?,?,?,?,?,?,?,?,?,?)');
            $walk = function ($pid, $newPid) use (&$walk, &$map, $byParent, $insN, $db) {
                foreach ($byParent[$pid ?? 0] ?? [] as $n) {
                    if (!in_array($n['level'] ?? '', EP_LEVELS, true) || !str($n['kinerja'] ?? null)) continue;
                    $insN->execute([$newPid, $n['level'], str($n['kode'] ?? null, 60), str($n['nomenklatur'] ?? null, 500), str($n['kinerja'], 1000),
                        str($n['pj'] ?? null, 200), json_encode($n['pagu'] ?? new stdClass), (int)($n['urutan'] ?? 0), str($n['catatan'] ?? null, 5000), user()['username']]);
                    $map[$n['id']] = (int)$db->lastInsertId();
                    $walk($n['id'], $map[$n['id']]);
                }
            };
            $walk(null, null);
            $insI = $db->prepare('INSERT INTO ep_indikator (node_id, nama, satuan, jenis, baseline, targets, formula, sumber_data, urutan) VALUES (?,?,?,?,?,?,?,?,?)');
            foreach ($inds as $i) {
                if (!isset($map[$i['node_id'] ?? -1]) || !str($i['nama'] ?? null)) continue;
                $insI->execute([$map[$i['node_id']], str($i['nama'], 500), str($i['satuan'] ?? null, 60), $i['jenis'] ?? null, str($i['baseline'] ?? null, 60),
                    json_encode($i['targets'] ?? new stdClass), str($i['formula'] ?? null, 1000), str($i['sumber_data'] ?? null, 300), (int)($i['urutan'] ?? 0)]);
            }
            $db->exec("INSERT INTO ep_settings (k, v) VALUES ('data_contoh','0') ON DUPLICATE KEY UPDATE v='0'");
            $db->commit();
            logx('impor_data', count($map) . ' node');
            out(['ok' => true, 'nodes' => count($map)]);
        }

        case 'users': {
            need('admin');
            out(['ok' => true, 'users' => $db->query('SELECT id, username, nama, jabatan, role, aktif, last_login FROM ep_users ORDER BY id')->fetchAll()]);
        }

        case 'user_save': {
            $me = need('admin');
            $b = body();
            $id = (int)($b['id'] ?? 0);
            $username = strtolower(trim((string)($b['username'] ?? '')));
            if (!preg_match('/^[a-z0-9._-]{3,60}$/', $username)) fail('Nama pengguna 3–60 karakter: huruf kecil, angka, titik, minus, garis bawah.');
            $nama = str($b['nama'] ?? null, 120);
            if (!$nama) fail('Nama lengkap wajib diisi.');
            $role = in_array($b['role'] ?? '', ['admin', 'editor', 'viewer'], true) ? $b['role'] : 'viewer';
            $aktif = !empty($b['aktif']) ? 1 : 0;
            $pw = (string)($b['password'] ?? '');
            if ($pw !== '' && strlen($pw) < 8) fail('Kata sandi minimal 8 karakter.');
            if ($id === $me['id'] && ($role !== 'admin' || !$aktif)) fail('Anda tidak dapat menurunkan peran atau menonaktifkan akun sendiri.');
            try {
                if ($id) {
                    $db->prepare('UPDATE ep_users SET username=?, nama=?, jabatan=?, role=?, aktif=? WHERE id=?')
                       ->execute([$username, $nama, str($b['jabatan'] ?? null, 160), $role, $aktif, $id]);
                    if ($pw !== '') $db->prepare('UPDATE ep_users SET password_hash=? WHERE id=?')->execute([password_hash($pw, PASSWORD_DEFAULT), $id]);
                } else {
                    if ($pw === '') fail('Kata sandi wajib untuk pengguna baru.');
                    $db->prepare('INSERT INTO ep_users (username, nama, jabatan, role, aktif, password_hash) VALUES (?,?,?,?,?,?)')
                       ->execute([$username, $nama, str($b['jabatan'] ?? null, 160), $role, $aktif, password_hash($pw, PASSWORD_DEFAULT)]);
                }
            } catch (PDOException $e) {
                if ($e->getCode() === '23000') fail('Nama pengguna sudah dipakai.');
                throw $e;
            }
            logx('simpan_pengguna', $username);
            out(['ok' => true]);
        }

        case 'user_delete': {
            $me = need('admin');
            $id = (int)(body()['id'] ?? 0);
            if ($id === $me['id']) fail('Tidak dapat menghapus akun sendiri.');
            $db->prepare('DELETE FROM ep_users WHERE id = ?')->execute([$id]);
            logx('hapus_pengguna', "#$id");
            out(['ok' => true]);
        }

        case 'password': {
            $me = need();
            $b = body();
            $st = $db->prepare('SELECT password_hash FROM ep_users WHERE id = ?');
            $st->execute([$me['id']]);
            if (!password_verify((string)($b['lama'] ?? ''), (string)$st->fetchColumn())) fail('Kata sandi lama salah.');
            $baru = (string)($b['baru'] ?? '');
            if (strlen($baru) < 8) fail('Kata sandi baru minimal 8 karakter.');
            $db->prepare('UPDATE ep_users SET password_hash = ? WHERE id = ?')->execute([password_hash($baru, PASSWORD_DEFAULT), $me['id']]);
            logx('ganti_sandi');
            out(['ok' => true]);
        }

        case 'log': {
            need('admin');
            out(['ok' => true, 'log' => $db->query('SELECT at, username, aksi, detail FROM ep_log ORDER BY id DESC LIMIT 200')->fetchAll()]);
        }

        default:
            fail('Rute tidak dikenal.', 404);
    }
} catch (Throwable $e) {
    if (isset($db) && $db->inTransaction()) $db->rollBack();
    error_log('[e-planner] ' . $e->getMessage());
    $msg = ($e instanceof RuntimeException && !($e instanceof PDOException)) ? $e->getMessage() : 'Terjadi kesalahan pada server.';
    fail($msg, 500);
}
