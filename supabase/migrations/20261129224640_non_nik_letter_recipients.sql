-- Snapshot penerima surat Non-NIK; data penduduk tetap tidak diubah.
alter table public.surat_terbit
  add column if not exists is_unregistered boolean not null default false,
  add column if not exists kategori_penerima text,
  add column if not exists data_penerima_snapshot jsonb not null default '{}'::jsonb;

do $migration$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'surat_terbit_kategori_penerima_check'
      and conrelid = 'public.surat_terbit'::regclass
  ) then
    alter table public.surat_terbit
      add constraint surat_terbit_kategori_penerima_check
      check (
        kategori_penerima is null
        or kategori_penerima in (
          'penduduk_terdaftar',
          'belum_ber_nik',
          'penduduk_luar',
          'bayi_baru_lahir'
        )
      );
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'surat_terbit_snapshot_object_check'
      and conrelid = 'public.surat_terbit'::regclass
  ) then
    alter table public.surat_terbit
      add constraint surat_terbit_snapshot_object_check
      check (jsonb_typeof(data_penerima_snapshot) = 'object');
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'surat_terbit_unregistered_category_check'
      and conrelid = 'public.surat_terbit'::regclass
  ) then
    alter table public.surat_terbit
      add constraint surat_terbit_unregistered_category_check
      check (
        (is_unregistered = false)
        or (
          kategori_penerima is not null
          and kategori_penerima in ('belum_ber_nik','penduduk_luar','bayi_baru_lahir')
        )
      );
  end if;
end
$migration$;

comment on column public.surat_terbit.is_unregistered is
  'True bila identitas penerima dimasukkan sebagai Non-NIK dan tidak terhubung ke master penduduk.';
comment on column public.surat_terbit.kategori_penerima is
  'Kategori identitas penerima: penduduk_terdaftar, belum_ber_nik, penduduk_luar, atau bayi_baru_lahir.';
comment on column public.surat_terbit.data_penerima_snapshot is
  'Snapshot JSON identitas penerima saat surat diterbitkan; mempertahankan data historis saat data sumber berubah.';

create table if not exists public.penduduk_sementara (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete restrict,
  surat_terbit_id uuid not null unique references public.surat_terbit(id) on delete cascade,
  kategori_penerima text not null
    check (kategori_penerima in ('belum_ber_nik','penduduk_luar','bayi_baru_lahir')),
  nama_lengkap text not null,
  nomor_identitas text,
  data_identitas jsonb not null default '{}'::jsonb
    check (jsonb_typeof(data_identitas) = 'object'),
  status text not null default 'draft'
    check (status in ('draft','ditinjau','ditautkan','diarsipkan')),
  dibuat_oleh uuid not null references public.pengguna(id) on delete restrict,
  dibuat_pada timestamptz not null default now()
);

create index if not exists idx_penduduk_sementara_desa_dibuat
  on public.penduduk_sementara (desa_id, dibuat_pada desc);

alter table public.penduduk_sementara enable row level security;

revoke all on table public.penduduk_sementara from public, anon, authenticated;
grant select, insert on table public.penduduk_sementara to authenticated;

drop policy if exists penduduk_sementara_select_village_staff on public.penduduk_sementara;
create policy penduduk_sementara_select_village_staff
on public.penduduk_sementara
for select
to authenticated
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

drop policy if exists penduduk_sementara_insert_own_letter_snapshot on public.penduduk_sementara;
create policy penduduk_sementara_insert_own_letter_snapshot
on public.penduduk_sementara
for insert
to authenticated
with check (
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
  and exists (
    select 1
    from public.pengguna u
    where u.id = penduduk_sementara.dibuat_oleh
      and u.auth_user_id = (select auth.uid())
      and u.desa_id = penduduk_sementara.desa_id
      and u.status_akun = 'aktif'
  )
  and exists (
    select 1
    from public.surat_terbit s
    where s.id = penduduk_sementara.surat_terbit_id
      and s.desa_id = penduduk_sementara.desa_id
      and s.is_unregistered = true
      and s.kategori_penerima = penduduk_sementara.kategori_penerima
  )
);

comment on table public.penduduk_sementara is
  'Identitas Non-NIK sementara yang disimpan atas permintaan petugas dan selalu tertaut ke satu arsip surat. Tidak menggantikan tabel penduduk resmi.';
