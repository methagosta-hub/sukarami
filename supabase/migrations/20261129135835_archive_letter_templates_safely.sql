-- Allow only the platform administrator to archive/restore letter templates.
-- Archived templates remain in the database so issued letters and signing history
-- retain their original template/version references.

alter table public.templat_surat
  add column if not exists diarsipkan_pada timestamptz,
  add column if not exists diarsipkan_oleh uuid references public.pengguna(id) on delete set null,
  add column if not exists alasan_pengarsipan text,
  add column if not exists aktif_sebelum_diarsipkan boolean;

create index if not exists templat_surat_archived_by_village_idx
  on public.templat_surat (desa_id, diarsipkan_pada)
  where diarsipkan_pada is not null;

drop policy if exists templat_surat_manage_template_editors on public.templat_surat;

create policy templat_surat_insert_template_editors
on public.templat_surat
for insert
to authenticated
with check (
  private.has_active_village_role(
    desa_id,
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan']::text[]
  )
  and diarsipkan_pada is null
  and diarsipkan_oleh is null
  and alasan_pengarsipan is null
  and aktif_sebelum_diarsipkan is null
  and (
    jenis_layanan_id is null
    or exists (
      select 1
      from public.jenis_layanan jl
      where jl.id = templat_surat.jenis_layanan_id
        and jl.desa_id = templat_surat.desa_id
    )
  )
);

create policy templat_surat_update_template_editors
on public.templat_surat
for update
to authenticated
using (
  private.has_active_village_role(
    desa_id,
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan']::text[]
  )
  and diarsipkan_pada is null
)
with check (
  private.has_active_village_role(
    desa_id,
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan']::text[]
  )
  and diarsipkan_pada is null
  and diarsipkan_oleh is null
  and alasan_pengarsipan is null
  and aktif_sebelum_diarsipkan is null
  and (
    jenis_layanan_id is null
    or exists (
      select 1
      from public.jenis_layanan jl
      where jl.id = templat_surat.jenis_layanan_id
        and jl.desa_id = templat_surat.desa_id
    )
  )
);

drop policy if exists versi_templat_surat_manage_template_editors on public.versi_templat_surat;

create policy versi_templat_surat_insert_template_editors
on public.versi_templat_surat
for insert
to authenticated
with check (
  private.has_active_village_role(
    desa_id,
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan']::text[]
  )
  and exists (
    select 1
    from public.templat_surat t
    where t.id = versi_templat_surat.templat_surat_id
      and t.desa_id = versi_templat_surat.desa_id
      and t.diarsipkan_pada is null
  )
);

create policy versi_templat_surat_update_template_editors
on public.versi_templat_surat
for update
to authenticated
using (
  private.has_active_village_role(
    desa_id,
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan']::text[]
  )
  and exists (
    select 1
    from public.templat_surat t
    where t.id = versi_templat_surat.templat_surat_id
      and t.desa_id = versi_templat_surat.desa_id
      and t.diarsipkan_pada is null
  )
)
with check (
  private.has_active_village_role(
    desa_id,
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan']::text[]
  )
  and exists (
    select 1
    from public.templat_surat t
    where t.id = versi_templat_surat.templat_surat_id
      and t.desa_id = versi_templat_surat.desa_id
      and t.diarsipkan_pada is null
  )
);

revoke delete on table public.templat_surat from authenticated;
revoke delete on table public.versi_templat_surat from authenticated;

create or replace function public.arsipkan_templat_surat(
  p_templat_id uuid,
  p_alasan text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor_id uuid;
  v_desa_id uuid;
  v_reason text;
begin
  select u.id, u.desa_id
    into v_actor_id, v_desa_id
  from public.pengguna u
  where u.auth_user_id = (select auth.uid())
    and u.status_akun = 'aktif'
  limit 1;

  if v_actor_id is null
     or not private.has_active_village_role(
       v_desa_id,
       array['administrator_platform']::text[]
     ) then
    raise exception 'Hanya Administrator Sistem yang dapat mengarsipkan template.';
  end if;

  v_reason := nullif(left(trim(coalesce(p_alasan, '')), 500), '');
  if v_reason is null then
    raise exception 'Alasan pengarsipan wajib diisi.';
  end if;

  update public.templat_surat t
  set diarsipkan_pada = statement_timestamp(),
      diarsipkan_oleh = v_actor_id,
      alasan_pengarsipan = v_reason,
      aktif_sebelum_diarsipkan = t.aktif,
      aktif = false,
      diperbarui_pada = statement_timestamp()
  where t.id = p_templat_id
    and t.desa_id = v_desa_id
    and t.diarsipkan_pada is null;

  if not found then
    raise exception 'Template tidak ditemukan, sudah diarsipkan, atau bukan milik desa Anda.';
  end if;
end;
$function$;

create or replace function public.pulihkan_templat_surat(
  p_templat_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor_id uuid;
  v_desa_id uuid;
begin
  select u.id, u.desa_id
    into v_actor_id, v_desa_id
  from public.pengguna u
  where u.auth_user_id = (select auth.uid())
    and u.status_akun = 'aktif'
  limit 1;

  if v_actor_id is null
     or not private.has_active_village_role(
       v_desa_id,
       array['administrator_platform']::text[]
     ) then
    raise exception 'Hanya Administrator Sistem yang dapat memulihkan template.';
  end if;

  update public.templat_surat t
  set aktif = coalesce(t.aktif_sebelum_diarsipkan, false),
      diarsipkan_pada = null,
      diarsipkan_oleh = null,
      alasan_pengarsipan = null,
      aktif_sebelum_diarsipkan = null,
      diperbarui_pada = statement_timestamp()
  where t.id = p_templat_id
    and t.desa_id = v_desa_id
    and t.diarsipkan_pada is not null;

  if not found then
    raise exception 'Template tidak ditemukan dalam arsip atau bukan milik desa Anda.';
  end if;
end;
$function$;

revoke all on function public.arsipkan_templat_surat(uuid, text) from public, anon;
revoke all on function public.pulihkan_templat_surat(uuid) from public, anon;
grant execute on function public.arsipkan_templat_surat(uuid, text) to authenticated;
grant execute on function public.pulihkan_templat_surat(uuid) to authenticated;