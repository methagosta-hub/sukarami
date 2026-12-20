begin;

-- Format one complete recipient address for automatic service-letter drafts.
create or replace function private.format_service_recipient_address(p_snapshot jsonb)
returns text
language plpgsql
immutable
set search_path = ''
as $function$
declare
  v_region jsonb := coalesce(p_snapshot -> 'alamat_wilayah', p_snapshot -> 'region', '{}'::jsonb);
  v_street text := nullif(pg_catalog.btrim(coalesce(p_snapshot ->> 'alamat', p_snapshot ->> 'street', p_snapshot ->> 'jalan', '')), '');
  v_rt text := nullif(pg_catalog.btrim(coalesce(p_snapshot ->> 'rt', '')), '');
  v_rw text := nullif(pg_catalog.btrim(coalesce(p_snapshot ->> 'rw', '')), '');
  v_dusun text := nullif(pg_catalog.btrim(coalesce(p_snapshot ->> 'dusun', '')), '');
  v_village text := nullif(pg_catalog.btrim(coalesce(v_region ->> 'village_name', p_snapshot ->> 'desa_kelurahan', '')), '');
  v_district text := nullif(pg_catalog.btrim(coalesce(v_region ->> 'district_name', p_snapshot ->> 'kecamatan', '')), '');
  v_regency text := nullif(pg_catalog.btrim(coalesce(v_region ->> 'regency_name', p_snapshot ->> 'kabupaten_kota', '')), '');
  v_province text := nullif(pg_catalog.btrim(coalesce(v_region ->> 'province_name', p_snapshot ->> 'provinsi', '')), '');
  v_postal text := nullif(pg_catalog.btrim(coalesce(v_region ->> 'postal_code', p_snapshot ->> 'kode_pos', '')), '');
  v_parts text[];
begin
  if p_snapshot is null or pg_catalog.jsonb_typeof(p_snapshot) <> 'object' then
    return '';
  end if;

  if v_street is not null then
    if v_street ~* '^(jl\.?|jln\.?)\s*' then
      v_street := pg_catalog.regexp_replace(v_street, '^(jl\.?|jln\.?)\s*', 'Jalan ', 'i');
    elsif v_street !~* '^(jalan|gang|lorong)\b' then
      v_street := 'Jalan ' || v_street;
    end if;
  end if;

  if v_rt is not null then
    v_rt := pg_catalog.regexp_replace(v_rt, '^rt\s*', '', 'i');
  end if;
  if v_rw is not null then
    v_rw := pg_catalog.regexp_replace(v_rw, '^rw\s*', '', 'i');
  end if;

  if v_dusun is not null and v_dusun !~* '^dusun\b' then
    v_dusun := 'Dusun ' || v_dusun;
  end if;
  if v_village is not null and v_village !~* '^(desa|kelurahan)\b' then
    v_village := 'Desa ' || v_village;
  end if;
  if v_district is not null and v_district !~* '^kecamatan\b' then
    v_district := 'Kecamatan ' || v_district;
  end if;
  if v_province is not null and v_province !~* '^provinsi\b' then
    v_province := 'Provinsi ' || v_province;
  end if;
  if v_postal is not null then
    v_postal := 'Kode Pos ' || v_postal;
  end if;

  v_parts := array[
    v_street,
    case when v_rt is not null or v_rw is not null
      then pg_catalog.concat_ws(
        ' ',
        case when v_rt is not null then 'RT ' || v_rt end,
        case when v_rw is not null then 'RW ' || v_rw end
      )
    end,
    v_dusun,
    v_village,
    v_district,
    v_regency,
    v_province,
    v_postal
  ];

  return coalesce(pg_catalog.array_to_string(
    pg_catalog.array_remove(v_parts, null::text), ', '
  ), '');
end;
$function$;

-- Inject the shared address and birthplace tokens into both automatic draft
-- generators before the template HTML is rendered.
do $migration$
declare
  v_signature regprocedure;
  v_definition text;
  v_anchor text := $anchor$  v_values := v_values || coalesce(v_snapshot, '{}'::jsonb);

  v_html := v_version.isi_templat;$anchor$;
  v_replacement text := $replacement$  v_values := v_values || coalesce(v_snapshot, '{}'::jsonb);

  v_values := v_values || pg_catalog.jsonb_build_object(
    'alamat_lengkap', coalesce(
      nullif(v_snapshot ->> 'alamat_lengkap', ''),
      nullif(private.format_service_recipient_address(v_snapshot), ''),
      nullif(v_values ->> 'alamat_lengkap', ''),
      '[BELUM DIISI: ALAMAT LENGKAP]'
    ),
    'tempat_lahir', coalesce(
      nullif(v_snapshot ->> 'tempat_lahir', ''),
      nullif(p_data_pemohon ->> 'tempat_lahir', ''),
      nullif(p_jawaban ->> 'tempat_lahir', ''),
      nullif(v_values ->> 'tempat_lahir', ''),
      '[BELUM DIISI: TEMPAT LAHIR]'
    ),
    'tempat_lahir_tanggal_lahir', pg_catalog.concat_ws(
      ', ',
      coalesce(
        nullif(v_snapshot ->> 'tempat_lahir', ''),
        nullif(p_data_pemohon ->> 'tempat_lahir', ''),
        nullif(p_jawaban ->> 'tempat_lahir', ''),
        nullif(v_values ->> 'tempat_lahir', ''),
        '[BELUM DIISI: TEMPAT LAHIR]'
      ),
      nullif(coalesce(
        v_snapshot ->> 'tanggal_lahir',
        p_data_pemohon ->> 'tanggal_lahir',
        p_jawaban ->> 'tanggal_lahir',
        v_values ->> 'tanggal_lahir'
      ), '')
    )
  );

  v_html := v_version.isi_templat;$replacement$;
  v_occurrences integer;
