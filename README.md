# e-planner — DLH Kabupaten Bengkalis

Aplikasi web perencanaan kinerja: **Pohon Kinerja** atas → bawah
(Visi → Misi → Tujuan RPJMD → Sasaran RPJMD → Tujuan DLH → Sasaran DLH → Program → Kegiatan → Sub Kegiatan → Rencana Aksi),
**Pengisian Cascading** (indikator, target per tahun, pagu, PJ), **Impor/Ekspor RENAKSI (.xlsx)**, **Dashboard**,
**Uji Keselarasan** (17 aturan otomatis, indikatif) dan **Cetak & Ekspor** (Excel, PNG/SVG, cetak A3, cadangan JSON).

## Arsitektur
- Frontend statis di **GitHub Pages** (`eplanner.dlhbengkalis.id`, lihat `CNAME`); JS vanilla, d3, SheetJS & supabase-js dari jsDelivr + SRI.
- Backend **Supabase** (Postgres + Auth, RLS, fungsi RPC). Tambahan indikator & PJ Master: `supabase/migrasi_master_indikator.sql`; skema awal ada di riwayat git.
- Kunci di `assets/js/config.js` adalah *publishable key* (memang publik); akses data dijaga Row Level Security.

## Pengguna & peran
Pengguna mendaftar sendiri dari halaman masuk; akun **tidak aktif** sampai admin mengaktifkan dan memberi peran di menu Pengaturan.
`admin` (semua + pengguna, pengaturan, reset/impor) · `editor` (ubah data) · `viewer` (baca).

> Data contoh hanya ilustrasi. Kode/nomenklatur wajib diverifikasi dengan Kepmendagri kodefikasi nomenklatur terbaru dan SIPD.
