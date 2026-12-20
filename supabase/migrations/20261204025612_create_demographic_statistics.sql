-- Statistik Demografi yang dapat dikustomisasi dan dipakai sebagai layer tematik GIS.
-- Seluruh record dibatasi per desa; hanya Administrator System dapat mengelola definisi.

create table if not exists public.statistik_demografi (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  kode text not null,
  nama text not null,
  deskripsi text,
  basis_entitas text not null default 'kartu_keluarga',
  warna_tidak_terklasifikasi text not null default '#94a3b8',
  aktif boolean not null default true,
  tampil_di_peta boolean not null default false,
  urutan integer not null default 0,
  dibuat_oleh uuid references public.pengguna(id) on delete set null,
  diperbarui_oleh uuid references public.pengguna(id) on delete set null,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  constraint statistik_demografi_kode_unik unique (desa_id, kode),
  constraint statistik_demografi_id_desa_unik unique (id, desa_id),
  constraint statistik_demografi_kode_valid check (kode ~ '^[a-z0-9][a-z0-9_]{1,79}$'),
  constraint statistik_demografi_nama_tidak_kosong check (length(btrim(nama)) > 0),
  constraint statistik_demografi_basis_check check (basis_entitas in ('penduduk', 'kartu_keluarga')),
  constraint statistik_demografi_warna_check check (warna_tidak_terklasifikasi ~ '^#[0-9A-Fa-f]{6}$')
);

create table if not exists public.statistik_demografi_kategori (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  statistik_id uuid not null,
  kode text not null,
  nama text not null,
  warna text not null default '#2563eb',
  aturan jsonb not null default '{"logika":"semua","aturan":[]}'::jsonb,
  urutan integer not null default 0,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  constraint statistik_demografi_kategori_kode_unik unique (statistik_id, kode),
  constraint statistik_demografi_kategori_statistik_desa_fk
    foreign key (statistik_id, desa_id)
    references public.statistik_demografi(id, desa_id)
    on delete cascade,
  constraint statistik_demografi_kategori_nama_check check (length(btrim(nama)) > 0),
  constraint statistik_demografi_kategori_warna_check check (warna ~ '^#[0-9A-Fa-f]{6}$'),
  constraint statistik_demografi_kategori_aturan_object check (
    jsonb_typeof(aturan) = 'object'
    and aturan ? 'logika'
    and aturan ? 'aturan'
    and aturan->>'logika' in ('semua', 'salah_satu')
    and jsonb_typeof(aturan->'aturan') = 'array'
  )
);

create index if not exists statistik_demografi_desa_aktif_idx
  on public.statistik_demografi (desa_id, aktif, urutan);

create index if not exists statistik_demografi_kategori_parent_idx
  on public.statistik_demografi_kategori (desa_id, statistik_id, urutan);

alter table public.statistik_demografi enable row level security;
alter table public.statistik_demografi_kategori enable row level security;

grant select, insert, update, delete on public.statistik_demografi to authenticated;
grant select, insert, update, delete on public.statistik_demografi_kategori to authenticated;

drop policy if exists statistik_demografi_select_perangkat on public.statistik_demografi;
create policy statistik_demografi_select_perangkat
  on public.statistik_demografi
  for select to authenticated
  using (
    private.has_active_village_role(
      desa_id,
      array[
        'administrator_platform',
        'kepala_desa',
        'sekretaris_desa',
        'kasi_pemerintahan',
        'operator_desa',
        'petugas_pelayanan'
      ]::text[]
    )
  );

drop policy if exists statistik_demografi_manage_admin on public.statistik_demografi;
create policy statistik_demografi_manage_admin
  on public.statistik_demografi
  for all to authenticated
  using (private.has_active_village_role(desa_id, array['administrator_platform']::text[]))
  with check (private.has_active_village_role(desa_id, array['administrator_platform']::text[]));

drop policy if exists statistik_demografi_kategori_select_perangkat on public.statistik_demografi_kategori;
create policy statistik_demografi_kategori_select_perangkat
  on public.statistik_demografi_kategori
  for select to authenticated
  using (
    private.has_active_village_role(
      desa_id,
      array[
        'administrator_platform',
        'kepala_desa',
        'sekretaris_desa',
        'kasi_pemerintahan',
        'operator_desa',
        'petugas_pelayanan'
      ]::text[]
    )
  );

drop policy if exists statistik_demografi_kategori_manage_admin on public.statistik_demografi_kategori;
create policy statistik_demografi_kategori_manage_admin
  on public.statistik_demografi_kategori
  for all to authenticated
  using (private.has_active_village_role(desa_id, array['administrator_platform']::text[]))
  with check (private.has_active_village_role(desa_id, array['administrator_platform']::text[]));

comment on table public.statistik_demografi is
  'Definisi statistik demografi per desa; rumus kategorinya disimpan sebagai aturan terstruktur.';
comment on table public.statistik_demografi_kategori is
  'Kelompok hasil statistik demografi beserta rumus, warna, dan urutan prioritas GIS.';
