-- Map geometry editor support: Text layers, safe preview and atomic building deletion.
ALTER TABLE public.peta_layer
  DROP CONSTRAINT IF EXISTS peta_layer_geometri_check;

ALTER TABLE public.peta_layer
  ADD CONSTRAINT peta_layer_geometri_check
  CHECK (tipe_geometri IN ('LineString', 'Polygon', 'Point', 'Text'));

ALTER TABLE public.peta_layer
  ADD COLUMN IF NOT EXISTS ukuran_teks smallint NOT NULL DEFAULT 13,
  ADD COLUMN IF NOT EXISTS tebal_teks boolean NOT NULL DEFAULT false;

ALTER TABLE public.peta_layer
  DROP CONSTRAINT IF EXISTS peta_layer_ukuran_teks_check;

ALTER TABLE public.peta_layer
  ADD CONSTRAINT peta_layer_ukuran_teks_check
  CHECK (ukuran_teks BETWEEN 8 AND 48);

CREATE OR REPLACE FUNCTION public.pratinjau_union_polygon_bangunan(
  p_desa_id uuid,
  p_ids uuid[]
)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path TO 'pg_catalog', 'public', 'private', 'extensions'
AS $$
DECLARE
  v_expected integer;
  v_found integer;
  v_geometry jsonb;
BEGIN
  IF NOT private.has_active_village_role(
    p_desa_id,
    ARRAY[
      'administrator_platform',
      'kepala_desa',
      'sekretaris_desa',
      'kasi_pemerintahan',
      'operator_desa'
    ]::text[]
  ) THEN
    RAISE EXCEPTION 'Anda tidak memiliki hak untuk melihat pratinjau Union polygon bangunan.';
  END IF;

  SELECT count(DISTINCT selected_id)
    INTO v_expected
  FROM unnest(coalesce(p_ids, ARRAY[]::uuid[])) AS selected(selected_id);

  IF v_expected < 2 THEN
    RAISE EXCEPTION 'Pilih minimal dua polygon untuk pratinjau Union.';
  END IF;

  SELECT count(*)
    INTO v_found
  FROM public.bangunan_rumah b
  WHERE b.desa_id = p_desa_id
    AND b.id = ANY(p_ids);

  IF v_found <> v_expected THEN
    RAISE EXCEPTION 'Sebagian polygon tidak ditemukan atau bukan milik desa ini. Muat ulang peta.';
  END IF;

  SELECT extensions.ST_AsGeoJSON(
    extensions.ST_Multi(
      extensions.ST_CollectionExtract(
        extensions.ST_UnaryUnion(
          extensions.ST_Collect(
            extensions.ST_MakeValid(
              extensions.ST_SetSRID(
                extensions.ST_GeomFromGeoJSON(b.bentuk_geojson::text),
                4326
              )
            )
          )
        ),
        3
      )
    )
  )::jsonb
    INTO v_geometry
  FROM public.bangunan_rumah b
  WHERE b.desa_id = p_desa_id
    AND b.id = ANY(p_ids);

  IF v_geometry IS NULL
     OR v_geometry ->> 'type' <> 'MultiPolygon'
     OR jsonb_array_length(coalesce(v_geometry -> 'coordinates', '[]'::jsonb)) < 1 THEN
    RAISE EXCEPTION 'Pratinjau Union tidak menghasilkan geometri polygon yang valid.';
  END IF;

  RETURN v_geometry;
END;
$$;

REVOKE ALL ON FUNCTION public.pratinjau_union_polygon_bangunan(uuid, uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.pratinjau_union_polygon_bangunan(uuid, uuid[]) TO authenticated;

CREATE OR REPLACE FUNCTION public.hapus_polygon_bangunan_dengan_relasi(
  p_desa_id uuid,
  p_bangunan_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path TO 'pg_catalog', 'public', 'private'
AS $$
DECLARE
  v_house_exists boolean;
  v_household_ids uuid[];
  v_deleted_links integer := 0;
BEGIN
  IF NOT private.has_active_village_role(
    p_desa_id,
    ARRAY[
      'administrator_platform',
      'kepala_desa',
      'sekretaris_desa',
      'kasi_pemerintahan',
      'operator_desa'
    ]::text[]
  ) THEN
    RAISE EXCEPTION 'Anda tidak memiliki hak untuk menghapus polygon bangunan.';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.bangunan_rumah b
    WHERE b.id = p_bangunan_id
      AND b.desa_id = p_desa_id
  )
    INTO v_house_exists;

  IF NOT v_house_exists THEN
    RAISE EXCEPTION 'Polygon tidak ditemukan atau bukan milik desa ini.';
  END IF;

  -- Return the KK identities whose active building relation is being released.
  SELECT coalesce(array_agg(DISTINCT rel.kartu_keluarga_id), ARRAY[]::uuid[])
    INTO v_household_ids
  FROM public.bangunan_rumah_kartu_keluarga rel
  WHERE rel.desa_id = p_desa_id
    AND rel.bangunan_id = p_bangunan_id
    AND rel.berlaku_sampai IS NULL;

  -- Only building-to-KK relation rows are removed; KK and resident master rows are not deleted.
  DELETE FROM public.bangunan_rumah_kartu_keluarga rel
  WHERE rel.desa_id = p_desa_id
    AND rel.bangunan_id = p_bangunan_id;

  GET DIAGNOSTICS v_deleted_links = ROW_COUNT;

  DELETE FROM public.bangunan_rumah b
  WHERE b.id = p_bangunan_id
    AND b.desa_id = p_desa_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Polygon berubah ketika sedang dihapus. Muat ulang peta.';
  END IF;

  RETURN jsonb_build_object(
    'id', p_bangunan_id,
    'jumlah_relasi_dihapus', v_deleted_links,
    'kartu_keluarga_ids', to_jsonb(v_household_ids)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.hapus_polygon_bangunan_dengan_relasi(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.hapus_polygon_bangunan_dengan_relasi(uuid, uuid) TO authenticated;
