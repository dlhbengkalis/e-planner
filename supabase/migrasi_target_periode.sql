-- e-planner: target periodik (bulanan, triwulan, semester) pada Master IKU/IKK.
-- Jalankan sekali di Supabase -> SQL Editor. Aman dijalankan berulang (idempotent).
-- Bentuk data: {"2026": {"b1": 10, ..., "b12": 10, "tw1": 30, ..., "tw4": 30, "sm1": 60, "sm2": 60}}
-- Target tahunan tetap di kolom "target"; target periodik hanya pelengkap (diisi manual).
alter table public.ep_iku add column if not exists target_periode jsonb not null default '{}'::jsonb;
