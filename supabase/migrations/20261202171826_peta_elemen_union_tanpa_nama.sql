-- Elemen tematik boleh digambar sementara tanpa nama, lalu digabungkan per layer.
-- Rumah sengaja tetap memakai tabel dan alur tersendiri karena terhubung ke KK/NIK.

alter table public.peta_elemen
  alter column nama drop not null;

alter table public.peta_elemen
  drop constraint if exists peta_elemen_geojson_check;

alter table public.peta_elemen
  add constraint peta_elemen_geojson_check check (
    jsonb_typeof(bentuk_geojson) = 'object'
    and (
      (bentuk_geojson ->> 'type' = 'Point'
        and jsonb_typeof(bentuk_geojson -> 'coordinates') = 'array')
      or (bentuk_geojson ->> 'type' = 'MultiPoint'
        and jsonb_typeof(bentuk_geojson -> 'coordinates') = 'array')
      or (bentuk_geojson ->> 'type' = 'LineString'
        and jsonb_typeof(bentuk_geojson -> 'coordinates') = 'array')
      or (bentuk_geojson ->> 'type' = 'MultiLineString'
        and jsonb_typeof(bentuk_geojson -> 'coordinates') = 'array')
      or (bentuk_geojson ->> 'type' = 'Polygon'
        and jsonb_typeof(bentuk_geojson -> 'coordinates') = 'array')
      or (bentuk_geojson ->> 'type' = 'MultiPolygon'
        and jsonb_typeof(bentuk_geojson -> 'coordinates') = 'array')
    )
  );

create or replace function public.gabungkan_elemen_peta(
  p_desa_id uuid,
  p_layer_id uuid,
  p_ids uuid[],
  p_nama text default null,
  p_keterangan text default null,
  p_pengguna_id uuid default null
)
returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog, public, private, extensions
as $$
declare
  v_layer public.peta_layer%rowtype;
  v_main_id uuid;
  v_expected integer;
  v_found integer;
  v_geometry extensions.geometry;
  v_result jsonb;
  v_type text;
begin
  if not private.has_active_village_role(
    p_desa_id,
    array[
      'administrator_platform',
      'kepala_desa',
      'sekretaris_desa',
      'kasi_pemerintahan',
      'operator_desa'
    ]::text[]
  ) then
    raise exception 'Anda tidak memiliki hak untuk menggabungkan elemen peta.';
  end if;

  select *
    into v_layer
  from public.peta_layer
  where id = p_layer_id
    and desa_id = p_desa_id;

  if not found then
    raise exception 'Layer tidak ditemukan pada desa ini.';
  end if;

  if v_layer.tipe_geometri not in ('Polygon', 'LineString', 'Point') then
    raise exception 'Jenis geometri layer tidak didukung.';
  end if;

  if v_layer.tipe_geometri = 'Point' then
    -- MultiPoint dipakai sebagai satu objek bernama yang dapat berisi beberapa titik.
    null;
  end if;

  select count(distinct selected_id)
    into v_expected
  from unnest(coalesce(p_ids, array[]::uuid[])) as selected(selected_id);

  if v_expected < 2 then
    raise exception 'Pilih minimal dua objek pada layer yang sama untuk Union.';
  end if;

  v_main_id := p_ids[1];

  select count(*)
    into v_found
  from public.peta_elemen e
  where e.desa_id = p_desa_id
    and e.layer_id = p_layer_id
    and e.id = any(p_ids);

  if v_found <> v_expected then
    raise exception 'Objek terpilih harus berasal dari layer yang sama dan masih tersedia.';
  end if;

  select extensions.ST_UnaryUnion(
           extensions.ST_Collect(
             extensions.ST_MakeValid(
               extensions.ST_SetSRID(
                 extensions.ST_GeomFromGeoJSON(e.bentuk_geojson::text),
                 4326
               )
             )
           )
         )
    into v_geometry
  from public.peta_elemen e
  where e.desa_id = p_desa_id
    and e.layer_id = p_layer_id
    and e.id = any(p_ids);

  if v_geometry is null or extensions.ST_IsEmpty(v_geometry) then
    raise exception 'Hasil Union kosong atau tidak valid.';
  end if;

  if v_layer.tipe_geometri = 'Polygon' then
    v_geometry := extensions.ST_Multi(
      extensions.ST_CollectionExtract(v_geometry, 3)
    );
  elsif v_layer.tipe_geometri = 'LineString' then
    v_geometry := extensions.ST_LineMerge(
      extensions.ST_CollectionExtract(v_geometry, 2)
    );
  else
    v_geometry := extensions.ST_Multi(
      extensions.ST_CollectionExtract(v_geometry, 1)
    );
  end if;

  if v_geometry is null or extensions.ST_IsEmpty(v_geometry) then
    raise exception 'Union tidak menghasilkan geometri yang sesuai dengan tipe layer.';
  end if;

  v_type := extensions.GeometryType(v_geometry);
  if v_layer.tipe_geometri = 'Polygon' and v_type <> 'MULTIPOLYGON' then
    raise exception 'Union polygon tidak menghasilkan MultiPolygon yang valid.';
  elsif v_layer.tipe_geometri = 'LineString'
    and v_type not in ('LINESTRING', 'MULTILINESTRING') then
    raise exception 'Union garis tidak menghasilkan LineString yang valid.';
  elsif v_layer.tipe_geometri = 'Point' and v_type <> 'MULTIPOINT' then
    raise exception 'Union titik tidak menghasilkan MultiPoint yang valid.';
  end if;

  v_result := extensions.ST_AsGeoJSON(v_geometry)::jsonb;

  update public.peta_elemen
  set
    bentuk_geojson = v_result,
    nama = nullif(btrim(coalesce(p_nama, '')), ''),
    keterangan = nullif(btrim(coalesce(p_keterangan, '')), ''),
    diperbarui_oleh = p_pengguna_id,
    diperbarui_pada = now()
  where desa_id = p_desa_id
    and id = v_main_id;

  delete from public.peta_elemen
  where desa_id = p_desa_id
    and layer_id = p_layer_id
    and id = any(p_ids)
    and id <> v_main_id;

  return jsonb_build_object(
    'id', v_main_id,
    'layer_id', p_layer_id,
    'jenis_geometri', v_type,
    'jumlah_objek_digabung', v_expected,
    'nama', nullif(btrim(coalesce(p_nama, '')), '')
  );
end;
$$;

revoke all on function public.gabungkan_elemen_peta(uuid, uuid, uuid[], text, text, uuid) from public;
grant execute on function public.gabungkan_elemen_peta(uuid, uuid, uuid[], text, text, uuid) to authenticated;
