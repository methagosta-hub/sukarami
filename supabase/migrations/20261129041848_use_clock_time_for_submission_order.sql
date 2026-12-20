-- Use wall-clock time for each new submission to keep retry/submission ordering
-- deterministic even when multiple workflow RPCs are exercised in one transaction.
create or replace function public.ajukan_penandatanganan_surat(
  p_surat_terbit_id uuid,
  p_pejabat_penandatangan_id uuid,
  p_catatan text default null
)
returns uuid
language plpgsql
set search_path = ''
as $function$
declare
  v_actor_id uuid;
  v_desa_id uuid;
  v_letter public.surat_terbit%rowtype;
  v_flow_id uuid;
  v_event_time timestamptz := clock_timestamp();
begin
  select u.id, u.desa_id into v_actor_id, v_desa_id
  from public.pengguna u
  where u.auth_user_id = (select auth.uid())
    and u.status_akun = 'aktif'
  limit 1;

  if v_actor_id is null then
    raise exception 'Profil pengguna aktif tidak ditemukan.';
  end if;

  if not private.has_active_village_role(
    v_desa_id,
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan']::text[]
  ) then
    raise exception 'Peran Anda tidak diizinkan mengajukan surat untuk penandatanganan.';
  end if;

  if not private.user_has_active_village_role(
    v_desa_id, p_pejabat_penandatangan_id,
    array['kepala_desa','sekretaris_desa']::text[]
  ) then
    raise exception 'Pejabat penandatangan tidak aktif atau tidak memiliki jabatan penandatangan yang sah pada desa ini.';
  end if;

  select * into v_letter
  from public.surat_terbit letter
  where letter.id = p_surat_terbit_id
    and letter.desa_id = v_desa_id
  for update;

  if not found then
    raise exception 'Surat tidak ditemukan pada desa ini.';
  end if;

  if v_letter.status_tanda_tangan <> 'belum_ditandatangani'
     or coalesce(v_letter.file_path,'') = ''
     or coalesce(v_letter.hash_dokumen,'') !~ '^[0-9a-fA-F]{64}$' then
    raise exception 'Surat belum memiliki PDF final dan hash dokumen yang valid, atau sudah ditandatangani/dibatalkan.';
  end if;

  perform set_config('app.penandatanganan_workflow','on',true);

  insert into public.alur_penandatanganan_surat (
    desa_id, surat_terbit_id, status, pejabat_penandatangan_id,
    diajukan_oleh, diajukan_pada, catatan_pengajuan,
    naskah_path, naskah_hash, dibuat_pada, diperbarui_pada
  ) values (
    v_desa_id, p_surat_terbit_id, 'diajukan', p_pejabat_penandatangan_id,
    v_actor_id, v_event_time, nullif(trim(coalesce(p_catatan,'')), ''),
    v_letter.file_path, lower(v_letter.hash_dokumen), v_event_time, v_event_time
  ) returning id into v_flow_id;

  insert into public.riwayat_penandatanganan_surat (
    desa_id, alur_penandatanganan_id, surat_terbit_id, tindakan,
    status_sebelumnya, status_baru, dilakukan_oleh, catatan, detail,
    dilakukan_pada
  ) values (
    v_desa_id, v_flow_id, p_surat_terbit_id, 'diajukan',
    null, 'diajukan', v_actor_id,
    coalesce(nullif(trim(coalesce(p_catatan,'')), ''), 'Surat diajukan untuk pemeriksaan penandatanganan.'),
    jsonb_build_object('naskah_hash', lower(v_letter.hash_dokumen)),
    v_event_time
  );

  perform set_config('app.penandatanganan_workflow','off',true);
  return v_flow_id;
end;
$function$;