begin
  foreach v_signature in array array[
    'private.create_service_letter_draft(uuid,jsonb,jsonb)'::pg_catalog.regprocedure,
    'private.create_service_letter_draft_for_template(uuid,uuid,uuid,jsonb,jsonb)'::pg_catalog.regprocedure
  ]
  loop
    v_definition := pg_catalog.pg_get_functiondef(v_signature);
    v_occurrences := (
      pg_catalog.length(v_definition)
      - pg_catalog.length(pg_catalog.replace(v_definition, v_anchor, ''))
    ) / pg_catalog.length(v_anchor);

    if v_occurrences <> 1 then
      raise exception 'Anchor pembentukan token draft harus ditemukan tepat satu kali pada %, ditemukan %.',
        v_signature, v_occurrences;
    end if;

    v_definition := pg_catalog.replace(v_definition, v_anchor, v_replacement);

    if pg_catalog.strpos(v_definition, 'private.format_service_recipient_address(v_snapshot)') = 0
       or pg_catalog.strpos(v_definition, '[BELUM DIISI: TEMPAT LAHIR]') = 0 then
      raise exception 'Validasi perbaikan token draft gagal untuk %.', v_signature;
    end if;

    execute v_definition;
  end loop;
end;
$migration$;

-- Supplement the direct recipient notification with the configured observer
-- roles (for example administrator_platform) whenever signing status changes.
create or replace function private.notify_signing_roles_for_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_event text;
  v_nomor_surat text;
  v_perihal text;
begin
  if tg_op <> 'UPDATE' or new.status is not distinct from old.status then
    return new;
  end if;

  v_event := case
    when new.status = 'siap_ditandatangani' then 'surat_siap_ditandatangani'
    when new.status in ('perlu_perbaikan', 'ditolak') then 'surat_perlu_revisi'
    when new.status in ('ditandatangani_fisik', 'ditandatangani_elektronik') then 'surat_selesai_ditandatangani'
    else null
  end;

  if v_event is null then
    return new;
  end if;

  select s.nomor_surat, s.perihal
    into v_nomor_surat, v_perihal
  from public.surat_terbit s
  where s.id = new.surat_terbit_id
    and s.desa_id = new.desa_id;

  perform private.emit_village_notification(
    new.desa_id,
    v_event,
    'alur_penandatanganan_surat',
    new.id,
    pg_catalog.jsonb_build_object(
      'nomor_surat', coalesce(v_nomor_surat, ''),
      'perihal', coalesce(v_perihal, 'Naskah surat'),
      'catatan', coalesce(new.catatan_pemeriksaan, ''),
      'status_baru', new.status
    ),
    '/perangkat/penandatanganan?surat=' || new.surat_terbit_id::text
  );

  return new;
end;
$function$;

revoke all on function private.notify_signing_roles_for_status()
  from public, anon, authenticated;

drop trigger if exists trg_notify_signing_roles_for_status
  on public.alur_penandatanganan_surat;
create trigger trg_notify_signing_roles_for_status
after update of status on public.alur_penandatanganan_surat
for each row
when (old.status is distinct from new.status)
execute function private.notify_signing_roles_for_status();

-- Backfill current workflows with the configured observer-role notification.
-- Existing recipient rows are protected by the notification deduplication key.
do $backfill$
declare
  v_flow record;
  v_event text;
begin
  for v_flow in
    select f.id, f.desa_id, f.surat_terbit_id, f.status,
           s.nomor_surat, s.perihal
    from public.alur_penandatanganan_surat f
    join public.surat_terbit s
      on s.id = f.surat_terbit_id
     and s.desa_id = f.desa_id
    where f.status in (
      'siap_ditandatangani',
      'perlu_perbaikan',
      'ditolak',
      'ditandatangani_fisik',
      'ditandatangani_elektronik'
    )
  loop
    v_event := case
      when v_flow.status = 'siap_ditandatangani' then 'surat_siap_ditandatangani'
      when v_flow.status in ('perlu_perbaikan', 'ditolak') then 'surat_perlu_revisi'
      else 'surat_selesai_ditandatangani'
    end;

    perform private.emit_village_notification(
      v_flow.desa_id,
      v_event,
      'alur_penandatanganan_surat',
      v_flow.id,
      pg_catalog.jsonb_build_object(
        'nomor_surat', coalesce(v_flow.nomor_surat, ''),
        'perihal', coalesce(v_flow.perihal, 'Naskah surat'),
        'status_baru', v_flow.status
      ),
      '/perangkat/penandatanganan?surat=' || v_flow.surat_terbit_id::text
    );
  end loop;
end;
$backfill$;

notify pgrst, 'reload schema';

commit;
