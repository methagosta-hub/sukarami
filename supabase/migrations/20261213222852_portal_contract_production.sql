-- Update the contract for new edits and submissions while preserving existing forms and template versions.
-- The approval-stage attachment gate is deferred while outstanding requests are reviewed.
do $bandar_jaya_portal_release$
begin
  perform pg_catalog.set_config('lock_timeout', '3s', true);
  if (select md5(p.prosrc) from pg_proc p where p.oid='private.apply_standard_resident_template_fields()'::regprocedure) is distinct from '43b791fbcc637226a322cb1a0e70d109' then
    raise exception 'Definition changed since preflight: apply_standard_resident_template_fields';
  end if;
  if (select md5(p.prosrc) from pg_proc p where p.oid='private.create_service_letter_draft_for_template(uuid,uuid,uuid,jsonb,jsonb)'::regprocedure) is distinct from '133a3a039a8c76de06016d7141448257' then
    raise exception 'Definition changed since preflight: create_service_letter_draft_for_template';
  end if;
  if (select md5(p.prosrc) from pg_proc p where p.oid='public.portal_catat_lampiran(uuid,uuid,text,text,text,bigint)'::regprocedure) is distinct from '539a3da34ee99fa267f320bd8a2b0fac' then
    raise exception 'Definition changed since preflight: portal_catat_lampiran';
  end if;
  if (select md5(p.prosrc) from pg_proc p where p.oid='public.portal_kirim_permohonan(uuid,text,jsonb,jsonb,text)'::regprocedure) is distinct from '8ad3bfe2a6ff518562ce38c9bc690849' then
    raise exception 'Definition changed since preflight: portal_kirim_permohonan';
  end if;
  if (select md5(p.prosrc) from pg_proc p where p.oid='private.refresh_layanan_formulir_multi_template(uuid)'::regprocedure) is distinct from '604c331d8ef7388ff588b40ddb73f16c' then
    raise exception 'Definition changed since preflight: refresh_layanan_formulir_multi_template';
  end if;
  if (select md5(p.prosrc) from pg_proc p where p.oid='private.refresh_layanan_formulir_templat(uuid)'::regprocedure) is distinct from 'e8392b3a373393a3ddbd93a1737d5027' then
    raise exception 'Definition changed since preflight: refresh_layanan_formulir_templat';
  end if;
  if not exists (
    select 1 from pg_trigger where tgrelid='public.kolom_formulir_layanan'::regclass
      and tgname='trg_sync_template_field_render_metadata' and tgenabled='O'
      and pg_get_triggerdef(oid)='CREATE TRIGGER trg_sync_template_field_render_metadata AFTER INSERT OR UPDATE OF sumber_template_surat, template_token, tipe_input ON public.kolom_formulir_layanan FOR EACH ROW EXECUTE FUNCTION private.sync_template_field_render_metadata()'
  ) or exists (
    select 1 from pg_trigger where tgrelid='public.kolom_formulir_layanan'::regclass
      and tgname='link_upload_question'
  ) or to_regprocedure('private.check_field_contract(uuid)') is not null
    or to_regprocedure('private.link_upload_question()') is not null
    or to_regprocedure('private.validate_portal_value(public.kolom_formulir_layanan,jsonb)') is not null
    or to_regprocedure('private.compose_resident_address(jsonb)') is not null then
    raise exception 'Portal objects changed since preflight';
  end if;

