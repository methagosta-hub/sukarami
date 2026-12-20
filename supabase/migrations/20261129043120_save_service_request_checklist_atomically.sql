-- Persist a full service-requirement checklist and its audit action atomically.

create or replace function public.simpan_pemeriksaan_persyaratan_permohonan(
  p_permohonan_id uuid,
  p_checklist jsonb
)
returns uuid
language plpgsql
set search_path = ''
as $function$
declare
  v_actor_id uuid;
  v_desa_id uuid;
  v_request public.permohonan_layanan%rowtype;
  v_expected_count integer := 0;
  v_payload_count integer := 0;
  v_required_count integer := 0;
  v_complete_count integer := 0;
  v_payload jsonb;
  v_event_time timestamptz := clock_timestamp();
begin
  select u.id,u.desa_id into v_actor_id,v_desa_id
  from public.pengguna u
  where u.auth_user_id=(select auth.uid())
    and u.status_akun='aktif'
  limit 1;

  if v_actor_id is null or not private.has_active_village_role(
    v_desa_id,
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan']::text[]
  ) then
    raise exception 'Akun Anda tidak memiliki kewenangan memeriksa persyaratan permohonan.';
  end if;

  if p_checklist is null or jsonb_typeof(p_checklist) is distinct from 'array' then
    raise exception 'Format checklist persyaratan tidak valid.';
  end if;

  select * into v_request
  from public.permohonan_layanan req
  where req.id=p_permohonan_id and req.desa_id=v_desa_id
  for update;

  if not found or v_request.status_permohonan not in (
    'diajukan','verifikasi_rt_rw','verifikasi_desa','perlu_perbaikan','menunggu_persetujuan'
  ) then
    raise exception 'Permohonan tidak ditemukan atau sudah melewati tahap pemeriksaan persyaratan.';
  end if;

  select count(*) into v_expected_count
  from public.persyaratan_layanan r
  where r.desa_id=v_desa_id
    and r.jenis_layanan_id=v_request.jenis_layanan_id
    and r.aktif=true;

  v_payload_count := jsonb_array_length(p_checklist);

  if v_expected_count = 0 or v_payload_count <> v_expected_count then
    raise exception 'Checklist harus memuat seluruh persyaratan aktif (% item).', v_expected_count;
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_checklist) item(value)
    left join public.persyaratan_layanan r
      on r.id::text=item.value->>'persyaratanId'
     and r.desa_id=v_desa_id
     and r.jenis_layanan_id=v_request.jenis_layanan_id
     and r.aktif=true
    where r.id is null
       or coalesce(item.value->>'wajib','false')::boolean is distinct from r.wajib
       or coalesce(item.value->>'status','') not in ('belum_diperiksa','lengkap','tidak_lengkap','tidak_berlaku')
  ) then
    raise exception 'Checklist mengandung persyaratan, kewajiban, atau status yang tidak valid.';
  end if;

  if (
    select count(distinct item.value->>'persyaratanId')
    from jsonb_array_elements(p_checklist) item(value)
  ) <> v_payload_count then
    raise exception 'Persyaratan duplikat ditemukan di dalam checklist.';
  end if;

  select
    coalesce(jsonb_agg(
      item.value ||
      jsonb_build_object(
        'diperiksaPada',
        case when item.value->>'status'='belum_diperiksa' then null else v_event_time end,
        'diperiksaOleh',
        case when item.value->>'status'='belum_diperiksa' then null else v_actor_id end
      )
      order by r.urutan,r.nama_persyaratan
    ),'[]'::jsonb),
    count(*) filter (where r.wajib),
    count(*) filter (where r.wajib and item.value->>'status'='lengkap')
  into v_payload,v_required_count,v_complete_count
  from jsonb_array_elements(p_checklist) item(value)
  join public.persyaratan_layanan r
    on r.id::text=item.value->>'persyaratanId'
   and r.desa_id=v_desa_id
   and r.jenis_layanan_id=v_request.jenis_layanan_id
   and r.aktif=true;

  insert into public.jawaban_formulir_permohonan (
    desa_id,permohonan_id,kolom_formulir_id,nama_kolom,nilai_jawaban,diperbarui_pada
  ) values (
    v_desa_id,p_permohonan_id,null,'pemeriksaan_persyaratan',v_payload,v_event_time
  )
  on conflict (permohonan_id,nama_kolom)
  do update set
    nilai_jawaban=excluded.nilai_jawaban,
    diperbarui_pada=excluded.diperbarui_pada;

  insert into public.tindakan_persetujuan (
    desa_id,permohonan_id,petugas_id,tindakan,catatan,dilakukan_pada
  ) values (
    v_desa_id,p_permohonan_id,v_actor_id,'catatan',
    'Pemeriksaan persyaratan disimpan: '||v_complete_count||' dari '||v_required_count||' persyaratan wajib dinyatakan lengkap.',
    v_event_time
  );

  return p_permohonan_id;
end;
$function$;

revoke all on function public.simpan_pemeriksaan_persyaratan_permohonan(uuid,jsonb) from public,anon;
grant execute on function public.simpan_pemeriksaan_persyaratan_permohonan(uuid,jsonb) to authenticated;
