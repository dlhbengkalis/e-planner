# e-planner — DLH Kabupaten Bengkalis

Aplikasi web perencanaan kinerja: **Pohon Kinerja** atas → bawah
(Visi → Misi → Tujuan RPJMD → Sasaran RPJMD → Tujuan DLH → Sasaran DLH → Program → Kegiatan → Sub Kegiatan → Rencana Aksi),
**Pengisian Cascading** (indikator, target per tahun, pagu, PJ), **Impor/Ekspor RENAKSI (.xlsx)**, **Dashboard**,
**Uji Keselarasan** (17 aturan otomatis, indikatif) dan **Cetak & Ekspor** (Excel, PNG/SVG, cetak A3, cadangan JSON).

## Arsitektur
- Semua di **Hostinger** (`eplanner.dlhbengkalis.id`): frontend statis (JS vanilla; d3 & SheetJS dari jsDelivr + SRI) dan API **PHP + MySQL** di `api/index.php`.
- Skema database: `api/schema.sql` (dibuat otomatis oleh rute `_migrate`). Akses web ke file ini diblokir `.htaccess`.
- Deployment: repo ini di-*pull* langsung ke `public_html` (cabang `main`).

## Konfigurasi server (tidak ada di repo)
`api/index.php` membaca konfigurasi dari file pertama yang ditemukan:
1. `../../eplanner-config.php` — di luar `public_html` (disarankan), atau
2. `_private/config.php` — di dalam `public_html`, diblokir `.htaccess`.

File itu mengembalikan array PHP berisi `db_host`, `db_port`, `db_name`, `db_user`, `db_pass` (opsional `migrate_token`).
**Jangan pernah commit file konfigurasi** — sudah tercantum di `.gitignore`.

## Pengguna & peran
Pengguna mendaftar sendiri dari halaman masuk; akun **tidak aktif** sampai admin mengaktifkan dan memberi peran di menu Pengaturan.
`admin` (semua + pengguna, pengaturan, reset/impor) · `editor` (ubah data) · `viewer` (baca).

> Data contoh hanya ilustrasi. Kode/nomenklatur wajib diverifikasi dengan Kepmendagri kodefikasi nomenklatur terbaru dan SIPD.
