-- Allow the Kependudukan workspace to manage KK master rows without
-- requiring a house polygon. All writes remain behind a role-checked RPC;
-- direct INSERT/UPDATE policies on kartu_keluarga are intentionally not added.

CREATE OR REPLACE FUNCTION private.perangkat_simpan_master_kk(
  p_desa_id uuid,
  p_kartu_keluarga_id uuid,
  p_payload jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_kk_id uuid;
  v_old_head_id uuid;
  v_head_id uuid;
  v_nomor_kk text;
  v_nomor_digits text;
  v_status_kk text;
  v_alamat_wilayah jsonb;
  v_alamat text;
  v_rt text;
  v_rw text;
  v_dusun text;
  v_tanggal_terbit date;
  v_perlu_verifikasi boolean;
  v_catatan_verifikasi text;
BEGIN
  IF auth.uid() IS NULL
     OR NOT private.has_active_village_role(
       p_desa_id,
       ARRAY[
         'administrator_platform',
         'kepala_desa',
         'sekretaris_desa',
         'kasi_pemerintahan',
         'operator_desa'
       ]::text[]
     ) THEN
    RAISE EXCEPTION 'Anda tidak memiliki hak untuk mengelola Master Kartu Keluarga.';
  END IF;

  IF p_payload IS NULL OR pg_catalog.jsonb_typeof(p_payload) <> 'object' THEN
    RAISE EXCEPTION 'Data Master KK tidak valid.';
  END IF;

  v_nomor_kk := nullif(pg_catalog.btrim(p_payload ->> 'nomor_kk'), '');
  IF v_nomor_kk IS NULL OR pg_catalog.length(v_nomor_kk) > 64 THEN
    RAISE EXCEPTION 'Nomor KK wajib diisi dan maksimal 64 karakter.';
  END IF;

  v_nomor_digits := pg_catalog.regexp_replace(v_nomor_kk, '[^0-9]', '', 'g');
  v_head_id := nullif(p_payload ->> 'kepala_keluarga_id', '')::uuid;
  v_status_kk := coalesce(nullif(pg_catalog.btrim(p_payload ->> 'status_kk'), ''), 'aktif');
  v_alamat_wilayah := coalesce(p_payload -> 'alamat_wilayah', '{}'::jsonb);
  v_alamat := nullif(pg_catalog.btrim(p_payload ->> 'alamat'), '');
  v_rt := nullif(pg_catalog.btrim(p_payload ->> 'rt'), '');
  v_rw := nullif(pg_catalog.btrim(p_payload ->> 'rw'), '');
  v_dusun := nullif(pg_catalog.btrim(p_payload ->> 'dusun'), '');
  v_tanggal_terbit := nullif(p_payload ->> 'tanggal_terbit', '')::date;
  v_perlu_verifikasi := coalesce((p_payload ->> 'perlu_verifikasi')::boolean, false);
  v_catatan_verifikasi := nullif(pg_catalog.btrim(p_payload ->> 'catatan_verifikasi'), '');

  IF v_status_kk NOT IN ('aktif', 'pindah', 'tidak_aktif') THEN
    RAISE EXCEPTION 'Status KK tidak dikenal.';
  END IF;

  IF pg_catalog.jsonb_typeof(v_alamat_wilayah) <> 'object' THEN
    RAISE EXCEPTION 'Alamat wilayah KK harus berupa objek wilayah yang valid.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.kartu_keluarga kk
    WHERE kk.desa_id = p_desa_id
      AND (p_kartu_keluarga_id IS NULL OR kk.id <> p_kartu_keluarga_id)
      AND (
        kk.nomor_kk = v_nomor_kk
        OR (
          v_nomor_digits <> ''
          AND pg_catalog.regexp_replace(coalesce(kk.nomor_kk, ''), '[^0-9]', '', 'g') = v_nomor_digits
        )
      )
  ) THEN
    RAISE EXCEPTION 'Nomor KK ini sudah digunakan pada data Kartu Keluarga lain.';
  END IF;

  IF v_head_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM public.penduduk p
    WHERE p.id = v_head_id
      AND p.desa_id = p_desa_id
      AND p.status_penduduk = 'aktif'
  ) THEN
    RAISE EXCEPTION 'Kepala keluarga harus merupakan penduduk aktif di desa ini.';
  END IF;

  IF v_status_kk = 'aktif' AND v_head_id IS NOT NULL THEN
    IF EXISTS (
      SELECT 1
      FROM public.kartu_keluarga other_kk
      WHERE other_kk.desa_id = p_desa_id
        AND other_kk.status_kk = 'aktif'
        AND other_kk.kepala_keluarga_id = v_head_id
        AND (p_kartu_keluarga_id IS NULL OR other_kk.id <> p_kartu_keluarga_id)
    ) THEN
      RAISE EXCEPTION 'Penduduk tersebut sudah menjadi kepala keluarga pada KK aktif lain.';
    END IF;

    IF EXISTS (
      SELECT 1
      FROM public.anggota_keluarga ak
      WHERE ak.desa_id = p_desa_id
        AND ak.penduduk_id = v_head_id
        AND ak.status_anggota = 'aktif'
        AND ak.tanggal_akhir IS NULL
        AND (p_kartu_keluarga_id IS NULL OR ak.kartu_keluarga_id <> p_kartu_keluarga_id)
    ) THEN
      RAISE EXCEPTION 'Calon kepala keluarga masih menjadi anggota aktif KK lain. Pindahkan keanggotaan terlebih dahulu.';
    END IF;
  END IF;

  IF p_kartu_keluarga_id IS NULL THEN
    INSERT INTO public.kartu_keluarga (
      desa_id,
      nomor_kk,
      kepala_keluarga_id,
      alamat_wilayah,
      alamat,
      rt,
      rw,
      dusun,
      tanggal_terbit,
      status_kk,
      perlu_verifikasi,
      catatan_verifikasi
    )
    VALUES (
      p_desa_id,
      v_nomor_kk,
      v_head_id,
      v_alamat_wilayah,
      v_alamat,
      v_rt,
      v_rw,
      v_dusun,
      v_tanggal_terbit,
      v_status_kk,
      v_perlu_verifikasi,
      v_catatan_verifikasi
    )
    RETURNING id INTO v_kk_id;
  ELSE
    SELECT kk.kepala_keluarga_id
      INTO v_old_head_id
    FROM public.kartu_keluarga kk
    WHERE kk.id = p_kartu_keluarga_id
      AND kk.desa_id = p_desa_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'KK tidak ditemukan pada desa ini.';
    END IF;

    UPDATE public.kartu_keluarga
    SET nomor_kk = v_nomor_kk,
        kepala_keluarga_id = v_head_id,
        alamat_wilayah = v_alamat_wilayah,
        alamat = v_alamat,
        rt = v_rt,
        rw = v_rw,
        dusun = v_dusun,
        tanggal_terbit = v_tanggal_terbit,
        status_kk = v_status_kk,
        perlu_verifikasi = v_perlu_verifikasi,
        catatan_verifikasi = v_catatan_verifikasi
    WHERE id = p_kartu_keluarga_id
      AND desa_id = p_desa_id
    RETURNING id INTO v_kk_id;
  END IF;

  IF v_old_head_id IS NOT NULL
     AND v_old_head_id IS DISTINCT FROM v_head_id THEN
    UPDATE public.anggota_keluarga
    SET hubungan_keluarga = 'belum diverifikasi'
    WHERE desa_id = p_desa_id
      AND kartu_keluarga_id = v_kk_id
      AND penduduk_id = v_old_head_id
      AND status_anggota = 'aktif'
      AND tanggal_akhir IS NULL;
  END IF;

  -- A missing head is valid. Only create/promote a head membership when a
  -- real active resident was selected; the table trigger keeps same-number
  -- resident matches as unverified members when the head remains empty.
  IF v_status_kk = 'aktif' AND v_head_id IS NOT NULL THEN
    UPDATE public.penduduk
    SET nomor_kartu_keluarga = v_nomor_kk
    WHERE id = v_head_id
      AND desa_id = p_desa_id
      AND status_penduduk = 'aktif';

    INSERT INTO public.anggota_keluarga AS current_member (
      desa_id,
      kartu_keluarga_id,
      penduduk_id,
      hubungan_keluarga,
      nomor_urut,
      tanggal_mulai,
      tanggal_akhir,
      status_anggota
    )
    VALUES (
      p_desa_id,
      v_kk_id,
      v_head_id,
      'kepala keluarga',
      1,
      current_date,
      NULL,
      'aktif'
    )
    ON CONFLICT (desa_id, kartu_keluarga_id, penduduk_id)
    DO UPDATE SET
      hubungan_keluarga = 'kepala keluarga',
      nomor_urut = 1,
      tanggal_mulai = CASE
        WHEN current_member.status_anggota = 'aktif'
          AND current_member.tanggal_akhir IS NULL
        THEN current_member.tanggal_mulai
        ELSE current_date
      END,
      tanggal_akhir = NULL,
      status_anggota = 'aktif';
  END IF;

  IF v_status_kk = 'aktif' THEN
    UPDATE public.penduduk p
    SET nomor_kartu_keluarga = v_nomor_kk,
        alamat = v_alamat,
        rt = v_rt,
        rw = v_rw,
        dusun = v_dusun
    FROM public.anggota_keluarga ak
    WHERE ak.desa_id = p_desa_id
      AND ak.kartu_keluarga_id = v_kk_id
      AND ak.penduduk_id = p.id
      AND ak.status_anggota = 'aktif'
      AND ak.tanggal_akhir IS NULL
      AND p.desa_id = p_desa_id
      AND p.status_penduduk = 'aktif'
      AND (
        p.nomor_kartu_keluarga IS DISTINCT FROM v_nomor_kk
        OR p.alamat IS DISTINCT FROM v_alamat
        OR p.rt IS DISTINCT FROM v_rt
        OR p.rw IS DISTINCT FROM v_rw
        OR p.dusun IS DISTINCT FROM v_dusun
      );
  END IF;

  RETURN v_kk_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.perangkat_simpan_kartu_keluarga(
  p_desa_id uuid,
  p_kartu_keluarga_id uuid,
  p_payload jsonb
)
RETURNS uuid
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $function$
  SELECT private.perangkat_simpan_master_kk(
    p_desa_id,
    p_kartu_keluarga_id,
    p_payload
  );
$function$;

REVOKE ALL ON FUNCTION private.perangkat_simpan_master_kk(uuid, uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.perangkat_simpan_master_kk(uuid, uuid, jsonb) TO authenticated;

REVOKE ALL ON FUNCTION public.perangkat_simpan_kartu_keluarga(uuid, uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.perangkat_simpan_kartu_keluarga(uuid, uuid, jsonb) TO authenticated;