create or replace function private.compose_resident_address(p_snapshot jsonb)
returns text
language sql
immutable
set search_path = ''
as $function$
  select nullif(pg_catalog.concat_ws(', ',
    case
      when nullif(pg_catalog.btrim(p_snapshot ->> 'rt'), '') is null then null
      when pg_catalog.btrim(p_snapshot ->> 'rt') ~ '^[0-9]+$'
        then 'RT ' || pg_catalog.lpad(pg_catalog.btrim(p_snapshot ->> 'rt'), 3, '0')
      else 'RT ' || pg_catalog.btrim(p_snapshot ->> 'rt')
    end,
    case
      when nullif(pg_catalog.btrim(p_snapshot ->> 'rw'), '') is null then null
      when pg_catalog.btrim(p_snapshot ->> 'rw') ~ '^[0-9]+$'
        then 'RW ' || pg_catalog.lpad(pg_catalog.btrim(p_snapshot ->> 'rw'), 3, '0')
      else 'RW ' || pg_catalog.btrim(p_snapshot ->> 'rw')
    end,
    case
      when nullif(pg_catalog.btrim(p_snapshot ->> 'dusun'), '') is null then null
      when pg_catalog.lower(pg_catalog.btrim(p_snapshot ->> 'dusun')) like 'dusun %'
        then pg_catalog.btrim(p_snapshot ->> 'dusun')
      else 'Dusun ' || pg_catalog.btrim(p_snapshot ->> 'dusun')
    end,
    case
      when nullif(pg_catalog.btrim(p_snapshot #>> '{alamat_wilayah,village_name}'), '') is null then null
      when pg_catalog.lower(pg_catalog.btrim(p_snapshot #>> '{alamat_wilayah,village_name}')) like 'desa %'
        or pg_catalog.lower(pg_catalog.btrim(p_snapshot #>> '{alamat_wilayah,village_name}')) like 'kelurahan %'
        then pg_catalog.btrim(p_snapshot #>> '{alamat_wilayah,village_name}')
      else 'Desa ' || pg_catalog.btrim(p_snapshot #>> '{alamat_wilayah,village_name}')
    end,
    case
      when nullif(pg_catalog.btrim(p_snapshot #>> '{alamat_wilayah,district_name}'), '') is null then null
      when pg_catalog.lower(pg_catalog.btrim(p_snapshot #>> '{alamat_wilayah,district_name}')) like 'kecamatan %'
        then pg_catalog.btrim(p_snapshot #>> '{alamat_wilayah,district_name}')
      else 'Kecamatan ' || pg_catalog.btrim(p_snapshot #>> '{alamat_wilayah,district_name}')
    end,
    case
      when nullif(pg_catalog.btrim(p_snapshot #>> '{alamat_wilayah,regency_name}'), '') is null then null
      when pg_catalog.lower(pg_catalog.btrim(p_snapshot #>> '{alamat_wilayah,regency_name}')) like 'kabupaten %'
        or pg_catalog.lower(pg_catalog.btrim(p_snapshot #>> '{alamat_wilayah,regency_name}')) like 'kota %'
        then pg_catalog.btrim(p_snapshot #>> '{alamat_wilayah,regency_name}')
      else 'Kabupaten ' || pg_catalog.btrim(p_snapshot #>> '{alamat_wilayah,regency_name}')
    end,
    case
      when nullif(pg_catalog.btrim(p_snapshot #>> '{alamat_wilayah,province_name}'), '') is null then null
      when pg_catalog.lower(pg_catalog.btrim(p_snapshot #>> '{alamat_wilayah,province_name}')) like 'provinsi %'
        then pg_catalog.btrim(p_snapshot #>> '{alamat_wilayah,province_name}')
      else 'Provinsi ' || pg_catalog.btrim(p_snapshot #>> '{alamat_wilayah,province_name}')
    end,
    case
      when nullif(pg_catalog.btrim(p_snapshot #>> '{alamat_wilayah,postal_code}'), '') is null then null
      else 'Kode Pos ' || pg_catalog.btrim(p_snapshot #>> '{alamat_wilayah,postal_code}')
    end
  ), '');
$function$;

revoke all on function private.compose_resident_address(jsonb) from public, anon, authenticated;

-- Source: active definitions, 13 December 2026. No publication or document rewrites.
-- The synchronizers already know the exact version. Do not replace metadata
-- with a second lookup against the legacy primary template.
drop trigger if exists trg_sync_template_field_render_metadata on public.kolom_formulir_layanan;

create or replace function private.check_field_contract(p_service uuid)
returns void language plpgsql set search_path='' as $$
declare conflict text;
begin
  select f->>'key' into conflict
  from public.layanan_template_surat l
  join public.templat_surat t on t.id=l.templat_surat_id and t.desa_id=l.desa_id
  cross join lateral (select id from public.versi_templat_surat v
    where v.templat_surat_id=t.id and v.desa_id=t.desa_id and diterbitkan and berlaku_mulai<=current_date
    order by nomor_versi desc,id limit 1) ver
  cross join lateral jsonb_array_elements(private.template_recipient_fields_for_version(ver.id)) f
  where l.jenis_layanan_id=p_service and l.aktif and t.aktif and t.diarsipkan_pada is null
  group by f->>'key'
  having count(distinct jsonb_build_array(f->'type',f->'options',f->'required',f->'enabled',f->'validation',f->'aturan_validasi',f->'defaultValue',f->'autoFrom'))>1 limit 1;
  if conflict is not null then raise exception 'Konflik field % antar dokumen. Samakan tipe, pilihan, sumber, nilai awal dan validasi sebelum penerbitan.',conflict; end if;
end $$;
revoke all on function private.check_field_contract(uuid) from public,anon,authenticated;

-- Persist a verifiable link to a requirement even for standalone upload questions.
create or replace function private.link_upload_question() returns trigger
language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
  if new.tipe_input <> 'unggah' or not new.aktif then return new; end if;
  select id into target from public.persyaratan_layanan r
    where r.desa_id=new.desa_id and r.jenis_layanan_id=new.jenis_layanan_id and r.aktif
    and r.versi_jenis_layanan_id is not distinct from new.versi_jenis_layanan_id
    and case when new.aturan_validasi->>'persyaratan_id' is not null then r.id::text=new.aturan_validasi->>'persyaratan_id'
      else lower(trim(r.nama_persyaratan))=lower(trim(new.label_kolom)) end
    order by r.urutan,r.id limit 1;
  if target is null then
    if new.aturan_validasi->>'persyaratan_id' is not null then raise exception 'Persyaratan tidak sesuai: %',new.label_kolom; end if;
    insert into public.persyaratan_layanan(desa_id,jenis_layanan_id,versi_jenis_layanan_id,nama_persyaratan,wajib,format_diizinkan,ukuran_maksimum_mb,urutan,aktif)
      values(new.desa_id,new.jenis_layanan_id,new.versi_jenis_layanan_id,new.label_kolom,new.wajib_diisi,
        array['pdf','jpg','jpeg','png'],10,new.urutan,true) returning id into target;
  end if;
  new.aturan_validasi:=coalesce(new.aturan_validasi,'{}')||jsonb_build_object('persyaratan_id',target);
  return new;
end $$;
revoke all on function private.link_upload_question() from public,anon,authenticated;
create trigger link_upload_question before insert or update on public.kolom_formulir_layanan for each row execute function private.link_upload_question();

CREATE OR REPLACE FUNCTION private.validate_portal_value(f public.kolom_formulir_layanan, val jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  rules jsonb:=f.aturan_validasi;
  k text:=case when f.tipe_input in ('teks','pilihan') then coalesce(nullif(rules->>'template_type','text'),f.tipe_input) else f.tipe_input end;
  s text:=val#>>'{}';
  bad boolean:=false;
begin
  if k='unggah' then return; end if;
  if s is null or btrim(s)='' or val='[]'::jsonb then
    if f.wajib_diisi then raise exception 'Wajib diisi: %',f.label_kolom; end if;
    return;
  end if;
  if k in ('tanggal','date') then
    bad:=s!~'^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$' or not pg_input_is_valid(s,'date');
  elsif k='time' then bad:=s!~'^([01][0-9]|2[0-3]):[0-5][0-9]$';
  elsif k in ('angka','number') then
    if s!~'^-?[0-9]+([.][0-9]+)?$' then bad:=true;
    else bad:=s::numeric<coalesce(rules->>'min',rules->>'minimum','-Infinity')::numeric or s::numeric>coalesce(rules->>'max',rules->>'maximum','Infinity')::numeric;

      IF NOT bad AND rules ? 'step' THEN
        IF pg_input_is_valid(rules->>'step', 'numeric') THEN
          IF (rules->>'step')::numeric > 0
             AND (rules->>'step')::numeric < 'Infinity'::numeric THEN
            bad := abs(
              (
                s::numeric -
                coalesce(
                  rules->>'min',
                  rules->>'minimum',
                  '0'
                )::numeric
              ) / (rules->>'step')::numeric
              -
              round(
                (
                  s::numeric -
                  coalesce(
                    rules->>'min',
                    rules->>'minimum',
                    '0'
                  )::numeric
                ) / (rules->>'step')::numeric
              )
            ) > 0.00000001;
          END IF;
        END IF;
      END IF;

    end if;
  elsif k in ('pilihan','select','scroll_select','checkbox_group','radio_check') then
    bad:=case when k='checkbox_group' then jsonb_typeof(val)<>'array' else jsonb_typeof(val)<>'string' end
      or exists(select 1 from jsonb_array_elements(case when jsonb_typeof(val)='array' then val else jsonb_build_array(val) end) a
        where jsonb_typeof(a)<>'string' or not exists(select 1 from jsonb_array_elements(f.pilihan) o
          where coalesce(o->>'label',o->>'nama',o->>'value',o->>'id',o#>>'{}')=a#>>'{}'));
  elsif k='centang' then bad:=jsonb_typeof(val)<>'boolean' or (f.wajib_diisi and val<>'true'::jsonb);
  elsif k in ('alamat','address') then bad:=jsonb_typeof(val)<>'object' or nullif(val#>>'{alamat_wilayah,village_code}','') is null;
  else bad:=jsonb_typeof(val)<>'string'; end if;
  if bad or length(s)<coalesce(rules->>'min_length',rules->>'minLength','0')::int
    or length(s)>coalesce(rules->>'max_length',rules->>'maxLength','2147483647')::int
    or (rules?'pattern' and s!~(rules->>'pattern')) then raise exception 'Nilai tidak valid: %',f.label_kolom; end if;
end $function$;
revoke all on function private.validate_portal_value(public.kolom_formulir_layanan,jsonb) from public,anon,authenticated;


CREATE OR REPLACE FUNCTION private.refresh_layanan_formulir_multi_template(p_service_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET "TimeZone" TO 'Asia/Jakarta'
AS $function$
declare
  v_service public.jenis_layanan%rowtype;
  v_token text;
  v_field_config jsonb;
  v_field_id uuid;
  v_label text;
  v_type text;
  v_required boolean;
  v_enabled boolean;
  v_options jsonb;
  v_help text;
  v_default jsonb;
  v_validation jsonb;
  v_order integer;
begin
  select * into v_service
  from public.jenis_layanan s
  where s.id = p_service_id;

  if not found then
    return;
  end if;

  perform private.check_field_contract(p_service_id);
  update public.kolom_formulir_layanan f
  set aktif = false
  where f.desa_id = v_service.desa_id
    and f.jenis_layanan_id = v_service.id
    and f.versi_jenis_layanan_id is null
    and f.sumber_template_surat = true
    and f.template_token not in (
      select distinct lower((m.matches)[1])
      from public.layanan_template_surat lts
      join public.templat_surat t
        on t.id = lts.templat_surat_id
       and t.desa_id = lts.desa_id
       and t.aktif = true
       and t.diarsipkan_pada is null
      join lateral (
        select vv.* from public.versi_templat_surat vv
        where vv.templat_surat_id=t.id and vv.desa_id=t.desa_id
          and vv.diterbitkan=true and vv.berlaku_mulai<=current_date
        order by vv.nomor_versi desc, vv.id
        limit 1
      ) v on true
      cross join lateral pg_catalog.regexp_matches(
        private.template_content_with_custom_questions(v.id),
        '[{][{]([a-z][a-z0-9_]*)[}][}]',
        'gi'
      ) as m(matches)
      where lts.desa_id = v_service.desa_id
        and lts.jenis_layanan_id = v_service.id
        and lts.aktif = true
        and lower((m.matches)[1]) not in (
          'nomor_surat','tanggal_surat','tahun_peraturan','qr_verifikasi','nama_kepala_desa',
          'nama_penduduk','nama_lengkap','nik','nomor_kk','nomor_kartu_keluarga',
          'tempat_lahir','tanggal_lahir','jenis_kelamin','agama','status_perkawinan',
          'pekerjaan','pendidikan_terakhir','kewarganegaraan','alamat','alamat_lengkap','alamat_wilayah',
          'alamat_kantor_desa','rt_rw','rt','rw','dusun','nomor_telepon','email','tanggal_pindah','tanggal_meninggal'
        )
    );

  for v_token in
    select distinct lower((m.matches)[1]) as token
    from public.layanan_template_surat lts
    join public.templat_surat t
      on t.id = lts.templat_surat_id
     and t.desa_id = lts.desa_id
     and t.aktif = true
     and t.diarsipkan_pada is null
    join lateral (
        select vv.* from public.versi_templat_surat vv
        where vv.templat_surat_id=t.id and vv.desa_id=t.desa_id
          and vv.diterbitkan=true and vv.berlaku_mulai<=current_date
        order by vv.nomor_versi desc, vv.id
        limit 1
      ) v on true
    cross join lateral pg_catalog.regexp_matches(
      private.template_content_with_custom_questions(v.id),
      '[{][{]([a-z][a-z0-9_]*)[}][}]',
      'gi'
    ) as m(matches)
    where lts.desa_id = v_service.desa_id
      and lts.jenis_layanan_id = v_service.id
      and lts.aktif = true
      and lower((m.matches)[1]) not in (
        'nomor_surat','tanggal_surat','tahun_peraturan','qr_verifikasi','nama_kepala_desa',
        'nama_penduduk','nama_lengkap','nik','nomor_kk','nomor_kartu_keluarga',
        'tempat_lahir','tanggal_lahir','jenis_kelamin','agama','status_perkawinan',
        'pekerjaan','pendidikan_terakhir','kewarganegaraan','alamat','alamat_lengkap','alamat_wilayah',
        'alamat_kantor_desa','rt_rw','rt','rw','dusun','nomor_telepon','email','tanggal_pindah','tanggal_meninggal'
      )
    order by 1
  loop
    v_field_config := null;
    select item.field into v_field_config
    from public.layanan_template_surat lts
    join public.templat_surat t
      on t.id = lts.templat_surat_id and t.desa_id = lts.desa_id
    join lateral (
        select vv.* from public.versi_templat_surat vv
        where vv.templat_surat_id=t.id and vv.desa_id=t.desa_id
          and vv.diterbitkan=true and vv.berlaku_mulai<=current_date
        order by vv.nomor_versi desc, vv.id
        limit 1
      ) v on true
    cross join lateral pg_catalog.jsonb_array_elements(private.template_recipient_fields_for_version(v.id)  ) as item(field)
    where lts.desa_id = v_service.desa_id
      and lts.jenis_layanan_id = v_service.id
      and lts.aktif = true
      and t.aktif = true
      and t.diarsipkan_pada is null
      and lower(item.field ->> 'key') = v_token
    order by lts.urutan, lts.dibuat_pada, v.nomor_versi desc
    limit 1;

    v_label := case v_token
      when 'keperluan' then 'Keperluan surat'
      when 'tujuan_surat' then 'Tujuan surat'
      when 'nama_pihak_kesatu' then 'Nama pihak kesatu'
      when 'nama_pihak_kedua' then 'Nama pihak kedua'
      when 'nama_pelapor' then 'Nama pelapor'
      when 'nama_usaha' then 'Nama usaha'
      when 'alamat_usaha' then 'Alamat usaha'
      when 'jenis_usaha' then 'Jenis usaha'
      when 'mulai_usaha' then 'Mulai usaha'
      else pg_catalog.initcap(pg_catalog.replace(v_token, '_', ' '))
    end;
    v_type := 'teks';
    v_required := true;
    v_enabled := true;
    v_options := '[]'::jsonb;
    v_help := null;
    v_default := null;
    v_validation := '{}'::jsonb;
    v_order := null;

    if v_field_config is not null then
      v_validation := coalesce(v_field_config->'validation',v_field_config->'aturan_validasi','{}'::jsonb)
        || jsonb_build_object('template_type',lower(coalesce(v_field_config->>'type','text')));
      v_default := coalesce(v_field_config->'defaultValue',v_field_config->'nilai_bawaan');
      v_label := coalesce(nullif(v_field_config ->> 'label',''), v_label);
      v_type := case lower(coalesce(v_field_config ->> 'type','text'))
        when 'textarea' then 'area_teks'
        when 'address' then 'alamat'
        when 'date' then 'tanggal'
        when 'number' then 'angka'
        when 'scroll_select' then 'pilihan'
        when 'checkbox_group' then 'pilihan'
        when 'radio_check' then 'pilihan'
        when 'select' then 'pilihan'
        else 'teks'
      end;
      v_required := coalesce((v_field_config ->> 'required')::boolean, true);
      v_enabled := coalesce((v_field_config ->> 'enabled')::boolean, true);
      v_options := coalesce(v_field_config -> 'options', '[]'::jsonb);
      v_help := nullif(v_field_config ->> 'help','');
      v_order := nullif(v_field_config ->> 'order','')::integer;
    elsif v_token = 'keperluan' then
      v_type := 'area_teks';
      v_help := 'Jelaskan keperluan penggunaan surat secara ringkas dan benar.';
    elsif v_token in ('alamat_tujuan','alamat_usaha') then
      v_type := 'area_teks';
    elsif v_token in ('tanggal_kegiatan','tanggal_peristiwa','tanggal_lahir_anak') then
      v_type := 'tanggal';
    elsif v_token in ('jumlah_tanggungan','jumlah_peserta','jumlah_rangkap') then
      v_type := 'angka';
    end if;

    select f.id into v_field_id
    from public.kolom_formulir_layanan f
    where f.desa_id = v_service.desa_id
      and f.jenis_layanan_id = v_service.id
      and f.versi_jenis_layanan_id is null
      and f.sumber_template_surat = true
      and f.template_token = v_token
    limit 1;

    if v_field_id is null then
      insert into public.kolom_formulir_layanan (
        desa_id, jenis_layanan_id, versi_jenis_layanan_id,
        nama_kolom, label_kolom, tipe_input, pilihan, nilai_bawaan,
        wajib_diisi, petunjuk, aturan_validasi, urutan, aktif,
        sumber_template_surat, template_token
      ) values (
        v_service.desa_id, v_service.id, null,
        v_token, v_label, v_type, v_options, v_default,
        v_required, v_help, v_validation,
        coalesce(v_order, (
          select coalesce(max(f.urutan),0) + 10
          from public.kolom_formulir_layanan f
          where f.desa_id = v_service.desa_id
            and f.jenis_layanan_id = v_service.id
        )),
        v_enabled, true, v_token
      );
    else
      update public.kolom_formulir_layanan
      set label_kolom = v_label,
          tipe_input = v_type,
          aturan_validasi = v_validation, nilai_bawaan = v_default,
          pilihan = v_options,
          wajib_diisi = v_required,
          petunjuk = v_help,
          urutan = coalesce(v_order, urutan),
          aktif = v_enabled
      where id = v_field_id;
    end if;
    v_field_id := null;
  end loop;
end;
$function$;


CREATE OR REPLACE FUNCTION private.refresh_layanan_formulir_templat(p_template_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET "TimeZone" TO 'Asia/Jakarta'
AS $function$
declare
  v_template public.templat_surat%rowtype;
  v_version public.versi_templat_surat%rowtype;
  v_service public.jenis_layanan%rowtype;
  v_token text;
  v_field_config jsonb;
  v_field_id uuid;
  v_label text;
  v_type text;
  v_required boolean;
  v_options jsonb;
  v_help text;
  v_default jsonb;
  v_validation jsonb;
  v_enabled boolean;
  v_order integer;
begin
  select * into v_template
  from public.templat_surat t
  where t.id = p_template_id
    and t.aktif = true
    and t.diarsipkan_pada is null;

  if not found or v_template.jenis_layanan_id is null then
    return;
  end if;

  select * into v_service
  from public.jenis_layanan s
  where s.id = v_template.jenis_layanan_id
    and s.desa_id = v_template.desa_id
    and s.templat_surat_id = v_template.id
    and s.gunakan_template_surat = true;

  if not found then
    return;
  end if;

  select * into v_version
  from public.versi_templat_surat v
  where v.desa_id = v_template.desa_id
    and v.templat_surat_id = v_template.id
    and v.diterbitkan = true
    and v.berlaku_mulai <= current_date
  order by v.nomor_versi desc, v.dibuat_pada desc
  limit 1;

  if not found then
    -- Master boleh dihubungkan ketika masih draft; kolom portal muncul saat versi diterbitkan.
    return;
  end if;

  -- Tambahkan token custom aktif ke sumber pemindaian, tanpa mengubah isi surat.
  -- Dengan demikian pertanyaan tersedia di Portal Pelayanan sebelum token dipasang.
  v_version.isi_templat := coalesce(v_version.isi_templat, '') || E'\n' || coalesce((
    select pg_catalog.string_agg('{{' || (item.field ->> 'key') || '}}', E'\n')
    from pg_catalog.jsonb_array_elements(
      case
        when pg_catalog.jsonb_typeof(coalesce(
          v_version.konfigurasi_tampilan #> '{editor,layout,recipientFields}',
          v_version.konfigurasi_tampilan -> 'recipientFields'
        )) = 'array'
        then coalesce(
          v_version.konfigurasi_tampilan #> '{editor,layout,recipientFields}',
          v_version.konfigurasi_tampilan -> 'recipientFields'
        )
        else '[]'::jsonb
      end
    ) as item(field)
    where item.field ->> 'id' like 'custom-%'
      and coalesce((item.field ->> 'enabled')::boolean, false)
      and coalesce(item.field ->> 'key', '') ~ '^[a-z][a-z0-9_]{0,63}$'
  ), '');

  -- Token sistem dan identitas yang sudah tersedia dari profil/snapshot pemohon
  -- tidak ditanyakan ulang pada formulir masyarakat.
  if exists(select 1 from public.layanan_template_surat where jenis_layanan_id=v_service.id and aktif) then
    perform private.refresh_layanan_formulir_multi_template(v_service.id);
    return;
  end if;
  update public.kolom_formulir_layanan f
  set aktif = false
  where f.desa_id = v_template.desa_id
    and f.jenis_layanan_id = v_service.id
    and f.versi_jenis_layanan_id is null
    and f.sumber_template_surat = true
    and f.template_token not in (
      select distinct lower((m.matches)[1])
      from pg_catalog.regexp_matches(
        v_version.isi_templat,
        '[{][{]([a-z][a-z0-9_]*)[}][}]',
        'gi'
      ) as m(matches)
      where lower((m.matches)[1]) not in (
        'nomor_surat','tanggal_surat','tahun_peraturan','qr_verifikasi','nama_kepala_desa',
        'nama_penduduk','nama_lengkap','nik','nomor_kk','nomor_kartu_keluarga',
        'tempat_lahir','tanggal_lahir','jenis_kelamin','agama','status_perkawinan',
        'pekerjaan','pendidikan_terakhir','kewarganegaraan','alamat','alamat_wilayah',
        'alamat_kantor_desa','rt_rw','rt','rw','dusun','nomor_telepon','email','tanggal_pindah','tanggal_meninggal'
      )
    );

  for v_token in
    select distinct lower((m.matches)[1])
    from pg_catalog.regexp_matches(
      v_version.isi_templat,
      '[{][{]([a-z][a-z0-9_]*)[}][}]',
      'gi'
    ) as m(matches)
    where lower((m.matches)[1]) not in (
      'nomor_surat','tanggal_surat','tahun_peraturan','qr_verifikasi','nama_kepala_desa',
      'nama_penduduk','nama_lengkap','nik','nomor_kk','nomor_kartu_keluarga',
      'tempat_lahir','tanggal_lahir','jenis_kelamin','agama','status_perkawinan',
      'pekerjaan','pendidikan_terakhir','kewarganegaraan','alamat','alamat_wilayah',
      'alamat_kantor_desa','rt_rw','rt','rw','dusun','nomor_telepon','email','tanggal_pindah','tanggal_meninggal'
    )
    order by 1
  loop
    v_field_config := null;
    select item.field into v_field_config
    from pg_catalog.jsonb_array_elements(
      case
        when pg_catalog.jsonb_typeof(coalesce(
          v_version.konfigurasi_tampilan #> '{editor,layout,recipientFields}',
          v_version.konfigurasi_tampilan -> 'recipientFields'
        )) = 'array'
        then coalesce(
          v_version.konfigurasi_tampilan #> '{editor,layout,recipientFields}',
          v_version.konfigurasi_tampilan -> 'recipientFields'
        )
        else '[]'::jsonb
      end
    ) as item(field)
    where item.field ->> 'key' = v_token
    limit 1;

    v_label := case v_token
      when 'keperluan' then 'Keperluan surat'
      when 'tujuan_surat' then 'Tujuan surat'
      when 'nama_pihak_kesatu' then 'Nama pihak kesatu'
      when 'nama_pihak_kedua' then 'Nama pihak kedua'
      when 'nama_pelapor' then 'Nama pelapor'
      when 'nama_usaha' then 'Nama usaha'
      when 'alamat_usaha' then 'Alamat usaha'
      when 'jenis_usaha' then 'Jenis usaha'
      when 'mulai_usaha' then 'Mulai usaha'
      else initcap(replace(v_token, '_', ' '))
    end;
    v_type := 'teks';
    v_required := true;
    v_enabled := true;
    v_order := null;
    v_options := '[]'::jsonb;
    v_help := null;
    v_default := null;
    v_validation := '{}'::jsonb;

    if v_field_config is not null then
      v_validation := coalesce(v_field_config->'validation',v_field_config->'aturan_validasi','{}'::jsonb)
        || jsonb_build_object('template_type',lower(coalesce(v_field_config->>'type','text')));
      v_default := coalesce(v_field_config->'defaultValue',v_field_config->'nilai_bawaan');
      v_label := coalesce(nullif(v_field_config ->> 'label',''), v_label);
      v_type := case lower(coalesce(v_field_config ->> 'type','text'))
        when 'textarea' then 'area_teks'
        when 'address' then 'alamat'
        when 'date' then 'tanggal'
        when 'number' then 'angka'
        when 'scroll_select' then 'pilihan'
        when 'checkbox_group' then 'pilihan'
        when 'radio_check' then 'pilihan'
        when 'select' then 'pilihan'
        else 'teks'
      end;
      v_required := coalesce((v_field_config ->> 'required')::boolean, true);
      v_enabled := coalesce((v_field_config ->> 'enabled')::boolean, true);
      v_order := nullif(v_field_config ->> 'order', '')::integer;
      v_options := coalesce(v_field_config -> 'options', '[]'::jsonb);
      v_help := nullif(v_field_config ->> 'help','');
    elsif v_token = 'keperluan' then
      v_type := 'area_teks';
      v_help := 'Jelaskan keperluan penggunaan surat secara ringkas dan benar.';
    elsif v_token = 'alamat_tujuan' or v_token = 'alamat_usaha' then
      v_type := 'area_teks';
    elsif v_token in ('tanggal_kegiatan','tanggal_peristiwa','tanggal_lahir_anak') then
      v_type := 'tanggal';
    elsif v_token in ('jumlah_tanggungan','jumlah_peserta','jumlah_rangkap') then
      v_type := 'angka';
    end if;

    select f.id into v_field_id
    from public.kolom_formulir_layanan f
    where f.desa_id = v_template.desa_id
      and f.jenis_layanan_id = v_service.id
      and f.versi_jenis_layanan_id is null
      and f.sumber_template_surat = true
      and f.template_token = v_token
    limit 1;

    if v_field_id is null then
      insert into public.kolom_formulir_layanan (
        desa_id, jenis_layanan_id, versi_jenis_layanan_id,
        nama_kolom, label_kolom, tipe_input, pilihan, nilai_bawaan,
        wajib_diisi, petunjuk, aturan_validasi, urutan, aktif,
        sumber_template_surat, template_token
      ) values (
        v_template.desa_id, v_service.id, null,
        v_token, v_label, v_type, v_options, v_default,
        v_required, v_help, v_validation,
        coalesce(v_order, (select coalesce(max(f.urutan),0) + 10
         from public.kolom_formulir_layanan f
         where f.desa_id = v_template.desa_id and f.jenis_layanan_id = v_service.id)),
        v_enabled, true, v_token
      );
    else
      update public.kolom_formulir_layanan
      set label_kolom = v_label,
          tipe_input = v_type,
          aturan_validasi = v_validation, nilai_bawaan = v_default,
          pilihan = v_options,
          wajib_diisi = v_required,
          petunjuk = v_help,
          urutan = coalesce(v_order, urutan),
          aktif = v_enabled
      where id = v_field_id;
    end if;
    v_field_id := null;
  end loop;
end;
$function$;


CREATE OR REPLACE FUNCTION public.portal_kirim_permohonan(p_jenis_layanan_id uuid, p_kategori_penduduk text, p_data_pemohon jsonb, p_jawaban jsonb, p_catatan_pemohon text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET "TimeZone" TO 'Asia/Jakarta'
AS $function$
declare
  v_user_id uuid := (select auth.uid());
  v_desa_id uuid;
  v_service public.jenis_layanan%rowtype;
  v_version_id uuid;
  v_resident public.penduduk%rowtype;
  v_resident_id uuid;
  v_wilayah_id uuid;
  v_snapshot jsonb;
  v_request_id uuid;
  v_code text;
  v_field public.kolom_formulir_layanan%rowtype;
  v_value jsonb;
  v_draft_id uuid;
  v_note text := nullif(left(trim(coalesce(p_catatan_pemohon, '')), 1000), '');
  v_now timestamptz := clock_timestamp();
begin
  if v_user_id is null then
    raise exception 'Silakan masuk sebelum mengirim permohonan.';
  end if;

  if p_data_pemohon is null or jsonb_typeof(p_data_pemohon) <> 'object' then
    raise exception 'Data pemohon belum lengkap.';
  end if;
  if p_jawaban is null or jsonb_typeof(p_jawaban) <> 'object' then
    raise exception 'Format jawaban formulir tidak valid.';
  end if;

  select d.id into v_desa_id
  from public.desa d
  where d.slug = 'bandar-jaya' and d.aktif = true
  limit 1;

  if v_desa_id is null then
    raise exception 'Data Desa Sukarami belum tersedia.';
  end if;

  select * into v_service
  from public.jenis_layanan jl
  where jl.id = p_jenis_layanan_id
    and jl.desa_id = v_desa_id
    and jl.aktif = true
    and jl.tampil_di_masyarakat = true
    and jl.dapat_diajukan_daring = true
  limit 1;

  if not found then
    raise exception 'Layanan tidak tersedia untuk pengajuan daring.';
  end if;

  select vjl.id into v_version_id
  from public.versi_jenis_layanan vjl
  where vjl.desa_id = v_desa_id
    and vjl.jenis_layanan_id = p_jenis_layanan_id
    and vjl.diterbitkan = true
    and vjl.berlaku_mulai <= current_date
    and (vjl.berlaku_sampai is null or vjl.berlaku_sampai >= current_date)
  order by vjl.nomor_versi desc
  limit 1;

  if p_kategori_penduduk = 'NIK_DESA' then
    select w.* into v_resident
    from public.pengaitan_akun_penduduk a
    join public.penduduk w on w.id = a.penduduk_id and w.desa_id = a.desa_id
    where a.auth_user_id = v_user_id
      and a.desa_id = v_desa_id
      and a.status_verifikasi = 'disetujui'
      and w.status_penduduk = 'aktif'
    limit 1;

    if not found then
      raise exception 'Akun belum terhubung dan diverifikasi dengan data penduduk desa. Hubungi petugas pelayanan untuk proses pengaitan.';
    end if;

    v_resident_id := v_resident.id;
    v_wilayah_id := v_resident.wilayah_id;
    v_snapshot := pg_catalog.jsonb_build_object(
      'versi', 1,
      'sumber', 'master_penduduk',
      'kategori_penduduk', p_kategori_penduduk,
      'nama_lengkap', v_resident.nama_lengkap,
      'nik', v_resident.nik,
      'nomor_kartu_keluarga', v_resident.nomor_kartu_keluarga,
      'tempat_lahir', v_resident.tempat_lahir,
      'tanggal_lahir', v_resident.tanggal_lahir,
      'jenis_kelamin', v_resident.jenis_kelamin,
      'agama', v_resident.agama,
      'status_perkawinan', v_resident.status_perkawinan,
      'pekerjaan', v_resident.pekerjaan,
      'pendidikan_terakhir', v_resident.pendidikan_terakhir,
      'kewarganegaraan', v_resident.kewarganegaraan,
      'alamat', v_resident.alamat,
      'alamat_wilayah', v_resident.alamat_wilayah,
      'rt', v_resident.rt,
      'rw', v_resident.rw,
      'dusun', v_resident.dusun
    );
  elsif p_kategori_penduduk = 'NIK_LUAR_DESA' then
    if length(regexp_replace(coalesce(p_data_pemohon->>'nik', ''), '[^0-9]', '', 'g')) <> 16
       or nullif(trim(coalesce(p_data_pemohon->>'nama_lengkap', '')), '') is null
       or nullif(trim(coalesce(p_data_pemohon->>'tanggal_lahir', '')), '') is null then
      raise exception 'Nama, NIK 16 digit, dan tanggal lahir wajib dilengkapi untuk warga luar desa.';
    end if;
    v_snapshot := p_data_pemohon || pg_catalog.jsonb_build_object(
      'versi', 1,
      'sumber', 'input_pemohon',
      'kategori_penduduk', p_kategori_penduduk
    );
  elsif p_kategori_penduduk = 'BELUM_MEMILIKI_NIK_DESA' then
    if nullif(trim(coalesce(p_data_pemohon->>'nama_wali', '')), '') is null
       or nullif(trim(coalesce(p_data_pemohon->>'nik_wali', '')), '') is null
       or nullif(trim(coalesce(p_data_pemohon->>'tanggal_lahir', '')), '') is null then
      raise exception 'Nama wali, NIK wali, dan tanggal lahir anak wajib dilengkapi untuk pengajuan bayi/belum memiliki NIK.';
    end if;
    v_snapshot := p_data_pemohon || pg_catalog.jsonb_build_object(
      'versi', 1,
      'sumber', 'input_pemohon',
      'kategori_penduduk', p_kategori_penduduk
    );
  else
    raise exception 'Kategori penduduk tidak dikenali.';
  end if;

  -- Limit template substitution to the active form, never arbitrary snapshot keys.
  select coalesce(jsonb_object_agg(f.nama_kolom,p_jawaban->f.nama_kolom),'{}'::jsonb)
    into p_jawaban from public.kolom_formulir_layanan f
    where f.jenis_layanan_id=p_jenis_layanan_id and f.desa_id=v_desa_id and f.aktif
      and (f.versi_jenis_layanan_id is null or f.versi_jenis_layanan_id=v_version_id)
      and f.tipe_input<>'unggah' and p_jawaban?f.nama_kolom;
  if p_kategori_penduduk='NIK_DESA' then
    select v_snapshot || coalesce(jsonb_object_agg(a->>'key',to_jsonb(v_resident)->(a->>'key')),'{}')
      into v_snapshot from jsonb_array_elements(private.layanan_field_kependudukan(p_jenis_layanan_id)) a
      where a->>'key' in ('nomor_telepon','email','tanggal_pindah','tanggal_meninggal') and a->>'enabled'='true';
  end if;
  -- Validasi seluruh field dinamis. Nama field sama dengan token template.
  for v_field in
    select f.*
    from public.kolom_formulir_layanan f
    where f.desa_id = v_desa_id
      and f.jenis_layanan_id = p_jenis_layanan_id
      and f.aktif = true
      and (f.versi_jenis_layanan_id is null or f.versi_jenis_layanan_id = v_version_id)
    order by f.urutan, f.label_kolom
  loop
    v_value := p_jawaban -> v_field.nama_kolom;
    perform private.validate_portal_value(v_field,v_value);
  end loop;

  v_code := 'BJ-' || to_char(v_now at time zone 'Asia/Jakarta', 'YYYYMMDD')
    || '-' || upper(substr(encode(extensions.gen_random_bytes(5), 'hex'), 1, 8));

  perform set_config('app.permohonan_portal_workflow', 'on', true);

  insert into public.permohonan_layanan (
    desa_id, kode_permohonan, jenis_layanan_id, versi_jenis_layanan_id,
    pemohon_penduduk_id, wilayah_id, diajukan_oleh, tanggal_pengajuan,
    status_permohonan, prioritas, catatan_pemohon
  ) values (
    v_desa_id, v_code, p_jenis_layanan_id, v_version_id,
    v_resident_id, v_wilayah_id, v_user_id, v_now,
    'diajukan', 'normal', v_note
  ) returning id into v_request_id;

  insert into public.jawaban_formulir_permohonan (
    desa_id, permohonan_id, kolom_formulir_id, nama_kolom, nilai_jawaban, dibuat_pada, diperbarui_pada
  ) values (
    v_desa_id, v_request_id, null, 'data_pemohon_portal', v_snapshot, v_now, v_now
  );

  for v_field in
    select f.*
    from public.kolom_formulir_layanan f
    where f.desa_id = v_desa_id
      and f.jenis_layanan_id = p_jenis_layanan_id
      and f.aktif = true
      and (f.versi_jenis_layanan_id is null or f.versi_jenis_layanan_id = v_version_id)
    order by f.urutan, f.label_kolom
  loop
    v_value := p_jawaban -> v_field.nama_kolom;
    if v_value is not null and v_value <> 'null'::jsonb then
      insert into public.jawaban_formulir_permohonan (
        desa_id, permohonan_id, kolom_formulir_id, nama_kolom, nilai_jawaban, dibuat_pada, diperbarui_pada
      ) values (
        v_desa_id, v_request_id, v_field.id, v_field.nama_kolom, v_value, v_now, v_now
      );
    end if;
  end loop;

  insert into public.riwayat_status_permohonan (
    desa_id, permohonan_id, status_sebelumnya, status_baru,
    catatan, diubah_oleh, diubah_pada
  ) values (
    v_desa_id, v_request_id, null, 'diajukan',
    'Permohonan dikirim melalui Portal Pelayanan Masyarakat.', v_user_id, v_now
  );

  select j.nilai_jawaban
  into v_snapshot
  from public.jawaban_formulir_permohonan j
  where j.desa_id = v_desa_id
    and j.permohonan_id = v_request_id
    and j.nama_kolom = 'data_pemohon_portal'
  limit 1;

  if not found then
    raise exception 'Snapshot data pemohon tidak ditemukan setelah validasi.';
  end if;

  if exists (
    select 1 from public.layanan_template_surat lts
    where lts.desa_id = v_desa_id
      and lts.jenis_layanan_id = v_service.id
      and lts.aktif = true
  ) or (v_service.gunakan_template_surat and v_service.templat_surat_id is not null) then
    v_draft_id := private.create_service_letter_drafts(
      v_request_id, v_snapshot, coalesce(p_jawaban,'{}'::jsonb)
    );
  end if;

  perform set_config('app.permohonan_portal_workflow', 'off', true);

  return pg_catalog.jsonb_build_object(
    'id', v_request_id,
    'kode_permohonan', v_code,
    'tanggal_pengajuan', v_now,
    'status_permohonan', 'diajukan',
    'draft_surat_id', v_draft_id,
    'draft_surat_ids', coalesce((
      select pg_catalog.jsonb_agg(p.surat_terbit_id order by p.urutan)
      from public.permohonan_template_surat p
      where p.desa_id = v_desa_id and p.permohonan_id = v_request_id
        and p.surat_terbit_id is not null
    ), '[]'::jsonb)
  );
end;
$function$;


CREATE OR REPLACE FUNCTION private.create_service_letter_draft_for_template(p_request_id uuid, p_template_id uuid, p_version_id uuid, p_data_pemohon jsonb, p_jawaban jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET "TimeZone" TO 'Asia/Jakarta'
AS $function$
declare
  v_request public.permohonan_layanan%rowtype;
  v_service public.jenis_layanan%rowtype;
  v_template public.templat_surat%rowtype;
  v_version public.versi_templat_surat%rowtype;
  v_existing_id uuid;
  v_values jsonb;
  v_snapshot jsonb;
  v_html text;
  v_token text;
  v_value jsonb;
  v_text text;
  v_perihal text;
  v_tujuan text;
  v_recipient text;
  v_category text;
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_year text;
  v_draft_number text;
begin
  select * into v_request
  from public.permohonan_layanan r
  where r.id = p_request_id
  for update;

  if not found then
    raise exception 'Permohonan untuk pembuatan draft surat tidak ditemukan.';
  end if;

  select * into v_service
  from public.jenis_layanan s
  where s.id = v_request.jenis_layanan_id
    and s.desa_id = v_request.desa_id;

  if not found then
    return null;
  end if;

  select * into v_template
  from public.templat_surat t
  where t.id = p_template_id
    and t.desa_id = v_request.desa_id
    and t.aktif = true
    and t.diarsipkan_pada is null;

  if not found then
    raise exception 'Master Template untuk layanan ini tidak aktif atau sudah diarsipkan.';
  end if;

  select * into v_version
  from public.versi_templat_surat v
  where v.id = p_version_id
    and v.desa_id = v_request.desa_id
    and v.templat_surat_id = v_template.id
    and v.diterbitkan = true
    and v.berlaku_mulai <= current_date
  limit 1;

  if not found then
    raise exception 'Master Template belum memiliki versi terbit yang dapat digunakan.';
  end if;

  v_draft_number := 'DRAFT-' ||
    pg_catalog.replace(v_request.id::text, '-', '') || '-' ||
    pg_catalog.replace(v_template.id::text, '-', '');

  select s.id into v_existing_id
  from public.surat_terbit s
  where s.desa_id = v_request.desa_id
    and s.permohonan_id = v_request.id
    and s.templat_surat_id = v_template.id
  order by s.dibuat_pada desc
  limit 1;

  if v_existing_id is not null then
    return v_existing_id;
  end if;

  select a.nilai_jawaban into v_snapshot
  from public.jawaban_formulir_permohonan a
  where a.desa_id = v_request.desa_id
    and a.permohonan_id = v_request.id
    and a.nama_kolom = 'data_pemohon_portal'
  order by a.dibuat_pada
  limit 1;

  v_snapshot := coalesce(v_snapshot, p_data_pemohon, '{}'::jsonb);
  v_values := coalesce(p_jawaban, '{}'::jsonb) || coalesce(p_data_pemohon, '{}'::jsonb);

  v_values := v_values || pg_catalog.jsonb_build_object(
    'nama_penduduk', coalesce(v_snapshot ->> 'nama_lengkap', v_snapshot ->> 'nama_wali', v_values ->> 'nama_penduduk', ''),
    'nama_lengkap', coalesce(v_snapshot ->> 'nama_lengkap', v_snapshot ->> 'nama_wali', v_values ->> 'nama_lengkap', ''),
    'nik', coalesce(v_snapshot ->> 'nik', v_snapshot ->> 'nik_wali', v_values ->> 'nik', ''),
    'nomor_kk', coalesce(v_snapshot ->> 'nomor_kartu_keluarga', v_snapshot ->> 'nomor_kk_wali', v_values ->> 'nomor_kk', ''),
    'nomor_kartu_keluarga', coalesce(v_snapshot ->> 'nomor_kartu_keluarga', v_snapshot ->> 'nomor_kk_wali', ''),
    'tempat_lahir', coalesce(v_snapshot ->> 'tempat_lahir', v_values ->> 'tempat_lahir', ''),
    'tanggal_lahir', coalesce(v_snapshot ->> 'tanggal_lahir', v_values ->> 'tanggal_lahir', ''),
    'jenis_kelamin', coalesce(v_snapshot ->> 'jenis_kelamin', v_values ->> 'jenis_kelamin', ''),
    'agama', coalesce(v_snapshot ->> 'agama', v_values ->> 'agama', ''),
    'status_perkawinan', coalesce(v_snapshot ->> 'status_perkawinan', v_values ->> 'status_perkawinan', ''),
    'pekerjaan', coalesce(v_snapshot ->> 'pekerjaan', v_values ->> 'pekerjaan', ''),
    'kewarganegaraan', coalesce(v_snapshot ->> 'kewarganegaraan', v_values ->> 'kewarganegaraan', ''),
    'alamat', coalesce(v_snapshot ->> 'alamat', v_values ->> 'alamat', ''),
    'alamat_wilayah', coalesce(v_snapshot -> 'alamat_wilayah', v_values -> 'alamat_wilayah', 'null'::jsonb),
    'rt', coalesce(v_snapshot ->> 'rt', v_values ->> 'rt', ''),
    'rw', coalesce(v_snapshot ->> 'rw', v_values ->> 'rw', ''),
    'dusun', coalesce(v_snapshot ->> 'dusun', v_values ->> 'dusun', ''),
    'rt_rw', concat_ws(' / ',
      case when nullif(coalesce(v_snapshot ->> 'rt', v_values ->> 'rt', ''),'') is not null
        then 'RT ' || coalesce(v_snapshot ->> 'rt', v_values ->> 'rt') end,
      case when nullif(coalesce(v_snapshot ->> 'rw', v_values ->> 'rw', ''),'') is not null
        then 'RW ' || coalesce(v_snapshot ->> 'rw', v_values ->> 'rw') end
    ),
    'nomor_surat', v_draft_number,
    'tanggal_surat', pg_catalog.to_char(v_now at time zone 'Asia/Jakarta', 'DD/MM/YYYY'),
    'tahun_peraturan', pg_catalog.to_char(v_now at time zone 'Asia/Jakarta', 'YYYY'),
    'nama_kepala_desa', coalesce(
      v_version.konfigurasi_tampilan #>> '{editor,layout,signerName}',
      v_version.konfigurasi_tampilan ->> 'signerName',
      ''
    ),
    'qr_verifikasi', '[QR verifikasi dibuat saat naskah diajukan]'
  );

  v_values := v_values || coalesce(v_snapshot, '{}'::jsonb);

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

  -- Compare each explicitly constrained party using the fields of that role.
  if exists (
    select 1 from jsonb_array_elements(v_version.konfigurasi_tampilan#>'{studio,parties}') a
    cross join lateral jsonb_array_elements_text(a->'mustDifferFrom') ids(id)
    join jsonb_array_elements(v_version.konfigurasi_tampilan#>'{studio,parties}') b on b->>'id'=ids.id
    cross join lateral (select
      case when a->>'source'='pemohon' then v_snapshot->>'nik' else p_jawaban->>('party_'||(a->>'id')||'_nik') end as x,
      case when b->>'source'='pemohon' then v_snapshot->>'nik' else p_jawaban->>('party_'||(b->>'id')||'_nik') end as y,
      case when a->>'source'='pemohon' then v_snapshot->>'nama_lengkap' else p_jawaban->>('party_'||(a->>'id')||'_nama_lengkap') end as nx,
      case when b->>'source'='pemohon' then v_snapshot->>'nama_lengkap' else p_jawaban->>('party_'||(b->>'id')||'_nama_lengkap') end as ny
    ) person where case when nullif(trim(x),'') is not null and nullif(trim(y),'') is not null
      then trim(x)=trim(y) else lower(trim(nx))=lower(trim(ny)) end
  ) then raise exception 'Identitas kedua pihak harus berbeda.'; end if;
  v_html := v_version.isi_templat;

  for v_token in
    select distinct lower((m.matches)[1])
    from pg_catalog.regexp_matches(
      v_html,
      '[{][{]([a-z][a-z0-9_]*)[}][}]',
      'gi'
    ) as m(matches)
  loop
    v_value := case when left(v_token,6)='party_' then p_jawaban->v_token else v_values->v_token end;
    if v_token='alamat_kantor_desa' then
      select to_jsonb(coalesce(nullif(trim(alamat),''),v_version.konfigurasi_tampilan->>'officeAddress'))
      into v_value from public.desa where id=v_request.desa_id and aktif;
    end if;
    if v_value is null or v_value = 'null'::jsonb then
      v_text := '[BELUM DIISI: ' || pg_catalog.upper(replace(v_token, '_', ' ')) || ']';
    elsif pg_catalog.jsonb_typeof(v_value) = 'object' then
      v_text := concat_ws(', ',
        v_value ->> 'village_name',
        v_value ->> 'district_name',
        v_value ->> 'regency_name',
        v_value ->> 'province_name'
      );
    elsif pg_catalog.jsonb_typeof(v_value) = 'array' then
      select string_agg(coalesce(value #>> '{}', value::text), ', ')
      into v_text
      from pg_catalog.jsonb_array_elements(v_value) as item(value);
    else
      v_text := v_value #>> '{}';
    end if;

    if v_text ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' and pg_input_is_valid(v_text,'date')
       and (v_token like 'tanggal_%' or exists(select 1 from jsonb_array_elements(private.template_recipient_fields_for_version(v_version.id)) fld
        where fld->>'key'=v_token and fld->>'type'='date')) then
      v_text:=to_char(v_text::date,'DD/MM/YYYY');
    end if;
    v_text := pg_catalog.replace(v_text, '&', '&amp;');
    v_text := pg_catalog.replace(v_text, '<', '&lt;');
    v_text := pg_catalog.replace(v_text, '>', '&gt;');
    v_text := pg_catalog.replace(v_text, '"', '&quot;');
    v_text := pg_catalog.replace(v_text, '''', '&#39;');
    v_text := pg_catalog.replace(v_text, E'\\n', '<br/>');
    v_html := pg_catalog.replace(v_html, '{{' || v_token || '}}', v_text);
  end loop;

  v_perihal := coalesce(
    nullif(v_values ->> 'perihal',''),
    nullif(v_version.konfigurasi_tampilan #>> '{editor,content,perihal}',''),
    nullif(v_version.konfigurasi_tampilan ->> 'perihal',''),
    v_service.nama_layanan
  );
  v_tujuan := coalesce(
    nullif(v_values ->> 'tujuan_surat',''),
    nullif(v_snapshot ->> 'nama_lengkap',''),
    nullif(v_snapshot ->> 'nama_wali',''),
    v_service.nama_layanan
  );
  v_recipient := coalesce(
    nullif(v_snapshot ->> 'nama_lengkap',''),
    nullif(v_snapshot ->> 'nama_wali',''),
    nullif(v_snapshot ->> 'nama_pelapor',''),
    v_tujuan
  );
  v_category := case v_snapshot ->> 'kategori_penduduk'
    when 'NIK_DESA' then 'penduduk_terdaftar'
    when 'NIK_LUAR_DESA' then 'penduduk_luar'
    when 'BELUM_MEMILIKI_NIK_DESA' then 'bayi_baru_lahir'
    else case when v_snapshot ->> 'sumber' = 'master_penduduk'
      then 'penduduk_terdaftar'
      else 'penduduk_luar' end
  end;

  v_year := pg_catalog.to_char(v_now at time zone 'Asia/Jakarta','YYYY');

  insert into public.surat_terbit (
    desa_id, permohonan_id, templat_surat_id, versi_templat_id,
    nomor_surat, tanggal_surat, perihal, nama_penerima,
    is_unregistered, kategori_penerima, data_penerima_snapshot,
    isi_final, file_path, qr_file_path, hash_dokumen,
    status_tanda_tangan, diterbitkan_oleh
  ) values (
    v_request.desa_id, v_request.id, v_template.id, v_version.id,
    v_draft_number,
    (v_now at time zone 'Asia/Jakarta')::date,
    v_perihal, v_recipient,
    coalesce(v_snapshot ->> 'kategori_penduduk','') <> 'NIK_DESA',
    v_category, v_snapshot,
    v_html, null, null, null,
    'belum_ditandatangani', null
  ) returning id into v_existing_id;

  insert into public.surat_keluar (
    desa_id, nomor_surat, tanggal_surat, tujuan, perihal,
    ringkasan, file_path, surat_terbit_id, status, dibuat_oleh
  ) values (
    v_request.desa_id,
    v_draft_number,
    (v_now at time zone 'Asia/Jakarta')::date,
    v_tujuan,
    v_perihal,
    v_html,
    null,
    v_existing_id,
    'konsep',
    null
  );

  return v_existing_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.portal_catat_lampiran(p_permohonan_id uuid, p_persyaratan_id uuid, p_nama_file text, p_file_path text, p_tipe_mime text, p_ukuran_byte bigint)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user_id uuid := (select auth.uid());
  v_request public.permohonan_layanan%rowtype;
  v_requirement public.persyaratan_layanan%rowtype;
  v_extension text;
  v_id uuid;
begin
  if v_user_id is null then
    raise exception 'Silakan masuk untuk mengunggah dokumen.';
  end if;

  select * into v_request
  from public.permohonan_layanan req
  where req.id = p_permohonan_id
    and (req.diajukan_oleh = v_user_id or exists (
      select 1 from public.pengaitan_akun_penduduk a
      where a.auth_user_id = v_user_id
        and a.status_verifikasi = 'disetujui'
        and a.penduduk_id = req.pemohon_penduduk_id
    ))
  limit 1;

  if not found then
    raise exception 'Permohonan tidak ditemukan pada akun Anda.';
  end if;

  if p_file_path is null or left(p_file_path, length(v_user_id::text || '/' || p_permohonan_id::text || '/'))
    <> v_user_id::text || '/' || p_permohonan_id::text || '/' then
    raise exception 'Lokasi file tidak sesuai dengan akun dan permohonan ini.';
  end if;

  if coalesce(p_ukuran_byte, 0) < 1 or p_ukuran_byte > 10485760 then
    raise exception 'Ukuran file harus lebih dari 0 dan maksimal 10 MB.';
  end if;

  v_extension := lower(regexp_replace(coalesce(p_nama_file, ''), '^.*[.]', ''));
  if v_extension not in ('pdf','jpg','jpeg','png') then
    raise exception 'Format file harus PDF, JPG, JPEG, atau PNG.';
  end if;

  if p_persyaratan_id is not null then
    select * into v_requirement
    from public.persyaratan_layanan r
    where r.id = p_persyaratan_id
      and r.desa_id = v_request.desa_id
      and r.jenis_layanan_id = v_request.jenis_layanan_id
      and r.aktif = true
    limit 1;
    if not found then
      raise exception 'Persyaratan tidak valid untuk layanan ini.';
    end if;
    if not (v_extension = any(v_requirement.format_diizinkan)) then
      raise exception 'Format file tidak sesuai dengan persyaratan yang dipilih.';
    end if;
    if p_ukuran_byte > (v_requirement.ukuran_maksimum_mb * 1048576) then
      raise exception 'Ukuran file melampaui batas persyaratan.';
    end if;
  end if;

  if not exists(select 1 from storage.objects o where o.bucket_id='permohonan-warga-private' and o.name=p_file_path
    and (o.metadata->>'size')::bigint=p_ukuran_byte and lower(regexp_replace(o.name,'^.*[.]',''))=v_extension
    and o.metadata->>'mimetype'=case when v_extension='pdf' then 'application/pdf' when v_extension='png' then 'image/png' else 'image/jpeg' end)
  then raise exception 'Berkas privat belum tersedia atau tidak sesuai.'; end if;
  insert into public.lampiran_permohonan (
    desa_id, permohonan_id, persyaratan_id, nama_file, file_path,
    tipe_mime, ukuran_byte, status_verifikasi, diunggah_oleh
  ) values (
    v_request.desa_id, v_request.id, p_persyaratan_id,
    left(coalesce(p_nama_file, 'lampiran'), 255), p_file_path,
    left(coalesce(p_tipe_mime, ''), 120), p_ukuran_byte,
    'menunggu', v_user_id
  )
  returning id into v_id;

  return v_id;
end;
$function$;
CREATE OR REPLACE FUNCTION private.apply_standard_resident_template_fields()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_context record;
  v_template_id uuid;
  v_fields jsonb;
  v_field jsonb;
  v_key text;
  v_label text;
  v_value jsonb;
  v_extra jsonb;
  v_enabled boolean;
  v_required boolean;
  v_category text;
begin
  if new.nama_kolom <> 'data_pemohon_portal' then
    return new;
  end if;

  select r.desa_id, r.pemohon_penduduk_id, jl.id as jenis_layanan_id
  into v_context
  from public.permohonan_layanan r
  join public.jenis_layanan jl
    on jl.id = r.jenis_layanan_id and jl.desa_id = r.desa_id
  where r.id = new.permohonan_id;

  if not found then
    return new;
  end if;

  v_category := new.nilai_jawaban ->> 'kategori_penduduk';

  if new.nilai_jawaban ->> 'sumber' = 'master_penduduk'
     and v_context.pemohon_penduduk_id is not null then
    select pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object(
      'nomor_telepon', p.nomor_telepon,
      'email', p.email,
      'tanggal_pindah', p.tanggal_pindah,
      'tanggal_meninggal', p.tanggal_meninggal
    ))
    into v_extra
    from public.penduduk p
    where p.id = v_context.pemohon_penduduk_id
      and p.desa_id = v_context.desa_id;

    select coalesce(jsonb_object_agg(e.key,e.value),'{}') into v_extra
    from jsonb_each(v_extra) e where exists (
      select 1 from jsonb_array_elements(private.layanan_field_kependudukan(v_context.jenis_layanan_id)) f
      where f->>'key'=e.key and f->>'enabled'='true'
    );
    new.nilai_jawaban := coalesce(new.nilai_jawaban,'{}'::jsonb) || v_extra;
  end if;

  if v_context.jenis_layanan_id is null then
    return new;
  end if;
  v_fields := private.layanan_field_kependudukan(v_context.jenis_layanan_id);

  if pg_catalog.jsonb_typeof(v_fields) <> 'array' then
    return new;
  end if;

  -- Preserve explicit addresses and compose only blank addresses in new snapshots.
  if nullif(pg_catalog.btrim(new.nilai_jawaban ->> 'alamat'), '') is null
     and private.compose_resident_address(new.nilai_jawaban) is not null then
    new.nilai_jawaban := pg_catalog.jsonb_set(
      coalesce(new.nilai_jawaban, '{}'::jsonb),
      '{alamat}',
      pg_catalog.to_jsonb(private.compose_resident_address(new.nilai_jawaban)),
      true
    );
  end if;

  for v_field in
    select item.value
    from pg_catalog.jsonb_array_elements(v_fields) as item(value)
  loop
    v_enabled := coalesce((v_field ->> 'enabled')::boolean, false);
    v_required := coalesce((v_field ->> 'required')::boolean, false);
    if not v_enabled or not v_required then
      continue;
    end if;

    v_key := nullif(v_field ->> 'key', '');
    if v_key is null then
      continue;
    end if;

    -- NIK bayi/belum memiliki NIK tidak boleh divalidasi sebagai NIK pribadi.
    if v_category = 'BELUM_MEMILIKI_NIK_DESA' and v_key = 'nik' then
      continue;
    end if;

    v_label := coalesce(nullif(v_field ->> 'label', ''), v_key);
    v_value := new.nilai_jawaban -> v_key;

    if v_key = 'alamat_wilayah' then
      if pg_catalog.jsonb_typeof(v_value) <> 'object'
         or nullif(pg_catalog.btrim(v_value ->> 'province_code'), '') is null
         or nullif(pg_catalog.btrim(v_value ->> 'regency_code'), '') is null
         or nullif(pg_catalog.btrim(v_value ->> 'district_code'), '') is null
         or nullif(pg_catalog.btrim(v_value ->> 'village_code'), '') is null then
        raise exception 'Field kependudukan wajib dilengkapi: %.', v_label;
      end if;
    elsif v_value is null
       or v_value = 'null'::jsonb
       or (pg_catalog.jsonb_typeof(v_value) = 'string' and pg_catalog.btrim(v_value #>> '{}') = '')
       or (pg_catalog.jsonb_typeof(v_value) = 'array' and pg_catalog.jsonb_array_length(v_value) = 0) then
      raise exception 'Field kependudukan wajib dilengkapi: %.', v_label;
    end if;
  end loop;

  return new;
end;
$function$;

  notify pgrst, 'reload schema';
end;
$bandar_jaya_portal_release$;
