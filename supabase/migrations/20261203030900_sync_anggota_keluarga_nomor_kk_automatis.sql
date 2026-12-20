-- Synchronize household memberships using the normalized KK number.
-- Existing explicit family relations are preserved. New inferred family roles are marked
-- "belum diverifikasi" rather than guessed as spouse/child/etc.

CREATE UNIQUE INDEX IF NOT EXISTS kartu_keluarga_desa_nomor_kk_digit_uidx
ON public.kartu_keluarga (
  desa_id,
  (regexp_replace(coalesce(nomor_kk, ''), '[^0-9]', '', 'g'))
)
WHERE regexp_replace(coalesce(nomor_kk, ''), '[^0-9]', '', 'g') <> '';

CREATE INDEX IF NOT EXISTS penduduk_desa_nomor_kk_digit_idx
ON public.penduduk (
  desa_id,
  (regexp_replace(coalesce(nomor_kartu_keluarga, ''), '[^0-9]', '', 'g'))
)
WHERE regexp_replace(coalesce(nomor_kartu_keluarga, ''), '[^0-9]', '', 'g') <> '';

CREATE OR REPLACE FUNCTION private.sync_anggota_keluarga_from_nomor_kk(
  p_desa_id uuid,
  p_kartu_keluarga_id uuid
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_nomor_kk text;
  v_kepala_id uuid;
  v_inserted integer := 0;
BEGIN
  IF auth.uid() IS NOT NULL
     AND NOT private.has_active_village_role(
       p_desa_id,
       ARRAY[
         'administrator_platform',
         'kepala_desa',
         'sekretaris_desa',
         'kasi_pemerintahan',
         'operator_desa'
       ]::text[]
     ) THEN
    RAISE EXCEPTION 'Anda tidak memiliki hak untuk menyinkronkan anggota Kartu Keluarga.';
  END IF;

  SELECT
    regexp_replace(coalesce(kk.nomor_kk, ''), '[^0-9]', '', 'g'),
    kk.kepala_keluarga_id
  INTO v_nomor_kk, v_kepala_id
  FROM public.kartu_keluarga kk
  WHERE kk.id = p_kartu_keluarga_id
    AND kk.desa_id = p_desa_id
    AND kk.status_kk = 'aktif'
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN 0;
  END IF;

  IF coalesce(v_nomor_kk, '') = '' AND v_kepala_id IS NULL THEN
    RETURN 0;
  END IF;

  -- The normalized resident KK number is the membership source for automatic
  -- grouping. Close stale active links to other KK records before inserting the
  -- one matching this KK. The old rows remain as history, not deleted.
  IF coalesce(v_nomor_kk, '') <> '' THEN
    UPDATE public.anggota_keluarga ak
    SET status_anggota = 'keluar',
        tanggal_akhir = current_date
    FROM public.penduduk p
    WHERE p.id = ak.penduduk_id
      AND p.desa_id = p_desa_id
      AND p.status_penduduk = 'aktif'
      AND regexp_replace(coalesce(p.nomor_kartu_keluarga, ''), '[^0-9]', '', 'g') = v_nomor_kk
      AND ak.desa_id = p_desa_id
      AND ak.kartu_keluarga_id <> p_kartu_keluarga_id
      AND ak.status_anggota = 'aktif'
      AND ak.tanggal_akhir IS NULL;
  END IF;

  -- Keep the explicit KK head relation in sync with the head field.
  IF v_kepala_id IS NOT NULL THEN
    UPDATE public.anggota_keluarga ak
    SET hubungan_keluarga = 'kepala keluarga',
        nomor_urut = coalesce(ak.nomor_urut, 1)
    WHERE ak.desa_id = p_desa_id
      AND ak.kartu_keluarga_id = p_kartu_keluarga_id
      AND ak.penduduk_id = v_kepala_id
      AND ak.status_anggota = 'aktif'
      AND ak.tanggal_akhir IS NULL
      AND ak.hubungan_keluarga IS DISTINCT FROM 'kepala keluarga';
  END IF;

  -- Add residents with the same normalized KK number.
  -- A person already active in another KK is not duplicated or silently moved here.
  WITH calon AS (
    SELECT
      p.id AS penduduk_id,
      CASE
        WHEN p.id = v_kepala_id THEN 'kepala keluarga'
        ELSE 'belum diverifikasi'
      END AS hubungan
    FROM public.penduduk p
    WHERE p.desa_id = p_desa_id
      AND p.status_penduduk = 'aktif'
      AND (
        p.id = v_kepala_id
        OR (
          coalesce(v_nomor_kk, '') <> ''
          AND regexp_replace(coalesce(p.nomor_kartu_keluarga, ''), '[^0-9]', '', 'g') = v_nomor_kk
        )
      )
      AND NOT EXISTS (
        SELECT 1
        FROM public.anggota_keluarga existing_same
        WHERE existing_same.desa_id = p_desa_id
          AND existing_same.kartu_keluarga_id = p_kartu_keluarga_id
          AND existing_same.penduduk_id = p.id
      )
      AND NOT EXISTS (
        SELECT 1
        FROM public.anggota_keluarga existing_other
        WHERE existing_other.desa_id = p_desa_id
          AND existing_other.penduduk_id = p.id
          AND existing_other.kartu_keluarga_id <> p_kartu_keluarga_id
          AND existing_other.status_anggota = 'aktif'
          AND existing_other.tanggal_akhir IS NULL
      )
  )
  INSERT INTO public.anggota_keluarga (
    desa_id,
    kartu_keluarga_id,
    penduduk_id,
    hubungan_keluarga,
    nomor_urut,
    tanggal_mulai,
    status_anggota
  )
  SELECT
    p_desa_id,
    p_kartu_keluarga_id,
    calon.penduduk_id,
    calon.hubungan,
    CASE WHEN calon.penduduk_id = v_kepala_id THEN 1 ELSE NULL END,
    current_date,
    'aktif'
  FROM calon
  ON CONFLICT (desa_id, kartu_keluarga_id, penduduk_id) DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  RETURN v_inserted;
END;
$$;

REVOKE ALL ON FUNCTION private.sync_anggota_keluarga_from_nomor_kk(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.sync_anggota_keluarga_from_nomor_kk(uuid, uuid) FROM anon, authenticated;

CREATE OR REPLACE FUNCTION private.trg_sync_anggota_keluarga_nomor_kk()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_no_baru text;
  v_no_lama text;
  v_target_kk_id uuid;
  v_kk record;
BEGIN
  IF auth.uid() IS NOT NULL
     AND NOT private.has_active_village_role(
       NEW.desa_id,
       ARRAY[
         'administrator_platform',
         'kepala_desa',
         'sekretaris_desa',
         'kasi_pemerintahan',
         'operator_desa'
       ]::text[]
     ) THEN
    RAISE EXCEPTION 'Anda tidak memiliki hak untuk menyinkronkan anggota Kartu Keluarga.';
  END IF;

  IF TG_TABLE_NAME = 'kartu_keluarga' THEN
    IF NEW.status_kk = 'aktif' THEN
      PERFORM private.sync_anggota_keluarga_from_nomor_kk(NEW.desa_id, NEW.id);
    END IF;
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'penduduk' THEN
    IF NEW.status_penduduk <> 'aktif' THEN
      RETURN NEW;
    END IF;

    v_no_baru := regexp_replace(coalesce(NEW.nomor_kartu_keluarga, ''), '[^0-9]', '', 'g');
    IF TG_OP = 'UPDATE' THEN
      v_no_lama := regexp_replace(coalesce(OLD.nomor_kartu_keluarga, ''), '[^0-9]', '', 'g');
    ELSE
      v_no_lama := '';
    END IF;

    IF v_no_baru <> '' THEN
      SELECT kk.id
      INTO v_target_kk_id
      FROM public.kartu_keluarga kk
      WHERE kk.desa_id = NEW.desa_id
        AND kk.status_kk = 'aktif'
        AND regexp_replace(coalesce(kk.nomor_kk, ''), '[^0-9]', '', 'g') = v_no_baru
      LIMIT 1;

      IF v_target_kk_id IS NOT NULL THEN
        -- When a resident's KK number is explicitly changed to another valid KK,
        -- close the old active memberships first; history remains in the table.
        IF TG_OP = 'UPDATE' AND v_no_lama IS DISTINCT FROM v_no_baru THEN
          UPDATE public.anggota_keluarga ak
          SET status_anggota = 'keluar',
              tanggal_akhir = current_date
          WHERE ak.desa_id = NEW.desa_id
            AND ak.penduduk_id = NEW.id
            AND ak.kartu_keluarga_id <> v_target_kk_id
            AND ak.status_anggota = 'aktif'
            AND ak.tanggal_akhir IS NULL;
        END IF;

        PERFORM private.sync_anggota_keluarga_from_nomor_kk(NEW.desa_id, v_target_kk_id);
      END IF;
    END IF;

    -- The head may be known through kartu_keluarga.kepala_keluarga_id even
    -- when the resident's nomor_kartu_keluarga field has not been filled.
    FOR v_kk IN
      SELECT kk.id
      FROM public.kartu_keluarga kk
      WHERE kk.desa_id = NEW.desa_id
        AND kk.status_kk = 'aktif'
        AND kk.kepala_keluarga_id = NEW.id
    LOOP
      PERFORM private.sync_anggota_keluarga_from_nomor_kk(NEW.desa_id, v_kk.id);
    END LOOP;

    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.trg_sync_anggota_keluarga_nomor_kk() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.trg_sync_anggota_keluarga_nomor_kk() FROM anon, authenticated;

DROP TRIGGER IF EXISTS trg_sync_anggota_keluarga_after_kk_change ON public.kartu_keluarga;
CREATE TRIGGER trg_sync_anggota_keluarga_after_kk_change
AFTER INSERT OR UPDATE OF nomor_kk, kepala_keluarga_id, status_kk
ON public.kartu_keluarga
FOR EACH ROW
EXECUTE FUNCTION private.trg_sync_anggota_keluarga_nomor_kk();

DROP TRIGGER IF EXISTS trg_sync_anggota_keluarga_after_penduduk_change ON public.penduduk;
CREATE TRIGGER trg_sync_anggota_keluarga_after_penduduk_change
AFTER INSERT OR UPDATE OF nomor_kartu_keluarga, status_penduduk
ON public.penduduk
FOR EACH ROW
EXECUTE FUNCTION private.trg_sync_anggota_keluarga_nomor_kk();

-- Idempotent backfill: synchronize every active KK, including those already
-- attached to map polygons. Existing explicit membership rows are not overwritten.
DO $$
DECLARE
  v_kk record;
  v_inserted integer;
  v_total_inserted integer := 0;
BEGIN
  FOR v_kk IN
    SELECT kk.id, kk.desa_id
    FROM public.kartu_keluarga kk
    WHERE kk.status_kk = 'aktif'
    ORDER BY kk.desa_id, kk.nomor_kk
  LOOP
    v_inserted := private.sync_anggota_keluarga_from_nomor_kk(v_kk.desa_id, v_kk.id);
    v_total_inserted := v_total_inserted + coalesce(v_inserted, 0);
  END LOOP;

  RAISE NOTICE 'Sinkronisasi nomor KK selesai. Relasi anggota baru: %', v_total_inserted;
END;
$$;

-- Public map returns current active members only.
CREATE OR REPLACE FUNCTION public.get_public_population_map()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', b.id,
        'kode_bangunan', b.kode_bangunan,
        'bentuk_geojson', b.bentuk_geojson,
        'status_verifikasi', b.status_verifikasi,
        'alamat', b.alamat,
        'rt', b.rt,
        'rw', b.rw,
        'dusun', b.dusun,
        'memiliki_kk', EXISTS (
          SELECT 1
          FROM public.bangunan_rumah_kartu_keluarga rel
          WHERE rel.desa_id = b.desa_id
            AND rel.bangunan_id = b.id
            AND rel.berlaku_sampai IS NULL
        ),
        'households', coalesce((
          SELECT jsonb_agg(
            jsonb_build_object(
              'id', kk.id,
              'nomor_kk', kk.nomor_kk,
              'alamat', kk.alamat,
              'rt', kk.rt,
              'rw', kk.rw,
              'dusun', kk.dusun,
              'kepala_keluarga', (
                SELECT jsonb_build_object(
                  'id', head.id,
                  'nama_lengkap', head.nama_lengkap,
                  'jenis_kelamin', head.jenis_kelamin,
                  'tempat_lahir', head.tempat_lahir,
                  'tanggal_lahir', head.tanggal_lahir,
                  'agama', head.agama,
                  'status_perkawinan', head.status_perkawinan,
                  'pekerjaan', head.pekerjaan,
                  'pendidikan_terakhir', head.pendidikan_terakhir,
                  'kewarganegaraan', head.kewarganegaraan,
                  'alamat', head.alamat,
                  'rt', head.rt,
                  'rw', head.rw,
                  'dusun', head.dusun,
                  'nomor_telepon', head.nomor_telepon,
                  'email', head.email,
                  'status_penduduk', head.status_penduduk
                )
                FROM public.penduduk head
                WHERE head.id = kk.kepala_keluarga_id
                  AND head.desa_id = kk.desa_id
              ),
              'anggota_keluarga', coalesce((
                SELECT jsonb_agg(
                  jsonb_build_object(
                    'id', ak.id,
                    'hubungan_keluarga', ak.hubungan_keluarga,
                    'nomor_urut', ak.nomor_urut,
                    'status_anggota', ak.status_anggota,
                    'penduduk', (
                      SELECT jsonb_build_object(
                        'id', p.id,
                        'nama_lengkap', p.nama_lengkap,
                        'jenis_kelamin', p.jenis_kelamin,
                        'tempat_lahir', p.tempat_lahir,
                        'tanggal_lahir', p.tanggal_lahir,
                        'agama', p.agama,
                        'status_perkawinan', p.status_perkawinan,
                        'pekerjaan', p.pekerjaan,
                        'pendidikan_terakhir', p.pendidikan_terakhir,
                        'kewarganegaraan', p.kewarganegaraan,
                        'alamat', p.alamat,
                        'rt', p.rt,
                        'rw', p.rw,
                        'dusun', p.dusun,
                        'nomor_telepon', p.nomor_telepon,
                        'email', p.email,
                        'status_penduduk', p.status_penduduk
                      )
                      FROM public.penduduk p
                      WHERE p.id = ak.penduduk_id
                        AND p.desa_id = ak.desa_id
                    )
                  )
                  ORDER BY coalesce(ak.nomor_urut, 999), p.nama_lengkap
                )
                FROM public.anggota_keluarga ak
                JOIN public.penduduk p
                  ON p.id = ak.penduduk_id
                 AND p.desa_id = ak.desa_id
                WHERE ak.desa_id = kk.desa_id
                  AND ak.kartu_keluarga_id = kk.id
                  AND ak.status_anggota = 'aktif'
                  AND ak.tanggal_akhir IS NULL
              ), '[]'::jsonb)
            )
            ORDER BY kk.nomor_kk
          )
          FROM public.bangunan_rumah_kartu_keluarga rel
          JOIN public.kartu_keluarga kk
            ON kk.id = rel.kartu_keluarga_id
           AND kk.desa_id = rel.desa_id
          WHERE rel.desa_id = b.desa_id
            AND rel.bangunan_id = b.id
            AND rel.berlaku_sampai IS NULL
            AND kk.status_kk = 'aktif'
        ), '[]'::jsonb)
      )
      ORDER BY b.kode_bangunan
    ),
    '[]'::jsonb
  )
  FROM public.bangunan_rumah b
  JOIN public.desa d ON d.id = b.desa_id
  WHERE d.slug = 'bandar-jaya'
    AND b.status_verifikasi = 'terverifikasi';
$function$;
