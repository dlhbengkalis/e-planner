<?php
// Salin menjadi  ../eplanner-config.php  (satu tingkat DI ATAS public_html)
// atau  _private/config.php  (di dalam public_html, diblokir .htaccess & di-ignore git).
// JANGAN commit file berisi kredensial asli.
return [
    'db_host' => '127.0.0.1',
    'db_port' => 3306,
    'db_name' => 'u000000000_eplanner',
    'db_user' => 'u000000000_eplanner',
    'db_pass' => 'GANTI-DENGAN-SANDI-DATABASE',
    // Akun admin awal (dibuat sekali saat tabel pengguna masih kosong)
    'admin_username' => 'admin',
    'admin_password' => 'GANTI-MINIMAL-10-KARAKTER',
];
