begin;

-- Indeks terpisah untuk kolom foreign key. Indeks komposit yang diawali
-- desa_id tidak menggantikan indeks pada FK yang kolomnya sendiri berada
-- di posisi kedua atau lebih pada indeks tersebut.
create index if not exists idx_layanan_template_surat_jenis_layanan_id
  on public.layanan_template_surat (jenis_layanan_id);
create index if not exists idx_layanan_template_surat_templat_surat_id
  on public.layanan_template_surat (templat_surat_id);

create index if not exists idx_permohonan_template_surat_permohonan_id
  on public.permohonan_template_surat (permohonan_id);
create index if not exists idx_permohonan_template_surat_surat_terbit_id
  on public.permohonan_template_surat (surat_terbit_id);
create index if not exists idx_permohonan_template_surat_templat_surat_id
  on public.permohonan_template_surat (templat_surat_id);
create index if not exists idx_permohonan_template_surat_versi_templat_id
  on public.permohonan_template_surat (versi_templat_id);

-- Kebijakan SELECT staf sudah mencakup para editor template.
-- Batasi kebijakan editor menjadi kebijakan tulis agar tidak terjadi
-- dua kebijakan permissive yang saling tumpang tindih pada SELECT.
drop policy if exists jenis_layanan_manage_template_editors on public.jenis_layanan;

create policy jenis_layanan_manage_template_editors_insert
on public.jenis_layanan
for insert
to authenticated
with check (
  private.has_active_village_role(
    desa_id,
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan']::text[]
  )
);

create policy jenis_layanan_manage_template_editors_update
on public.jenis_layanan
for update
to authenticated
using (
  private.has_active_village_role(
    desa_id,
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan']::text[]
  )
)
with check (
  private.has_active_village_role(
    desa_id,
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan']::text[]
  )
);

create policy jenis_layanan_manage_template_editors_delete
on public.jenis_layanan
for delete
to authenticated
using (
  private.has_active_village_role(
    desa_id,
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan']::text[]
  )
);

-- Pertahankan validasi relasi desa dan versi layanan pada operasi tulis.
drop policy if exists persyaratan_layanan_manage_template_editors on public.persyaratan_layanan;

create policy persyaratan_layanan_manage_template_editors_insert
on public.persyaratan_layanan
for insert
to authenticated
with check (
  private.has_active_village_role(
    desa_id,
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan']::text[]
  )
  and exists (
    select 1
    from public.jenis_layanan jl
    where jl.id = persyaratan_layanan.jenis_layanan_id
      and jl.desa_id = persyaratan_layanan.desa_id
  )
  and (
    versi_jenis_layanan_id is null
    or exists (
      select 1
      from public.versi_jenis_layanan vjl
      where vjl.id = persyaratan_layanan.versi_jenis_layanan_id
        and vjl.desa_id = persyaratan_layanan.desa_id
        and vjl.jenis_layanan_id = persyaratan_layanan.jenis_layanan_id
    )
  )
);

create policy persyaratan_layanan_manage_template_editors_update
on public.persyaratan_layanan
for update
to authenticated
using (
  private.has_active_village_role(
    desa_id,
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan']::text[]
  )
  and exists (
    select 1
    from public.jenis_layanan jl
    where jl.id = persyaratan_layanan.jenis_layanan_id
      and jl.desa_id = persyaratan_layanan.desa_id
  )
)
with check (
  private.has_active_village_role(
    desa_id,
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan']::text[]
  )
  and exists (
    select 1
    from public.jenis_layanan jl
    where jl.id = persyaratan_layanan.jenis_layanan_id
      and jl.desa_id = persyaratan_layanan.desa_id
  )
  and (
    versi_jenis_layanan_id is null
    or exists (
      select 1
      from public.versi_jenis_layanan vjl
      where vjl.id = persyaratan_layanan.versi_jenis_layanan_id
        and vjl.desa_id = persyaratan_layanan.desa_id
        and vjl.jenis_layanan_id = persyaratan_layanan.jenis_layanan_id
    )
  )
);

