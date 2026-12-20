-- Favorit klasifikasi surat disimpan per akun perangkat desa.
-- Master klasifikasi tetap global; daftar favorit bersifat personal dan terikat pada desa.

create table if not exists public.favorit_klasifikasi_surat (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  pengguna_id uuid not null references public.pengguna(id) on delete cascade,
  klasifikasi_id uuid not null references public.klasifikasi_surat(id) on delete restrict,
  dibuat_pada timestamptz not null default now(),
  constraint favorit_klasifikasi_surat_pengguna_kode_key
    unique (pengguna_id, klasifikasi_id)
);

create index if not exists favorit_klasifikasi_surat_pengguna_idx
  on public.favorit_klasifikasi_surat (desa_id, pengguna_id, dibuat_pada desc);

alter table public.favorit_klasifikasi_surat enable row level security;

revoke all on table public.favorit_klasifikasi_surat from public, anon;
grant select, insert, delete on table public.favorit_klasifikasi_surat to authenticated;

drop policy if exists favorit_klasifikasi_surat_select_own
  on public.favorit_klasifikasi_surat;
create policy favorit_klasifikasi_surat_select_own
  on public.favorit_klasifikasi_surat
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.pengguna p
      where p.id = favorit_klasifikasi_surat.pengguna_id
        and p.desa_id = favorit_klasifikasi_surat.desa_id
        and p.auth_user_id = (select auth.uid())
        and p.status_akun = 'aktif'
    )
  );

drop policy if exists favorit_klasifikasi_surat_insert_own_leaf
  on public.favorit_klasifikasi_surat;
create policy favorit_klasifikasi_surat_insert_own_leaf
  on public.favorit_klasifikasi_surat
  for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.pengguna p
      where p.id = favorit_klasifikasi_surat.pengguna_id
        and p.desa_id = favorit_klasifikasi_surat.desa_id
        and p.auth_user_id = (select auth.uid())
        and p.status_akun = 'aktif'
    )
    and exists (
      select 1
      from public.klasifikasi_surat k
      where k.id = favorit_klasifikasi_surat.klasifikasi_id
        and k.aktif = true
        and k.penanda_placeholder = false
        and k.tingkat >= 3
        and not exists (
          select 1
          from public.klasifikasi_surat child
          where child.induk_id = k.id
            and child.aktif = true
        )
    )
  );

drop policy if exists favorit_klasifikasi_surat_delete_own
  on public.favorit_klasifikasi_surat;
create policy favorit_klasifikasi_surat_delete_own
  on public.favorit_klasifikasi_surat
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.pengguna p
      where p.id = favorit_klasifikasi_surat.pengguna_id
        and p.desa_id = favorit_klasifikasi_surat.desa_id
        and p.auth_user_id = (select auth.uid())
        and p.status_akun = 'aktif'
    )
  );
