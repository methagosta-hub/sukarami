-- Avoid duplicated "Jalan", "Dusun", "Desa", "Kecamatan", or "Provinsi"
-- prefixes when a resident already entered the administrative prefix.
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
    if v_street ~* '^(jl\.?|jln\.?)[[:space:]]*' then
      v_street := pg_catalog.regexp_replace(v_street, '^(jl\.?|jln\.?)[[:space:]]*', 'Jalan ', 'i');
    elsif v_street !~* '^(jalan|gang|lorong)([[:space:]]|$)' then
      v_street := 'Jalan ' || v_street;
    end if;
  end if;

  if v_rt is not null then
    v_rt := pg_catalog.regexp_replace(v_rt, '^rt[[:space:]]*', '', 'i');
  end if;
  if v_rw is not null then
    v_rw := pg_catalog.regexp_replace(v_rw, '^rw[[:space:]]*', '', 'i');
  end if;

  if v_dusun is not null and v_dusun !~* '^dusun([[:space:]]|$)' then
    v_dusun := 'Dusun ' || v_dusun;
  end if;
  if v_village is not null and v_village !~* '^(desa|kelurahan)([[:space:]]|$)' then
    v_village := 'Desa ' || v_village;
  end if;
  if v_district is not null and v_district !~* '^kecamatan([[:space:]]|$)' then
    v_district := 'Kecamatan ' || v_district;
  end if;
  if v_province is not null and v_province !~* '^provinsi([[:space:]]|$)' then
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

notify pgrst, 'reload schema';
