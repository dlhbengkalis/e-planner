-- Total DPA per sub kegiatan (tahun, versi, kode). Dipakai PK sebagai sumber pagu (menggantikan Renja).
create or replace view public.ep_dpa_total with (security_invoker = true) as
select s.tahun, s.versi, s.kode, coalesce(sum(i.total), 0) as total
from public.ep_dpa_sub s
left join public.ep_dpa_rek r on r.sub_id = s.id
left join public.ep_dpa_item i on i.rek_id = r.id
group by s.tahun, s.versi, s.kode;
grant select on public.ep_dpa_total to authenticated;
