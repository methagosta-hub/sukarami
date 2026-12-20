-- Correct per-road station calculation when a new road meets multiple existing roads.
create or replace function public.sinkronkan_jaringan_jalan(
  p_desa_id uuid,
  p_ruas_id uuid,
  p_toleransi_m numeric default 1.5
)
returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog, public, private, extensions
as $$
declare
  v_ruas public.peta_elemen%rowtype;
  v_line extensions.geometry;
  v_other_line extensions.geometry;
  v_candidate extensions.geometry;
  v_projected extensions.geometry;
  v_node_id uuid;
  v_station numeric;
  v_length numeric;
  v_nodes integer := 0;
  v_connections integer := 0;
  v_junctions integer := 0;
  v_position text;
  v_other_length numeric;
  v_other record;
begin
  if not private.has_active_village_role(
    p_desa_id,
    array[
      'administrator_platform','kepala_desa','sekretaris_desa',
      'kasi_pemerintahan','operator_desa'
    ]::text[]
  ) then
    raise exception 'Anda tidak memiliki hak untuk menyinkronkan jaringan jalan.';
  end if;

  if p_toleransi_m is null or p_toleransi_m < 0.1 or p_toleransi_m > 10 then
    raise exception 'Toleransi snapping harus antara 0,1 sampai 10 meter.';
  end if;

  select *
    into v_ruas
  from public.peta_elemen
  where id = p_ruas_id
    and desa_id = p_desa_id
    and jenis_fitur = 'jalan'
    and centerline_geojson is not null
  for update;

  if not found then
    raise exception 'Ruas jalan tidak ditemukan atau tidak memiliki garis tengah.';
  end if;

  v_line := extensions.ST_LineMerge(
    extensions.ST_SetSRID(
      extensions.ST_GeomFromGeoJSON(v_ruas.centerline_geojson::text),
      4326
    )
  );

  if v_line is null
    or extensions.ST_IsEmpty(v_line)
    or extensions.GeometryType(v_line) <> 'LINESTRING' then
    raise exception 'Centerline ruas harus berupa LineString yang valid.';
  end if;

  v_length := extensions.ST_Length(v_line::extensions.geography);

  -- Rebuild only this road's links. Other road records and attributes remain untouched.
  delete from public.peta_jalan_koneksi
  where desa_id = p_desa_id and ruas_id = p_ruas_id;

  delete from public.peta_jalan_node n
  where n.desa_id = p_desa_id
    and not exists (
      select 1 from public.peta_jalan_koneksi c where c.node_id = n.id
    );

  -- Endpoints are always represented, even when the road is not connected yet.
  -- Exact intersections with other centerlines become automatic junction candidates.
  for v_candidate in
    select candidate.geom
    from (
      select extensions.ST_StartPoint(v_line) as geom
      union
      select extensions.ST_EndPoint(v_line) as geom
      union
      select (dumped).geom as geom
      from public.peta_elemen other_element
      cross join lateral extensions.ST_Dump(
        extensions.ST_CollectionExtract(
          extensions.ST_Intersection(
            v_line,
            extensions.ST_LineMerge(
              extensions.ST_SetSRID(
                extensions.ST_GeomFromGeoJSON(other_element.centerline_geojson::text),
                4326
              )
            )
          ),
          1
        )
      ) as dumped
      where other_element.desa_id = p_desa_id
        and other_element.id <> p_ruas_id
        and other_element.jenis_fitur = 'jalan'
        and other_element.centerline_geojson is not null
        and extensions.ST_Intersects(
          v_line,
          extensions.ST_LineMerge(
            extensions.ST_SetSRID(
              extensions.ST_GeomFromGeoJSON(other_element.centerline_geojson::text),
              4326
            )
          )
        )
    ) candidate
    where candidate.geom is not null
  loop
    select n.id
      into v_node_id
    from public.peta_jalan_node n
    where n.desa_id = p_desa_id
      and extensions.ST_DWithin(
        n.posisi::extensions.geography,
        v_candidate::extensions.geography,
        p_toleransi_m
      )
    order by extensions.ST_Distance(
      n.posisi::extensions.geography,
      v_candidate::extensions.geography
    )
    limit 1;

    if v_node_id is null then
      insert into public.peta_jalan_node (
        desa_id, posisi, posisi_geojson, jenis_node, jumlah_ruas
      )
      values (
        p_desa_id,
        v_candidate,
        extensions.ST_AsGeoJSON(v_candidate)::jsonb,
        'ujung',
        1
      )
      returning id into v_node_id;
    end if;

    v_station := extensions.ST_LineLocatePoint(v_line, v_candidate) * v_length;
    v_position := case
      when v_station <= p_toleransi_m then 'awal'
      when v_length - v_station <= p_toleransi_m then 'akhir'
      else 'tengah'
    end;

    insert into public.peta_jalan_koneksi (
      desa_id, node_id, ruas_id, posisi_ruas, jarak_dari_awal_m
    )
    values (p_desa_id, v_node_id, p_ruas_id, v_position, greatest(v_station, 0))
    on conflict (node_id, ruas_id) do update
      set posisi_ruas = excluded.posisi_ruas,
          jarak_dari_awal_m = excluded.jarak_dari_awal_m;

    -- Attach every other centerline that reaches this candidate within the metre tolerance.
    for v_other in
      select other_element.id, other_element.centerline_geojson
      from public.peta_elemen other_element
      where other_element.desa_id = p_desa_id
        and other_element.id <> p_ruas_id
        and other_element.jenis_fitur = 'jalan'
        and other_element.centerline_geojson is not null
    loop
      v_other_line := extensions.ST_LineMerge(
        extensions.ST_SetSRID(
          extensions.ST_GeomFromGeoJSON(v_other.centerline_geojson::text),
          4326
        )
      );

      if v_other_line is null
        or extensions.GeometryType(v_other_line) <> 'LINESTRING'
        or not extensions.ST_DWithin(
          v_other_line::extensions.geography,
          v_candidate::extensions.geography,
          p_toleransi_m
        ) then
        continue;
      end if;

      v_projected := extensions.ST_ClosestPoint(v_other_line, v_candidate);
      v_other_length := extensions.ST_Length(v_other_line::extensions.geography);
      v_station := extensions.ST_LineLocatePoint(v_other_line, v_projected)
        * v_other_length;
      v_position := case
        when v_station <= p_toleransi_m then 'awal'
        when v_other_length - v_station <= p_toleransi_m then 'akhir'
        else 'tengah'
      end;

      insert into public.peta_jalan_koneksi (
        desa_id, node_id, ruas_id, posisi_ruas, jarak_dari_awal_m
      )
      values (p_desa_id, v_node_id, v_other.id, v_position, greatest(v_station, 0))
      on conflict (node_id, ruas_id) do update
        set posisi_ruas = excluded.posisi_ruas,
            jarak_dari_awal_m = excluded.jarak_dari_awal_m;
    end loop;

    v_nodes := v_nodes + 1;
    v_node_id := null;
  end loop;

  update public.peta_jalan_node n
  set
    jumlah_ruas = counts.total_ruas,
    jenis_node = case when counts.total_ruas >= 2 then 'simpang' else 'ujung' end,
    diperbarui_pada = now()
  from (
    select c.node_id, count(distinct c.ruas_id)::integer as total_ruas
    from public.peta_jalan_koneksi c
    where c.desa_id = p_desa_id
      and c.node_id in (
        select c2.node_id
        from public.peta_jalan_koneksi c2
        where c2.desa_id = p_desa_id and c2.ruas_id = p_ruas_id
      )
    group by c.node_id
  ) counts
  where n.id = counts.node_id;

  select count(*)::integer
    into v_connections
  from public.peta_jalan_koneksi
  where desa_id = p_desa_id and ruas_id = p_ruas_id;

  select count(*)::integer
    into v_junctions
  from public.peta_jalan_node n
  where n.desa_id = p_desa_id
    and n.jenis_node = 'simpang'
    and exists (
      select 1
      from public.peta_jalan_koneksi c
      where c.node_id = n.id and c.ruas_id = p_ruas_id
    );

  return jsonb_build_object(
    'ruas_id', p_ruas_id,
    'panjang_m', round(extensions.ST_Length(
      v_line::extensions.geography
    )::numeric, 2),
    'jumlah_node_diperiksa', v_nodes,
    'jumlah_koneksi', v_connections,
    'jumlah_simpang', v_junctions,
    'toleransi_m', p_toleransi_m
  );
end;
$$;

revoke all on function public.sinkronkan_jaringan_jalan(uuid, uuid, numeric) from public;
grant execute on function public.sinkronkan_jaringan_jalan(uuid, uuid, numeric) to authenticated;
