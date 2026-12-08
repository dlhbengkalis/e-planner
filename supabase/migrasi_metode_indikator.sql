-- Opsional: simpan 'Metode Target Akhir Periode' (Kumulatif / Akhir Periode) per indikator untuk Tabel 4.2 Renstra.
-- Tanpa kolom ini, metode ditentukan otomatis (% dan Poin = Akhir Periode, selain itu Kumulatif).
alter table public.ep_indikator add column if not exists metode text check (metode is null or metode in ('Kumulatif','Akhir Periode'));
