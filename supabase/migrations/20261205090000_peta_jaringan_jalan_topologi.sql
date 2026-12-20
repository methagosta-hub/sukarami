-- Topologi jaringan jalan: simpul, koneksi ruas, dan sinkronisasi otomatis.
-- Ruas tetap disimpan terpisah di peta_elemen agar nama, kelas, lebar, dan atributnya tidak hilang.

create extension if not exists postgis with schema extensions;
grant usage on schema extensions to authenticated;

create table if not exists public.peta_jalan_node (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  posisi extensions.geometry(Point, 4326) not null,
  posisi_geojson jsonb not null,
  jenis_node text not null default 'ujung',
  jumlah_ruas integer not null default 1,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  constraint peta_jalan_node_jenis_check check (jenis_node in ('ujung','simpang')),
  constraint peta_jalan_node_jumlah_check check (jumlah_ruas >= 1),
  constraint peta_jalan_node_geojson_check check (
    jsonb_typeof(posisi_geojson) = 'object'
    and posisi_geojson ->> 'type' = 'Point'
    and jsonb_typeof(posisi_geojson -> 'coordinates') = 'array'
  )
);

create index if not exists peta_jalan_node_desa_idx
  on public.peta_jalan_node (desa_id);
create index if not exists peta_jalan_node_posisi_gix
  on public.peta_jalan_node using gist (posisi);

create table if not exists public.peta_jalan_koneksi (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  node_id uuid not null references public.peta_jalan_node(id) on delete cascade,
  ruas_id uuid not null references public.peta_elemen(id) on delete cascade,
  posisi_ruas text not null default 'tengah',
  jarak_dari_awal_m numeric(12,2) not null default 0,
  dibuat_pada timestamptz not null default now(),
  constraint peta_jalan_koneksi_posisi_check check (posisi_ruas in ('awal','tengah','akhir')),
  constraint peta_jalan_koneksi_jarak_check check (jarak_dari_awal_m >= 0),
  constraint peta_jalan_koneksi_node_ruas_unique unique (node_id, ruas_id)
);

create index if not exists peta_jalan_koneksi_desa_idx
  on public.peta_jalan_koneksi (desa_id);
create index if not exists peta_jalan_koneksi_ruas_idx
  on public.peta_jalan_koneksi (ruas_id);
create index if not exists peta_jalan_koneksi_node_idx
  on public.peta_jalan_koneksi (node_id);

alter table public.peta_jalan_node enable row level security;
alter table public.peta_jalan_koneksi enable row level security;
grant select, insert, update, delete on public.peta_jalan_node to authenticated;
grant select, insert, update, delete on public.peta_jalan_koneksi to authenticated;

drop policy if exists peta_jalan_node_select_petugas on public.peta_jalan_node;
create policy peta_jalan_node_select_petugas on public.peta_jalan_node
for select to authenticated
using (private.has_active_village_role(desa_id, array[
  'administrator_platform','kepala_desa','sekretaris_desa',
  'kasi_pemerintahan','operator_desa','petugas_pelayanan'
]::text[]));

drop policy if exists peta_jalan_node_insert_operator on public.peta_jalan_node;
create policy peta_jalan_node_insert_operator on public.peta_jalan_node
for insert to authenticated
with check (private.has_active_village_role(desa_id, array[
  'administrator_platform','kepala_desa','sekretaris_desa',
  'kasi_pemerintahan','operator_desa'
]::text[]));

drop policy if exists peta_jalan_node_update_operator on public.peta_jalan_node;
create policy peta_jalan_node_update_operator on public.peta_jalan_node
for update to authenticated
using (private.has_active_village_role(desa_id, array[
  'administrator_platform','kepala_desa','sekretaris_desa',
  'kasi_pemerintahan','operator_desa'
]::text[]))
with check (private.has_active_village_role(desa_id, array[
  'administrator_platform','kepala_desa','sekretaris_desa',
  'kasi_pemerintahan','operator_desa'
]::text[]));

drop policy if exists peta_jalan_node_delete_operator on public.peta_jalan_node;
create policy peta_jalan_node_delete_operator on public.peta_jalan_node
for delete to authenticated
using (private.has_active_village_role(desa_id, array[
  'administrator_platform','kepala_desa','sekretaris_desa',
  'kasi_pemerintahan','operator_desa'
]::text[]));

drop policy if exists peta_jalan_koneksi_select_petugas on public.peta_jalan_koneksi;
create policy peta_jalan_koneksi_select_petugas on public.peta_jalan_koneksi
for select to authenticated
using (private.has_active_village_role(desa_id, array[
  'administrator_platform','kepala_desa','sekretaris_desa',
  'kasi_pemerintahan','operator_desa','petugas_pelayanan'
]::text[]));

drop policy if exists peta_jalan_koneksi_insert_operator on public.peta_jalan_koneksi;
create policy peta_jalan_koneksi_insert_operator on public.peta_jalan_koneksi
for insert to authenticated
with check (private.has_active_village_role(desa_id, array[
  'administrator_platform','kepala_desa','sekretaris_desa',
  'kasi_pemerintahan','operator_desa'
]::text[]));

drop policy if exists peta_jalan_koneksi_update_operator on public.peta_jalan_koneksi;
create policy peta_jalan_koneksi_update_operator on public.peta_jalan_koneksi
for update to authenticated
using (private.has_active_village_role(desa_id, array[
  'administrator_platform','kepala_desa','sekretaris_desa',
  'kasi_pemerintahan','operator_desa'
]::text[]))
with check (private.has_active_village_role(desa_id, array[
  'administrator_platform','kepala_desa','sekretaris_desa',
  'kasi_pemerintahan','operator_desa'
]::text[]));

drop policy if exists peta_jalan_koneksi_delete_operator on public.peta_jalan_koneksi;
create policy peta_jalan_koneksi_delete_operator on public.peta_jalan_koneksi
for delete to authenticated
using (private.has_active_village_role(desa_id, array[
  'administrator_platform','kepala_desa','sekretaris_desa',
  'kasi_pemerintahan','operator_desa'
]::text[]));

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
      v_station := extensions.ST_LineLocatePoint(v_other_line, v_projected)
        * extensions.ST_Length(v_other_line::extensions.geography);
      v_length := extensions.ST_Length(v_other_line::extensions.geography);
      v_position := case
        when v_station <= p_toleransi_m then 'awal'
        when v_length - v_station <= p_toleransi_m then 'akhir'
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

comment on table public.peta_jalan_node is
  'Node topologi jaringan jalan desa: endpoint dan simpang hasil snapping/interseksi centerline.';
comment on table public.peta_jalan_koneksi is
  'Relasi node dengan ruas jalan; ruas tetap menjadi objek terpisah agar atribut kelas dan lebar tetap utuh.';
comment on function public.sinkronkan_jaringan_jalan(uuid, uuid, numeric) is
  'Menyinkronkan endpoint dan interseksi centerline ruas jalan ke node dan koneksi jaringan.';
