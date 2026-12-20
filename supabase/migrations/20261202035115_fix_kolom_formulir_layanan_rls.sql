-- Restore scoped access for manual service-form fields.
-- Fields generated from Master Template remain writable only through controlled sync functions.

alter table public.kolom_formulir_layanan enable row level security;

revoke all on table public.kolom_formulir_layanan from public, anon;
grant select, insert, update, delete on table public.kolom_formulir_layanan to authenticated;

drop policy if exists kolom_formulir_layanan_select_service_staff
  on public.kolom_formulir_layanan;
create policy kolom_formulir_layanan_select_service_staff
on public.kolom_formulir_layanan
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
  and exists (
    select 1
    from public.jenis_layanan jl
    where jl.id = kolom_formulir_layanan.jenis_layanan_id
      and jl.desa_id = kolom_formulir_layanan.desa_id
  )
);

drop policy if exists kolom_formulir_layanan_manage_editors_insert
  on public.kolom_formulir_layanan;
create policy kolom_formulir_layanan_manage_editors_insert
on public.kolom_formulir_layanan
for insert
to authenticated
with check (
  private.has_active_village_role(
    desa_id,
    array[
      'administrator_platform',
      'sekretaris_desa',
      'kasi_pemerintahan'
    ]::text[]
  )
  and coalesce(sumber_template_surat, false) = false
  and template_token is null
  and exists (
    select 1
    from public.jenis_layanan jl
    where jl.id = kolom_formulir_layanan.jenis_layanan_id
      and jl.desa_id = kolom_formulir_layanan.desa_id
  )
  and (
    versi_jenis_layanan_id is null
    or exists (
      select 1
      from public.versi_jenis_layanan vjl
      where vjl.id = kolom_formulir_layanan.versi_jenis_layanan_id
        and vjl.desa_id = kolom_formulir_layanan.desa_id
        and vjl.jenis_layanan_id = kolom_formulir_layanan.jenis_layanan_id
    )
  )
);

drop policy if exists kolom_formulir_layanan_manage_editors_update
  on public.kolom_formulir_layanan;
create policy kolom_formulir_layanan_manage_editors_update
on public.kolom_formulir_layanan
for update
to authenticated
using (
  private.has_active_village_role(
    desa_id,
    array[
      'administrator_platform',
      'sekretaris_desa',
      'kasi_pemerintahan'
    ]::text[]
  )
  and coalesce(sumber_template_surat, false) = false
  and template_token is null
  and exists (
    select 1
    from public.jenis_layanan jl
    where jl.id = kolom_formulir_layanan.jenis_layanan_id
      and jl.desa_id = kolom_formulir_layanan.desa_id
  )
)
with check (
  private.has_active_village_role(
    desa_id,
    array[
      'administrator_platform',
      'sekretaris_desa',
      'kasi_pemerintahan'
    ]::text[]
  )
  and coalesce(sumber_template_surat, false) = false
  and template_token is null
  and exists (
    select 1
    from public.jenis_layanan jl
    where jl.id = kolom_formulir_layanan.jenis_layanan_id
      and jl.desa_id = kolom_formulir_layanan.desa_id
  )
  and (
    versi_jenis_layanan_id is null
    or exists (
      select 1
      from public.versi_jenis_layanan vjl
      where vjl.id = kolom_formulir_layanan.versi_jenis_layanan_id
        and vjl.desa_id = kolom_formulir_layanan.desa_id
        and vjl.jenis_layanan_id = kolom_formulir_layanan.jenis_layanan_id
    )
  )
);

drop policy if exists kolom_formulir_layanan_manage_editors_delete
  on public.kolom_formulir_layanan;
create policy kolom_formulir_layanan_manage_editors_delete
on public.kolom_formulir_layanan
for delete
to authenticated
using (
  private.has_active_village_role(
    desa_id,
    array[
      'administrator_platform',
      'sekretaris_desa',
      'kasi_pemerintahan'
    ]::text[]
  )
  and coalesce(sumber_template_surat, false) = false
  and template_token is null
  and exists (
    select 1
    from public.jenis_layanan jl
    where jl.id = kolom_formulir_layanan.jenis_layanan_id
      and jl.desa_id = kolom_formulir_layanan.desa_id
  )
);
