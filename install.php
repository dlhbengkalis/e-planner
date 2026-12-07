<?php
declare(strict_types=1);
/**
 * Pemasangan pertama e-planner: menulis _private/config.php (tidak masuk git).
 * Dilindungi token pemasangan (hanya hash-nya yang disimpan di repo) dan otomatis
 * nonaktif setelah konfigurasi ada.
 */
const SETUP_TOKEN_SHA256 = '6c10c85b43598af2ca2bf92591276389b543e55122cfe4852399f379d57e2c2f';
$cfgFile = __DIR__ . '/_private/config.php';
$outside = dirname(__DIR__) . '/eplanner-config.php';
header('Content-Type: text/html; charset=utf-8');
header('X-Frame-Options: DENY');
header('Cache-Control: no-store');
function h($s) { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }
if (is_file($cfgFile) || is_file($outside)) { http_response_code(403); exit('<p style="font-family:sans-serif">e-planner sudah terpasang. Halaman pemasangan dinonaktifkan.</p>'); }

$err = ''; $ok = false;
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $f = fn($k) => trim((string)($_POST[$k] ?? ''));
    if (!hash_equals(SETUP_TOKEN_SHA256, hash('sha256', $f('token')))) $err = 'Token pemasangan salah.';
    elseif (strlen($f('admin_password')) < 10) $err = 'Kata sandi admin minimal 10 karakter.';
    elseif (!preg_match('/^[a-z0-9._-]{3,60}$/', $f('admin_username'))) $err = 'Nama pengguna admin tidak valid.';
    else {
        $cfg = ['db_host' => '127.0.0.1', 'db_port' => 3306, 'db_name' => $f('db_name'), 'db_user' => $f('db_user'),
                 'db_pass' => (string)($_POST['db_pass'] ?? ''), 'admin_username' => $f('admin_username'), 'admin_password' => $f('admin_password')];
        try {
            new PDO("mysql:host=127.0.0.1;port=3306;dbname={$cfg['db_name']};charset=utf8mb4", $cfg['db_user'], $cfg['db_pass'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
            if (!is_dir(__DIR__ . '/_private')) mkdir(__DIR__ . '/_private', 0750, true);
            file_put_contents(__DIR__ . '/_private/.htaccess', "Require all denied\n");
            $php = "<?php\nreturn " . var_export($cfg, true) . ";\n";
            if (file_put_contents($cfgFile, $php, LOCK_EX) === false) throw new RuntimeException('Gagal menulis berkas konfigurasi.');
            @chmod($cfgFile, 0640);
            require __DIR__ . '/api/lib/db.php';
            ep_db(); // membuat tabel, admin, dan data contoh
            $ok = true;
        } catch (Throwable $e) {
            if (is_file($cfgFile)) @unlink($cfgFile);
            $err = ($e instanceof PDOException) ? 'Koneksi database gagal — periksa nama database, pengguna, dan kata sandi.' : $e->getMessage();
        }
    }
}
?><!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pemasangan e-planner</title>
<style>body{font-family:-apple-system,"Segoe UI",Inter,Roboto,sans-serif;background:#F3F6FA;margin:0;display:grid;place-items:center;min-height:100vh}form,.box{background:#fff;padding:28px;border-radius:14px;box-shadow:0 4px 16px rgba(15,23,42,.08);width:380px}label{display:block;font-size:13px;font-weight:600;margin:12px 0 5px}input{width:100%;box-sizing:border-box;padding:10px;border:1px solid #E3E8EF;border-radius:9px;font:inherit}button,a.b{margin-top:18px;width:100%;padding:11px;border:0;border-radius:9px;background:#006EFF;color:#fff;font-weight:600;font:inherit;cursor:pointer;display:block;text-align:center;text-decoration:none}.e{color:#DC2626;font-size:13px;margin-top:10px}h2{margin:0 0 4px}p{color:#64748B;font-size:13px}</style></head><body>
<?php if ($ok): ?><div class="box"><h2>Terpasang ✓</h2><p>Database, tabel, akun admin, dan data contoh sudah dibuat. Halaman ini kini nonaktif.</p><a class="b" href="./">Buka e-planner</a></div>
<?php else: ?><form method="post" autocomplete="off"><h2>Pemasangan e-planner</h2><p>Sekali saja. Konfigurasi disimpan di server, bukan di GitHub.</p>
<label>Token pemasangan</label><input name="token" type="password" required>
<label>Nama database</label><input name="db_name" value="<?=h($_POST['db_name'] ?? '')?>" required>
<label>Pengguna database</label><input name="db_user" value="<?=h($_POST['db_user'] ?? '')?>" required>
<label>Kata sandi database</label><input name="db_pass" type="password" required>
<label>Nama pengguna admin e-planner</label><input name="admin_username" value="<?=h($_POST['admin_username'] ?? 'admin')?>" required>
<label>Kata sandi admin (min. 10 karakter)</label><input name="admin_password" type="password" minlength="10" required>
<?php if ($err): ?><div class="e"><?=h($err)?></div><?php endif; ?>
<button type="submit">Pasang</button></form><?php endif; ?>
</body></html>
