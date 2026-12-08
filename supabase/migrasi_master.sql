-- Master Program / Kegiatan / Sub Kegiatan (lengkap dengan kode) untuk pilihan Nomenklatur di form.
-- Jalankan sekali di Supabase > SQL Editor.
create table if not exists public.ep_master (
  id bigint generated always as identity primary key,
  level text not null check (level in ('program','kegiatan','subkegiatan')),
  kode text not null,
  nomenklatur text not null,
  unique (level, kode)
);
alter table public.ep_master enable row level security;
drop policy if exists ep_master_sel on public.ep_master;
create policy ep_master_sel on public.ep_master for select to authenticated using ((select public.ep_role()) is not null);
drop policy if exists ep_master_ins on public.ep_master;
create policy ep_master_ins on public.ep_master for insert to authenticated with check ((select public.ep_role()) in ('admin','editor'));
drop policy if exists ep_master_upd on public.ep_master;
create policy ep_master_upd on public.ep_master for update to authenticated using ((select public.ep_role()) in ('admin','editor')) with check ((select public.ep_role()) in ('admin','editor'));
drop policy if exists ep_master_del on public.ep_master;
create policy ep_master_del on public.ep_master for delete to authenticated using ((select public.ep_role()) in ('admin','editor'));
