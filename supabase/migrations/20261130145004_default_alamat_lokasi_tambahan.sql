-- Snapshot wilayah nasional untuk lokasi aset, musyawarah, dan mutasi aset.
-- Nilai default kosong agar data lama tidak ditebak; formulir baru memilih Sukarami otomatis.

alter table public.aset_desa
  add column if not exists lokasi_wilayah jsonb not null default '{}'::jsonb;

alter table public.musyawarah_desa
  add column if not exists lokasi_wilayah jsonb not null default '{}'::jsonb;

alter table public.mutasi_aset
  add column if not exists lokasi_asal_wilayah jsonb not null default '{}'::jsonb,
  add column if not exists lokasi_tujuan_wilayah jsonb not null default '{}'::jsonb;

comment on column public.aset_desa.lokasi_wilayah is
  'Snapshot kode dan nama wilayah nasional untuk lokasi aset; lokasi_aset menyimpan patokan atau deskripsi rinci.';

comment on column public.musyawarah_desa.lokasi_wilayah is
  'Snapshot kode dan nama wilayah nasional untuk lokasi musyawarah; lokasi menyimpan nama tempat/patokan.';

comment on column public.mutasi_aset.lokasi_asal_wilayah is
  'Snapshot kode dan nama wilayah nasional untuk lokasi asal mutasi aset.';

comment on column public.mutasi_aset.lokasi_tujuan_wilayah is
  'Snapshot kode dan nama wilayah nasional untuk lokasi tujuan mutasi aset.';
