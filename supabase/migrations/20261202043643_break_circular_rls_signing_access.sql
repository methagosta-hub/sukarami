-- Break circular RLS evaluation between surat_terbit and alur_penandatanganan_surat.
-- Definer helpers are narrowly scoped to the authenticated delegated signer and verify
-- the active user, assigned workflow, unchanged document snapshot, and live mandate.

create or replace function private.current_user_has_mandated_letter_access(
  p_surat_terbit_id uuid,
  p_desa_id uuid,
  p_templat_surat_id uuid,
  p_file_path text,
  p_hash_dokumen text,
  p_allowed_flow_statuses text[],
  p_require_signed_proof boolean,
  p_signed_by uuid,
  p_signed_at timestamptz
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.pengguna actor
    join public.alur_penandatanganan_surat flow
      on flow.desa_id = actor.desa_id
     and flow.pejabat_penandatangan_id = actor.id
    where actor.auth_user_id = (select auth.uid())
      and actor.desa_id = p_desa_id
      and actor.status_akun = 'aktif'
      and flow.surat_terbit_id = p_surat_terbit_id
      and flow.desa_id = p_desa_id
      and flow.mandat_penandatangan_id is not null
      and flow.status = any(coalesce(p_allowed_flow_statuses, array[]::text[]))
      and flow.naskah_path = p_file_path
      and lower(flow.naskah_hash) = lower(p_hash_dokumen)
      and private.mandat_penandatangan_valid(
        flow.mandat_penandatangan_id,
        flow.desa_id,
        flow.pejabat_penandatangan_id,
        flow.pejabat_yang_diatasnamakan_id,
        p_templat_surat_id
      )
      and (
        not coalesce(p_require_signed_proof, false)
        or (
          flow.file_ttd_path is not null
          and flow.hash_file_ttd is not null
          and flow.ditandatangani_pada is not null
          and p_signed_by = actor.id
          and p_signed_at is not null
        )
      )
  );
$function$;

create or replace function private.current_user_can_read_mandated_signing_flow(
  p_alur_penandatanganan_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.alur_penandatanganan_surat flow
    join public.surat_terbit letter
      on letter.id = flow.surat_terbit_id
     and letter.desa_id = flow.desa_id
    join public.pengguna actor
      on actor.id = flow.pejabat_penandatangan_id
     and actor.desa_id = flow.desa_id
    where flow.id = p_alur_penandatanganan_id
      and actor.auth_user_id = (select auth.uid())
      and actor.status_akun = 'aktif'
      and flow.mandat_penandatangan_id is not null
      and flow.status in ('siap_ditandatangani','ditandatangani_fisik')
      and flow.naskah_path = letter.file_path
      and lower(flow.naskah_hash) = lower(letter.hash_dokumen)
      and private.mandat_penandatangan_valid(
        flow.mandat_penandatangan_id,
        flow.desa_id,
        flow.pejabat_penandatangan_id,
        flow.pejabat_yang_diatasnamakan_id,
        letter.templat_surat_id
      )
  );
$function$;

revoke all on function private.current_user_has_mandated_letter_access(
  uuid,uuid,uuid,text,text,text[],boolean,uuid,timestamptz
) from public, anon;
grant execute on function private.current_user_has_mandated_letter_access(
  uuid,uuid,uuid,text,text,text[],boolean,uuid,timestamptz
) to authenticated;

revoke all on function private.current_user_can_read_mandated_signing_flow(uuid)
  from public, anon;
grant execute on function private.current_user_can_read_mandated_signing_flow(uuid)
  to authenticated;

drop policy if exists surat_terbit_select_mandat_penandatangan
  on public.surat_terbit;
create policy surat_terbit_select_mandat_penandatangan
on public.surat_terbit
for select
to authenticated
using (
  private.current_user_has_mandated_letter_access(
    id,
    desa_id,
    templat_surat_id,
    file_path,
    hash_dokumen,
    array['siap_ditandatangani','ditandatangani_fisik']::text[],
    false,
    null,
    null
  )
);

drop policy if exists surat_terbit_update_mandat_penandatangan
  on public.surat_terbit;
create policy surat_terbit_update_mandat_penandatangan
on public.surat_terbit
for update
to authenticated
using (
  status_tanda_tangan = 'belum_ditandatangani'
  and private.current_user_has_mandated_letter_access(
    id,
    desa_id,
    templat_surat_id,
    file_path,
    hash_dokumen,
    array['ditandatangani_fisik']::text[],
    false,
    null,
    null
  )
)
with check (
  status_tanda_tangan = 'ditandatangani'
  and ditandatangani_pada is not null
  and private.current_user_has_mandated_letter_access(
    id,
    desa_id,
    templat_surat_id,
    file_path,
    hash_dokumen,
    array['ditandatangani_fisik']::text[],
    true,
    ditandatangani_oleh,
    ditandatangani_pada
  )
);

drop policy if exists alur_penandatangan_select_delegasi
  on public.alur_penandatanganan_surat;
create policy alur_penandatangan_select_delegasi
on public.alur_penandatanganan_surat
for select
to authenticated
using (
  private.current_user_can_read_mandated_signing_flow(id)
);

notify pgrst, 'reload schema';
