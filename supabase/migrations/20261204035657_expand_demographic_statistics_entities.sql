-- Extend statistical analysis to the mapped house/building entity.
alter table public.statistik_demografi
  drop constraint if exists statistik_demografi_basis_check;

alter table public.statistik_demografi
  add constraint statistik_demografi_basis_check
  check (basis_entitas in ('penduduk', 'kartu_keluarga', 'bangunan_rumah'));

comment on column public.statistik_demografi.basis_entitas is
  'Unit analisis: satu baris penduduk/NIK, satu kartu keluarga, atau satu polygon bangunan rumah.';