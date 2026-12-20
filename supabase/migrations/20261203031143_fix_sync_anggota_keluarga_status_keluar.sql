-- Use the only supported inactive status value from anggota_keluarga_status_anggota_check.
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

  -- Close stale active memberships to other KK numbers. 'keluar' is an
  -- allowed status in the existing anggota_keluarga CHECK constraint.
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