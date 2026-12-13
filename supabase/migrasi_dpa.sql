-- DPA (Dokumen Pelaksanaan Anggaran): salinan struktur RKA (ep_rka_sub / ep_rka_rek / ep_rka_item).
-- Data RKA disalin ke DPA lewat tombol "Salin dari RKA" di menu DPA; setelah itu DPA dapat diubah tanpa memengaruhi RKA.
-- Aman dijalankan ulang (if not exists). Tidak mengubah tabel RKA.
create table if not exists public.ep_dpa_sub  (like public.ep_rka_sub  including all);
create table if not exists public.ep_dpa_rek  (like public.ep_rka_rek  including all);
create table if not exists public.ep_dpa_item (like public.ep_rka_item including all);

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'ep_dpa_rek_sub_fk') then
    alter table public.ep_dpa_rek add constraint ep_dpa_rek_sub_fk foreign key (sub_id) references public.ep_dpa_sub(id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'ep_dpa_item_rek_fk') then
    alter table public.ep_dpa_item add constraint ep_dpa_item_rek_fk foreign key (rek_id) references public.ep_dpa_rek(id) on delete cascade;
  end if;
end $$;

create index if not exists ep_dpa_sub_per_idx  on public.ep_dpa_sub  (tahun, versi);
create index if not exists ep_dpa_rek_sub_idx  on public.ep_dpa_rek  (sub_id);
create index if not exists ep_dpa_item_rek_idx on public.ep_dpa_item (rek_id);

do $$ declare t text; begin
  foreach t in array array['ep_dpa_sub','ep_dpa_rek','ep_dpa_item'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t||'_sel', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select public.ep_role()) is not null)', t||'_sel', t);
    execute format('drop policy if exists %I on public.%I', t||'_ins', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select public.ep_role()) in (''admin'',''editor''))', t||'_ins', t);
    execute format('drop policy if exists %I on public.%I', t||'_upd', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select public.ep_role()) in (''admin'',''editor'')) with check ((select public.ep_role()) in (''admin'',''editor''))', t||'_upd', t);
    execute format('drop policy if exists %I on public.%I', t||'_del', t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select public.ep_role()) in (''admin'',''editor''))', t||'_del', t);
  end loop;
end $$;
