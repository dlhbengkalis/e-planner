-- Jenis target indikator: 'Kumulatif' (dijumlahkan) atau 'Akhir Periode' (Positif: nilai tahun akhir). Kosong = otomatis menurut satuan.
alter table public.ep_indikator add column if not exists metode text;
