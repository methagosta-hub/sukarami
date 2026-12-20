begin;

-- The free-text address may be blank while RT/RW, dusun, and national
-- village fields are present. Build the canonical address in the request
-- snapshot so template validation and letter tokens use the same full value.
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

do $migration$
declare
  v_definition text;
  v_before text;
  v_anchor text;
  v_replacement text;
begin
  v_definition := pg_catalog.pg_get_functiondef(
    'private.apply_standard_resident_template_fields()'::regprocedure
  );
  v_before := v_definition;

  v_anchor := E'  if pg_catalog.jsonb_typeof(v_fields) <> ''array'' then\n    return new;\n  end if;\n\n  for v_field in';
  v_replacement := E'  if pg_catalog.jsonb_typeof(v_fields) <> ''array'' then\n    return new;\n  end if;\n\n  -- Preserve an explicit address; otherwise compose it from profile parts.\n  if nullif(pg_catalog.btrim(new.nilai_jawaban ->> ''alamat''), '''') is null\n     and private.compose_resident_address(new.nilai_jawaban) is not null then\n    new.nilai_jawaban := pg_catalog.jsonb_set(\n      coalesce(new.nilai_jawaban, ''{}''::jsonb),\n      ''{alamat}'',\n      pg_catalog.to_jsonb(private.compose_resident_address(new.nilai_jawaban)),\n      true\n    );\n  end if;\n\n  for v_field in';

  v_definition := pg_catalog.replace(v_definition, v_anchor, v_replacement);
  if v_definition = v_before then
    raise exception 'Fungsi validasi field kependudukan berubah; komposisi alamat perlu ditinjau manual.';
  end if;

  execute v_definition;
end;
$migration$;

commit;
