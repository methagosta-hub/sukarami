-- Backfill alamat administratif nasional untuk seluruh data Desa Sukarami.
-- Referensi diverifikasi melalui API wilayah yang dipakai AddressIndonesiaField:
-- Emsifa API v2, metadata updated_at 2026-11-29.
-- Kode: Provinsi 16, Kabupaten 16.06, Kecamatan 16.06.01, Desa 16.06.01.2005.
-- Idempotent: mengisi/mengoreksi field referensi wilayah dan mempertahankan key JSON lain.
-- Kolom alamat jalan, RT, RW, dan dusun tidak diubah.

DO $$
DECLARE
  v_desa_id uuid;
  v_region jsonb := jsonb_build_object(
    'province_code', '16',
    'province_name', 'Sumatera Selatan',
    'regency_code', '16.06',
    'regency_name', 'Kabupaten Musi Banyuasin',
    'district_code', '16.06.01',
    'district_name', 'Sekayu',
    'village_code', '16.06.01.2005',
    'village_name', 'Sukarami',
    'postal_code', '30711',
    'source', 'emsifa',
    'source_updated_at', '2026-11-29'
  );
  v_penduduk_updated integer := 0;
  v_kk_updated integer := 0;
  v_desa_updated integer := 0;
BEGIN
  SELECT id
    INTO v_desa_id
  FROM public.desa
  WHERE slug = 'bandar-jaya'
    AND aktif = true;

  IF v_desa_id IS NULL THEN
    RAISE EXCEPTION 'Desa Sukarami aktif tidak ditemukan. Tidak ada data yang diubah.';
  END IF;

  IF (SELECT count(*) FROM public.desa WHERE slug = 'bandar-jaya') <> 1 THEN
    RAISE EXCEPTION 'Slug bandar-jaya tidak unik. Tidak ada data yang diubah.';
  END IF;

  UPDATE public.penduduk
  SET alamat_wilayah = COALESCE(alamat_wilayah, '{}'::jsonb) || v_region
  WHERE desa_id = v_desa_id;
  GET DIAGNOSTICS v_penduduk_updated = ROW_COUNT;

  UPDATE public.kartu_keluarga
  SET alamat_wilayah = COALESCE(alamat_wilayah, '{}'::jsonb) || v_region
  WHERE desa_id = v_desa_id;
  GET DIAGNOSTICS v_kk_updated = ROW_COUNT;

  UPDATE public.desa
  SET
    provinsi = 'Sumatera Selatan',
    kabupaten = 'Kabupaten Musi Banyuasin',
    kecamatan = 'Sekayu',
    kode_pos = '30711',
    alamat_wilayah = COALESCE(alamat_wilayah, '{}'::jsonb) || v_region
  WHERE id = v_desa_id;
  GET DIAGNOSTICS v_desa_updated = ROW_COUNT;

  RAISE NOTICE 'Alamat wilayah berhasil disinkronkan. Penduduk: %, Kartu keluarga: %, Master desa: %.',
    v_penduduk_updated, v_kk_updated, v_desa_updated;
END
$$;
