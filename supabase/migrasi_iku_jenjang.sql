-- Master IKU/IKK: baris indikator Eselon III/IV (salinan dari Cascading). jenjang NULL = IKU/IKK Eselon II.
alter table public.ep_iku add column if not exists jenjang text, add column if not exists node_id bigint;
create index if not exists ep_iku_ind_idx on public.ep_iku (ind_id);
