# e-planner — DLH Kabupaten Bengkalis

Aplikasi web perencanaan kinerja: **Pohon Kinerja** (mind map cascading), **Master Cascading**
(Visi → Misi → Tujuan RPJMD → Sasaran RPJMD → Tujuan DLH → Sasaran DLH → Program → Kegiatan → Sub Kegiatan → PK → Rencana Aksi,
beserta indikator, target per tahun, pagu, PJ), **Impor/Ekspor RENAKSI (.xlsx)**,
**Dashboard**, **Uji Keselarasan** (15 aturan otomatis, indikatif) dan **Cetak & Ekspor** (Excel, PNG/SVG, cetak A3, cadangan JSON).

## Arsitektur
- Frontend statis: `index.html`, `assets/` (JS vanilla; d3 & SheetJS dari jsDelivr + SRI)
- Backend: `api/index.php` (PHP 8 + PDO MySQL), sesi cookie HttpOnly/SameSite=Strict, header CSRF `X-Eplanner`
- Database: MySQL/MariaDB Hostinger — tabel dibuat & data contoh diisi otomatis pada permintaan pertama
- Hosting: Hostinger (paket Premium), deploy dari GitHub

## Pemasangan pertama
Buka `/install.php`, masukkan token pemasangan (diberikan terpisah; hanya hash-nya di repo), kredensial database, dan akun admin.
Halaman ini menulis `public_html/_private/config.php` lalu menonaktifkan dirinya.

## Konfigurasi server (TIDAK di-commit)
Salin `config.sample.php` ke salah satu lokasi berikut lalu isi kredensial:
1. `/home/<user>/domains/<domain>/eplanner-config.php` (di luar public_html — disarankan), atau
2. `public_html/_private/config.php` (diblokir `.htaccess`, di-ignore git)

## Peran
`admin` (semua + pengguna, pengaturan, reset/impor) · `editor` (ubah data) · `viewer` (baca)

> Data contoh hanya ilustrasi. Kode/nomenklatur wajib diverifikasi dengan Kepmendagri kodefikasi nomenklatur terbaru dan SIPD.
