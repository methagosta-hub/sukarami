create or replace function private.notification_address_until_village(
  p_desa_id uuid,
  p_penduduk_id uuid,
  p_snapshot jsonb
)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_street text;
  v_rt text;
  v_rw text;
  v_dusun text;
  v_village text;
  v_village_type text;
  v_parts text[];
begin
  with recursive person as (
    select p.id, p.desa_id, p.wilayah_id, p.alamat, p.rt, p.rw,
           p.dusun, p.alamat_wilayah
    from public.penduduk p
    where p.id = p_penduduk_id
      and p.desa_id = p_desa_id
    limit 1
  ),
  hierarchy as (
    select w.id, w.wilayah_induk_id, w.jenis_wilayah, w.nama_wilayah, 0 as depth
    from person p
    join public.wilayah_administratif w
      on w.id = p.wilayah_id
     and w.desa_id = p.desa_id
    union all
    select parent.id, parent.wilayah_induk_id, parent.jenis_wilayah,
           parent.nama_wilayah, child.depth + 1
    from hierarchy child
    join public.wilayah_administratif parent
      on parent.id = child.wilayah_induk_id
     and parent.desa_id = p_desa_id
    where child.depth < 10
  ),
  village as (
    select h.nama_wilayah, h.jenis_wilayah
    from hierarchy h
    where lower(h.jenis_wilayah) in ('desa', 'kelurahan')
    order by h.depth desc
    limit 1
  ),
  dusun_row as (
    select h.nama_wilayah
    from hierarchy h
    where lower(h.jenis_wilayah) = 'dusun'
    order by h.depth desc
    limit 1
  )
  select
    coalesce(
      nullif(pg_catalog.btrim(p.alamat), ''),
      nullif(pg_catalog.btrim(p_snapshot ->> 'alamat'), ''),
      nullif(pg_catalog.btrim(p_snapshot ->> 'alamat_domisili'), ''),
      ''
    ),
    coalesce(nullif(pg_catalog.btrim(p.rt), ''), nullif(pg_catalog.btrim(p_snapshot ->> 'rt'), ''), ''),
    coalesce(nullif(pg_catalog.btrim(p.rw), ''), nullif(pg_catalog.btrim(p_snapshot ->> 'rw'), ''), ''),
    coalesce(
      nullif(pg_catalog.btrim(p.dusun), ''),
      nullif(pg_catalog.btrim(p_snapshot ->> 'dusun'), ''),
      nullif(pg_catalog.btrim(dusun_row.nama_wilayah), ''),
      ''
    ),
    coalesce(
      nullif(pg_catalog.btrim(p_snapshot -> 'alamat_wilayah' ->> 'village_name'), ''),
      nullif(pg_catalog.btrim(p.alamat_wilayah ->> 'village_name'), ''),
      nullif(pg_catalog.btrim(village.nama_wilayah), ''),
      case when p.id is not null then (
        select nullif(pg_catalog.btrim(d.nama), '')
        from public.desa d
        where d.id = p.desa_id
          and d.aktif = true
      ) end,
      ''
    ),
    coalesce(
      nullif(pg_catalog.btrim(p_snapshot -> 'alamat_wilayah' ->> 'village_type'), ''),
      nullif(pg_catalog.btrim(p.alamat_wilayah ->> 'village_type'), ''),
      nullif(pg_catalog.btrim(village.jenis_wilayah), ''),
      ''
    )
  into v_street, v_rt, v_rw, v_dusun, v_village, v_village_type
  from (select 1) as anchor
  left join person p on true
  left join village on true
  left join dusun_row on true;

  if v_street <> '' then
    if v_street ~* '^(jl\.?|jln\.?)[[:space:]]*' then
      v_street := pg_catalog.regexp_replace(v_street, '^(jl\.?|jln\.?)[[:space:]]*', 'Jalan ', 'i');
    elsif v_street !~* '^(jalan|gang|lorong)([[:space:]]|$)' then
      v_street := 'Jalan ' || v_street;
    end if;
  end if;

  if v_rt <> '' then
    v_rt := 'RT ' || pg_catalog.regexp_replace(v_rt, '^rt[[:space:]]*', '', 'i');
  end if;
  if v_rw <> '' then
    v_rw := 'RW ' || pg_catalog.regexp_replace(v_rw, '^rw[[:space:]]*', '', 'i');
  end if;

  if v_dusun <> '' then
    if v_street <> '' and pg_catalog.strpos(pg_catalog.lower(v_street), pg_catalog.lower(v_dusun)) > 0 then
      v_dusun := '';
    elsif v_dusun !~* '^dusun([[:space:]]|$)' then
      v_dusun := 'Dusun ' || v_dusun;
    end if;
  end if;

  if v_village <> '' and v_village !~* '^(desa|kelurahan)([[:space:]]|$)' then
    if lower(v_village_type) = 'kelurahan' then
      v_village := 'Kelurahan ' || v_village;
    elsif lower(v_village_type) = 'desa' then
      v_village := 'Desa ' || v_village;
    else
      v_village := 'Desa/Kelurahan ' || v_village;
    end if;
  end if;

  v_parts := array[
    nullif(v_street, ''),
    nullif(pg_catalog.concat_ws(' ', nullif(v_rt, ''), nullif(v_rw, '')), ''),
    nullif(v_dusun, ''),
    nullif(v_village, '')
  ];

  return coalesce(
    nullif(pg_catalog.array_to_string(pg_catalog.array_remove(v_parts, null::text), ', '), ''),
    'Alamat belum tercatat'
  );
end;
$function$;

notify pgrst, 'reload schema';
