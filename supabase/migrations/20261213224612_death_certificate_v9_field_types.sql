-- Publish a type-only revision of the linked death-certificate Master Template.
do $death_fields$
declare
  master public.templat_surat%rowtype;
  previous public.versi_templat_surat%rowtype;
  service public.jenis_layanan%rowtype;
  updated_config jsonb;
  config_path text[];
  original_fields jsonb;
  revised_fields jsonb;
  history_hash text;
  form_hash text;
  new_version uuid;
  date_field public.kolom_formulir_layanan%rowtype;
  time_field public.kolom_formulir_layanan%rowtype;
  date_key constant text := 'custom_kapan_almarhum_meninggal_dunia';
  time_key constant text := 'custom_jam_berapa_almarhum_meninggal';
  today_wib constant date := (now() at time zone 'Asia/Jakarta')::date;
begin
  perform pg_catalog.set_config('lock_timeout', '3s', true);

  select * into strict master from public.templat_surat t
  where t.kode_templat = '474.3 - SURAT KETERANGAN KEMATIAN - V2'
    and t.nama_templat = 'SURAT KETERANGAN KEMATIAN - V2'
    and t.aktif and t.diarsipkan_pada is null
  for update;

  select * into strict previous from public.versi_templat_surat v
  where v.templat_surat_id = master.id and v.desa_id = master.desa_id
  order by v.nomor_versi desc limit 1 for update;
  if previous.nomor_versi <> 8 or not previous.diterbitkan
     or previous.berlaku_mulai > today_wib
     or md5(to_jsonb(previous)::text) <> '974287dc1d4d17261b28c6ec17911cf2'
     or previous.konfigurasi_tampilan->>'schemaVersion' is distinct from '2'
     or not exists (
       select 1 from public.klasifikasi_surat k
       where k.kode = master.kode_klasifikasi and k.aktif
     ) then
    raise exception 'V8 or master classification changed since preflight';
  end if;

  select j.* into strict service from public.jenis_layanan j
  join public.layanan_template_surat l on l.jenis_layanan_id = j.id and l.desa_id = j.desa_id
  where l.templat_surat_id = master.id and l.desa_id = master.desa_id and l.aktif
    and j.kode_layanan = 'KPD-PSKK-001' and j.aktif
  for update of j, l;

  if (select count(*) from public.layanan_template_surat l
      where l.templat_surat_id = master.id and l.desa_id = master.desa_id and l.aktif) <> 1
     or (select count(*) from public.layanan_template_surat l
         where l.jenis_layanan_id = service.id and l.desa_id = service.desa_id and l.aktif) <> 1 then
    raise exception 'Unexpected number of active template-service links';
  end if;

  perform 1 from public.kolom_formulir_layanan f
  where f.jenis_layanan_id = service.id and f.desa_id = service.desa_id
  for update;

  select md5(jsonb_agg(to_jsonb(v) order by v.nomor_versi)::text) into history_hash
  from public.versi_templat_surat v where v.templat_surat_id = master.id and v.nomor_versi <= 8;
  select md5(jsonb_agg(to_jsonb(f) - 'tipe_input' - 'aturan_validasi' - 'diperbarui_pada' order by f.id)::text)
  into form_hash from public.kolom_formulir_layanan f
  where f.jenis_layanan_id = service.id and f.desa_id = service.desa_id;

  updated_config := previous.konfigurasi_tampilan;
  foreach config_path slice 1 in array array[
    array['studio','fields',null], array['recipientFields',null,null], array['customFields',null,null],
    array['editor','layout','recipientFields'], array['editor','layout','customFields']
  ] loop
    config_path := array_remove(config_path, null);
    original_fields := updated_config #> config_path;
    if jsonb_typeof(original_fields) is distinct from 'array'
       or (select count(*) from jsonb_array_elements(original_fields) item
           where item->>'key' = date_key and item->>'type' = 'time') <> 1
       or (select count(*) from jsonb_array_elements(original_fields) item
           where item->>'key' = time_key and item->>'type' = 'time') <> 1 then
      raise exception 'Unexpected field definitions at %', config_path;
    end if;
    select jsonb_agg(case when item->>'key' = date_key
                        then jsonb_set(item, '{type}', '"date"'::jsonb, false)
                        else item end order by n)
    into revised_fields from jsonb_array_elements(original_fields) with ordinality a(item,n);
    updated_config := jsonb_set(updated_config, config_path, revised_fields, false);
  end loop;

  insert into public.versi_templat_surat
    (desa_id, templat_surat_id, nomor_versi, isi_templat, konfigurasi_tampilan, berlaku_mulai, diterbitkan)
  values
    (master.desa_id, master.id, previous.nomor_versi + 1, previous.isi_templat, updated_config, today_wib, false)
  returning id into new_version;

  -- Publishing through the existing version flag runs the linked-service synchronization trigger.
  update public.versi_templat_surat v set diterbitkan = true, berlaku_mulai = today_wib
  where v.id = new_version and not v.diterbitkan;
  if not found then raise exception 'V9 publication failed'; end if;

  if (select md5(jsonb_agg(to_jsonb(v) order by v.nomor_versi)::text)
      from public.versi_templat_surat v where v.templat_surat_id = master.id and v.nomor_versi <= 8)
      is distinct from history_hash
     or (select md5(jsonb_agg(to_jsonb(f) - 'tipe_input' - 'aturan_validasi' - 'diperbarui_pada' order by f.id)::text)
         from public.kolom_formulir_layanan f where f.jenis_layanan_id = service.id and f.desa_id = service.desa_id)
         is distinct from form_hash then
    raise exception 'Synchronization changed prior versions or non-type form properties';
  end if;

  if (select count(*) from public.kolom_formulir_layanan f
      where f.jenis_layanan_id = service.id and f.desa_id = service.desa_id
        and f.aktif and f.sumber_template_surat and f.versi_jenis_layanan_id is null) <> 23
     or (select count(*) from public.kolom_formulir_layanan f
         join lateral jsonb_array_elements(private.template_recipient_fields_for_version(new_version)) s(item)
           on s.item->>'key' = f.template_token
         where f.jenis_layanan_id = service.id and f.desa_id = service.desa_id
           and f.aktif and f.sumber_template_surat and f.versi_jenis_layanan_id is null
           and f.aturan_validasi->>'template_type' = s.item->>'type') <> 23 then
    raise exception 'The 23 field types did not synchronize with V9';
  end if;

  select * into strict date_field from public.kolom_formulir_layanan f
  where f.jenis_layanan_id = service.id and f.aktif and f.template_token = date_key
    and f.tipe_input = 'tanggal' and f.aturan_validasi->>'template_type' = 'date';
  select * into strict time_field from public.kolom_formulir_layanan f
  where f.jenis_layanan_id = service.id and f.aktif and f.template_token = time_key
    and f.aturan_validasi->>'template_type' = 'time';
  perform private.validate_portal_value(date_field, '"2026-12-14"'::jsonb);
  perform private.validate_portal_value(time_field, '"14:05"'::jsonb);
end;
$death_fields$;
