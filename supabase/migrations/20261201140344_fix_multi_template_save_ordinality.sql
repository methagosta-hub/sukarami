begin;

CREATE OR REPLACE FUNCTION public.simpan_layanan_template_surat(p_jenis_layanan_id uuid, p_templates jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_desa_id uuid;
  v_item record;
  v_template_count integer := 0;
begin
  if (select auth.uid()) is null then
    raise exception 'Silakan masuk sebelum mengubah dokumen layanan.';
  end if;

  if p_templates is null or pg_catalog.jsonb_typeof(p_templates) <> 'array' then
    raise exception 'Daftar Master Template harus berupa array.';
  end if;

  if pg_catalog.jsonb_array_length(p_templates) > 20 then
    raise exception 'Satu layanan maksimal menggunakan 20 Master Template.';
  end if;

  select s.desa_id into v_desa_id
  from public.jenis_layanan s
  where s.id = p_jenis_layanan_id;

  if v_desa_id is null
     or not private.has_active_village_role(
       v_desa_id,
       array['administrator_platform','sekretaris_desa','kasi_pemerintahan']::text[]
     ) then
    raise exception 'Akun tidak memiliki kewenangan mengatur dokumen layanan ini.';
  end if;

  if exists (
    select 1
    from pg_catalog.jsonb_to_recordset(p_templates)
      as x(templat_surat_id uuid, urutan integer, wajib boolean)
    group by x.templat_surat_id
    having count(*) > 1
  ) then
    raise exception 'Master Template yang sama tidak boleh dipilih dua kali.';
  end if;

  for v_item in
    select *
    from pg_catalog.jsonb_to_recordset(p_templates)
      as x(templat_surat_id uuid, urutan integer, wajib boolean)
  loop
    if v_item.templat_surat_id is null then
      raise exception 'Pilihan Master Template tidak valid.';
    end if;

    if not exists (
      select 1
      from public.templat_surat t
      where t.id = v_item.templat_surat_id
        and t.desa_id = v_desa_id
        and t.aktif = true
        and t.diarsipkan_pada is null
        and exists (
          select 1 from public.versi_templat_surat v
          where v.templat_surat_id = t.id
            and v.desa_id = t.desa_id
            and v.diterbitkan = true
            and v.berlaku_mulai <= current_date
        )
    ) then
      raise exception 'Setiap pilihan harus merupakan Master Template aktif dengan versi terbit.';
    end if;
  end loop;

  perform pg_catalog.set_config('app.template_service_sync','on',true);

  update public.jenis_layanan
  set gunakan_template_surat = false,
      templat_surat_id = null,
      diperbarui_pada = pg_catalog.statement_timestamp()
  where id = p_jenis_layanan_id
    and desa_id = v_desa_id
    and (gunakan_template_surat = true or templat_surat_id is not null);

  update public.templat_surat
  set jenis_layanan_id = null,
      diperbarui_pada = pg_catalog.statement_timestamp()
  where desa_id = v_desa_id
    and jenis_layanan_id = p_jenis_layanan_id;

  perform pg_catalog.set_config('app.template_service_sync','off',true);

  delete from public.layanan_template_surat
  where desa_id = v_desa_id
    and jenis_layanan_id = p_jenis_layanan_id;

  insert into public.layanan_template_surat (
    desa_id, jenis_layanan_id, templat_surat_id, urutan, wajib, aktif
  )
  select
    v_desa_id,
    p_jenis_layanan_id,
    (x.item ->> 'templat_surat_id')::uuid,
    coalesce(nullif(x.item ->> 'urutan', '')::integer, (x.ordinality::integer * 10)),
    coalesce(nullif(x.item ->> 'wajib', '')::boolean, true),
    true
  from pg_catalog.jsonb_array_elements(p_templates)
    with ordinality as x(item, ordinality);

  get diagnostics v_template_count = row_count;

  perform private.refresh_layanan_formulir_multi_template(p_jenis_layanan_id);

  return pg_catalog.jsonb_build_object(
    'jenis_layanan_id', p_jenis_layanan_id,
    'jumlah_template', v_template_count
  );
end;
$function$;

commit;