create policy persyaratan_layanan_manage_template_editors_delete
on public.persyaratan_layanan
for delete
to authenticated
using (
  private.has_active_village_role(
    desa_id,
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan']::text[]
  )
  and exists (
    select 1
    from public.jenis_layanan jl
    where jl.id = persyaratan_layanan.jenis_layanan_id
      and jl.desa_id = persyaratan_layanan.desa_id
  )
);

-- Satu kebijakan UPDATE mempertahankan dua jalur persetujuan yang
-- sebelumnya terpisah: pemeriksa dan pejabat penandatangan.
drop policy if exists alur_penandatanganan_update_assigned_signer
  on public.alur_penandatanganan_surat;
drop policy if exists alur_penandatanganan_update_reviewer
  on public.alur_penandatanganan_surat;

create policy alur_penandatanganan_update_signer_or_reviewer
on public.alur_penandatanganan_surat
for update
to authenticated
using (
  (
    status = 'siap_ditandatangani'
    and pejabat_penandatangan_id = (
      select u.id
      from public.pengguna u
      where u.auth_user_id = (select auth.uid())
        and u.desa_id = alur_penandatanganan_surat.desa_id
        and u.status_akun = 'aktif'
      limit 1
    )
    and private.has_active_village_role(
      desa_id,
      array['kepala_desa','sekretaris_desa']::text[]
    )
  )
  or
  (
    status = 'diajukan'
    and private.has_active_village_role(
      desa_id,
      array['administrator_platform','sekretaris_desa','kasi_pemerintahan']::text[]
    )
  )
)
with check (
  (
    status = 'ditandatangani_fisik'
    and metode_tanda_tangan = 'fisik'
    and ditandatangani_oleh = (
      select u.id
      from public.pengguna u
      where u.auth_user_id = (select auth.uid())
        and u.desa_id = alur_penandatanganan_surat.desa_id
        and u.status_akun = 'aktif'
      limit 1
    )
    and file_ttd_path is not null
    and hash_file_ttd is not null
    and ditandatangani_pada is not null
    and pejabat_penandatangan_id = (
      select u.id
      from public.pengguna u
      where u.auth_user_id = (select auth.uid())
        and u.desa_id = alur_penandatanganan_surat.desa_id
        and u.status_akun = 'aktif'
      limit 1
    )
    and private.has_active_village_role(
      desa_id,
      array['kepala_desa','sekretaris_desa']::text[]
    )
  )
  or
  (
    status = any(array['siap_ditandatangani','perlu_perbaikan','ditolak']::text[])
    and private.has_active_village_role(
      desa_id,
      array['administrator_platform','sekretaris_desa','kasi_pemerintahan']::text[]
    )
    and diperiksa_oleh = (
      select u.id
      from public.pengguna u
      where u.auth_user_id = (select auth.uid())
        and u.desa_id = alur_penandatanganan_surat.desa_id
        and u.status_akun = 'aktif'
      limit 1
    )
  )
);

-- SELECT umum tetap diberikan kepada staf yang ditetapkan pada kebijakan
-- select_village. Kebijakan editor hanya membatasi operasi tulis.
drop policy if exists layanan_template_surat_manage_editors
  on public.layanan_template_surat;

create policy layanan_template_surat_manage_editors_insert
on public.layanan_template_surat
for insert
to authenticated
with check (
  private.has_active_village_role(
    desa_id,
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan']::text[]
  )
);

create policy layanan_template_surat_manage_editors_update
on public.layanan_template_surat
for update
to authenticated
using (
  private.has_active_village_role(
    desa_id,
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan']::text[]
  )
)
with check (
  private.has_active_village_role(
    desa_id,
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan']::text[]
  )
);

create policy layanan_template_surat_manage_editors_delete
on public.layanan_template_surat
for delete
to authenticated
using (
  private.has_active_village_role(
    desa_id,
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan']::text[]
  )
);

commit;
