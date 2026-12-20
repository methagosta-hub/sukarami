-- Pengelolaan Master KK langsung dari popup Peta Kependudukan.
-- Keanggotaan KK menjadi data induk; relasi polygon hanya relasi lokasi.
-- Penghapusan anggota dilakukan dengan menutup riwayat (status_anggota='keluar'),
-- bukan menghapus data penduduk atau baris historis.

GRANT USAGE ON SCHEMA private TO authenticated;

CREATE OR REPLACE FUNCTION private.peta_simpan_master_kk(
  p_desa_id uuid,
  p_kartu_keluarga_id uuid,
  p_bangunan_id uuid,
  p_nomor_kk text,
  p_kepala_keluarga_id uuid,
  p_alamat text,
  p_rt text,
  p_rw text,
  p_dusun text,
  p_tanggal_terbit date
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_kk_id uuid;
  v_old_head_id uuid;
  v_nomor_kk text := nullif(btrim(p_nomor_kk), '');
  v_other_building uuid;
BEGIN
  IF auth.uid() IS NULL
     OR NOT private.has_active_village_role(
       p_desa_id,
       ARRAY['administrator_platform','kepala_desa','sekretaris_desa','kasi_pemerintahan','operator_desa']::text[]
     ) THEN
    RAISE EXCEPTION 'Anda tidak memiliki hak untuk mengelola Master Kartu Keluarga.';
  END IF;

  IF v_nomor_kk IS NULL OR length(v_nomor_kk) > 64 THEN
    RAISE EXCEPTION 'Nomor KK wajib diisi dan maksimal 64 karakter.';
  END IF;

  IF p_bangunan_id IS NULL THEN
    RAISE EXCEPTION 'KK harus dikelola dari polygon rumah yang sedang dipilih.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.bangunan_rumah b
    WHERE b.id = p_bangunan_id AND b.desa_id = p_desa_id
  ) THEN
    RAISE EXCEPTION 'Polygon rumah tidak ditemukan pada desa ini.';
  END IF;

  IF p_kepala_keluarga_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.penduduk p
    WHERE p.id = p_kepala_keluarga_id
      AND p.desa_id = p_desa_id
      AND p.status_penduduk = 'aktif'
  ) THEN
    RAISE EXCEPTION 'Kepala keluarga harus merupakan penduduk aktif di desa ini.';
  END IF;

  IF p_kepala_keluarga_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.kartu_keluarga kk
    WHERE kk.desa_id = p_desa_id AND kk.status_kk = 'aktif'
      AND kk.kepala_keluarga_id = p_kepala_keluarga_id
      AND (p_kartu_keluarga_id IS NULL OR kk.id <> p_kartu_keluarga_id)
  ) THEN
    RAISE EXCEPTION 'Penduduk tersebut sudah menjadi kepala keluarga pada KK aktif lain.';
  END IF;
  IF p_kartu_keluarga_id IS NULL THEN
    IF p_kepala_keluarga_id IS NOT NULL AND EXISTS (
      SELECT 1
      FROM public.anggota_keluarga ak
      WHERE ak.desa_id = p_desa_id
        AND ak.penduduk_id = p_kepala_keluarga_id
        AND ak.status_anggota = 'aktif'
        AND ak.tanggal_akhir IS NULL
    ) THEN
      RAISE EXCEPTION 'Calon kepala keluarga masih aktif pada KK lain. Pindahkan keanggotaan terlebih dahulu.';
    END IF;

    INSERT INTO public.kartu_keluarga (
      desa_id, nomor_kk, kepala_keluarga_id, alamat, rt, rw, dusun,
      tanggal_terbit, status_kk
    )
    VALUES (
      p_desa_id, v_nomor_kk, p_kepala_keluarga_id, nullif(btrim(p_alamat), ''),
      nullif(btrim(p_rt), ''), nullif(btrim(p_rw), ''), nullif(btrim(p_dusun), ''),
      p_tanggal_terbit, 'aktif'
    )
    RETURNING id INTO v_kk_id;
  ELSE
    SELECT kk.kepala_keluarga_id
      INTO v_old_head_id
    FROM public.kartu_keluarga kk
    WHERE kk.id = p_kartu_keluarga_id
      AND kk.desa_id = p_desa_id
      AND kk.status_kk = 'aktif'
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'KK tidak ditemukan atau sudah tidak aktif.';
    END IF;

    IF p_kepala_keluarga_id IS NOT NULL
       AND p_kepala_keluarga_id IS DISTINCT FROM v_old_head_id
       AND EXISTS (
         SELECT 1
         FROM public.anggota_keluarga ak
         WHERE ak.desa_id = p_desa_id
           AND ak.penduduk_id = p_kepala_keluarga_id
           AND ak.kartu_keluarga_id <> p_kartu_keluarga_id
           AND ak.status_anggota = 'aktif'
           AND ak.tanggal_akhir IS NULL
       ) THEN
      RAISE EXCEPTION 'Calon kepala keluarga masih menjadi anggota aktif KK lain.';
    END IF;

    UPDATE public.kartu_keluarga
    SET nomor_kk = v_nomor_kk,
        kepala_keluarga_id = p_kepala_keluarga_id,
        alamat = nullif(btrim(p_alamat), ''),
        rt = nullif(btrim(p_rt), ''),
        rw = nullif(btrim(p_rw), ''),
        dusun = nullif(btrim(p_dusun), ''),
        tanggal_terbit = p_tanggal_terbit
    WHERE id = p_kartu_keluarga_id
      AND desa_id = p_desa_id
    RETURNING id INTO v_kk_id;

    IF v_old_head_id IS NOT NULL
       AND v_old_head_id IS DISTINCT FROM p_kepala_keluarga_id THEN
      UPDATE public.anggota_keluarga
      SET hubungan_keluarga = 'belum diverifikasi'
      WHERE desa_id = p_desa_id
        AND kartu_keluarga_id = p_kartu_keluarga_id
        AND penduduk_id = v_old_head_id
        AND status_anggota = 'aktif'
        AND tanggal_akhir IS NULL;
    END IF;
  END IF;

  -- Kepala keluarga harus menjadi anggota aktif pada KK induknya.
  IF p_kepala_keluarga_id IS NOT NULL THEN
    UPDATE public.penduduk
    SET nomor_kartu_keluarga = v_nomor_kk
    WHERE id = p_kepala_keluarga_id
      AND desa_id = p_desa_id
      AND status_penduduk = 'aktif';

    INSERT INTO public.anggota_keluarga AS current_member (
      desa_id, kartu_keluarga_id, penduduk_id, hubungan_keluarga,
      nomor_urut, tanggal_mulai, tanggal_akhir, status_anggota
    )
    VALUES (
      p_desa_id, v_kk_id, p_kepala_keluarga_id, 'kepala keluarga',
      1, current_date, NULL, 'aktif'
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

  -- Profil setiap anggota aktif mengikuti identitas alamat dari Master KK.
  -- Relasi anggota_keluarga menjadi sumber keanggotaan dan tidak dibongkar.
  UPDATE public.penduduk p
  SET nomor_kartu_keluarga = v_nomor_kk,
      alamat = nullif(btrim(p_alamat), ''),
      rt = nullif(btrim(p_rt), ''),
      rw = nullif(btrim(p_rw), ''),
      dusun = nullif(btrim(p_dusun), '')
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
      OR p.alamat IS DISTINCT FROM nullif(btrim(p_alamat), '')
      OR p.rt IS DISTINCT FROM nullif(btrim(p_rt), '')
      OR p.rw IS DISTINCT FROM nullif(btrim(p_rw), '')
      OR p.dusun IS DISTINCT FROM nullif(btrim(p_dusun), '')
    );

  -- Tautan lokasi hanya dibuat bila belum ada. Satu KK tetap terkunci
  -- pada maksimal satu polygon aktif; melepas/menghapus polygon tidak
  -- memengaruhi keanggotaan keluarga.
  SELECT rel.bangunan_id INTO v_other_building
  FROM public.bangunan_rumah_kartu_keluarga rel
  WHERE rel.desa_id = p_desa_id
    AND rel.kartu_keluarga_id = v_kk_id
    AND rel.berlaku_sampai IS NULL
    AND rel.bangunan_id <> p_bangunan_id
  LIMIT 1;

  IF v_other_building IS NOT NULL THEN
    RAISE EXCEPTION 'KK ini masih tertaut pada polygon rumah lain.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.bangunan_rumah_kartu_keluarga rel
    WHERE rel.desa_id = p_desa_id
      AND rel.kartu_keluarga_id = v_kk_id
      AND rel.bangunan_id = p_bangunan_id
      AND rel.berlaku_sampai IS NULL
  ) THEN
    INSERT INTO public.bangunan_rumah_kartu_keluarga (
      desa_id, bangunan_id, kartu_keluarga_id, berlaku_mulai
    )
    VALUES (p_desa_id, p_bangunan_id, v_kk_id, current_date);
  END IF;

  RETURN v_kk_id;
END;
$function$;

CREATE OR REPLACE FUNCTION private.peta_tambah_anggota_kk(
  p_desa_id uuid,
  p_kartu_keluarga_id uuid,
  p_penduduk_id uuid,
  p_hubungan_keluarga text,
  p_pindahkan boolean
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_nomor_kk text;
  v_kepala_id uuid;
  v_member_id uuid;
  v_next_order smallint;
  v_active_other boolean;
BEGIN
  IF auth.uid() IS NULL
     OR NOT private.has_active_village_role(
       p_desa_id,
       ARRAY['administrator_platform','kepala_desa','sekretaris_desa','kasi_pemerintahan','operator_desa']::text[]
     ) THEN
    RAISE EXCEPTION 'Anda tidak memiliki hak untuk mengelola anggota KK.';
  END IF;

  SELECT kk.nomor_kk, kk.kepala_keluarga_id
    INTO v_nomor_kk, v_kepala_id
  FROM public.kartu_keluarga kk
  WHERE kk.id = p_kartu_keluarga_id
    AND kk.desa_id = p_desa_id
    AND kk.status_kk = 'aktif'
  FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'KK tujuan tidak ditemukan atau tidak aktif.'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.penduduk p
    WHERE p.id = p_penduduk_id AND p.desa_id = p_desa_id AND p.status_penduduk = 'aktif'
  ) THEN
    RAISE EXCEPTION 'Penduduk tidak ditemukan atau tidak aktif.';
  END IF;

  IF p_penduduk_id = v_kepala_id THEN
    p_hubungan_keluarga := 'kepala keluarga';
  ELSIF nullif(btrim(p_hubungan_keluarga), '') IS NULL OR lower(btrim(p_hubungan_keluarga)) = 'kepala keluarga' THEN
    RAISE EXCEPTION 'Pilih hubungan keluarga yang sesuai. Kepala keluarga diatur melalui data KK.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.kartu_keluarga kk
    WHERE kk.desa_id = p_desa_id
      AND kk.status_kk = 'aktif'
      AND kk.kepala_keluarga_id = p_penduduk_id
      AND kk.id <> p_kartu_keluarga_id
  ) THEN
    RAISE EXCEPTION 'Penduduk tersebut adalah kepala keluarga pada KK lain. Ubah kepala KK asal terlebih dahulu.';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.anggota_keluarga ak
    WHERE ak.desa_id = p_desa_id
      AND ak.penduduk_id = p_penduduk_id
      AND ak.kartu_keluarga_id <> p_kartu_keluarga_id
      AND ak.status_anggota = 'aktif'
      AND ak.tanggal_akhir IS NULL
  ) INTO v_active_other;

  IF v_active_other AND NOT coalesce(p_pindahkan, false) THEN
    RAISE EXCEPTION 'Penduduk masih aktif pada KK lain. Gunakan aksi Pindahkan ke KK ini bila perpindahan memang benar.';
  END IF;

  IF v_active_other THEN
    UPDATE public.anggota_keluarga
    SET status_anggota = 'keluar', tanggal_akhir = current_date
    WHERE desa_id = p_desa_id
      AND penduduk_id = p_penduduk_id
      AND kartu_keluarga_id <> p_kartu_keluarga_id
      AND status_anggota = 'aktif'
      AND tanggal_akhir IS NULL;
  END IF;

  UPDATE public.penduduk
  SET nomor_kartu_keluarga = v_nomor_kk
  WHERE id = p_penduduk_id
    AND desa_id = p_desa_id
    AND status_penduduk = 'aktif'
    AND nomor_kartu_keluarga IS DISTINCT FROM v_nomor_kk;

  SELECT coalesce(max(ak.nomor_urut), 0) + 1
    INTO v_next_order
  FROM public.anggota_keluarga ak
  WHERE ak.desa_id = p_desa_id
    AND ak.kartu_keluarga_id = p_kartu_keluarga_id
    AND ak.status_anggota = 'aktif'
    AND ak.tanggal_akhir IS NULL
    AND ak.penduduk_id <> p_penduduk_id;

  INSERT INTO public.anggota_keluarga AS current_member (
    desa_id, kartu_keluarga_id, penduduk_id, hubungan_keluarga,
    nomor_urut, tanggal_mulai, tanggal_akhir, status_anggota
  )
  VALUES (
    p_desa_id, p_kartu_keluarga_id, p_penduduk_id, p_hubungan_keluarga,
    CASE WHEN p_penduduk_id = v_kepala_id THEN 1 ELSE v_next_order END,
    current_date, NULL, 'aktif'
  )
  ON CONFLICT (desa_id, kartu_keluarga_id, penduduk_id)
  DO UPDATE SET
    hubungan_keluarga = EXCLUDED.hubungan_keluarga,
    nomor_urut = EXCLUDED.nomor_urut,
    tanggal_mulai = CASE
      WHEN current_member.status_anggota = 'aktif'
        AND current_member.tanggal_akhir IS NULL
      THEN current_member.tanggal_mulai
      ELSE current_date
    END,
    tanggal_akhir = NULL,
    status_anggota = 'aktif'
  RETURNING id INTO v_member_id;

  RETURN v_member_id;
END;
$function$;

CREATE OR REPLACE FUNCTION private.peta_ubah_hubungan_anggota_kk(
  p_desa_id uuid,
  p_kartu_keluarga_id uuid,
  p_penduduk_id uuid,
  p_hubungan_keluarga text,
  p_nomor_urut smallint
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_member_id uuid;
  v_current_head uuid;
BEGIN
  IF auth.uid() IS NULL
     OR NOT private.has_active_village_role(
       p_desa_id,
       ARRAY['administrator_platform','kepala_desa','sekretaris_desa','kasi_pemerintahan','operator_desa']::text[]
     ) THEN
    RAISE EXCEPTION 'Anda tidak memiliki hak untuk mengubah keanggotaan KK.';
  END IF;

  IF nullif(btrim(p_hubungan_keluarga), '') IS NULL OR p_nomor_urut IS NULL OR p_nomor_urut < 1 THEN
    RAISE EXCEPTION 'Hubungan keluarga dan nomor urut harus diisi dengan benar.';
  END IF;

  SELECT kk.kepala_keluarga_id INTO v_current_head
  FROM public.kartu_keluarga kk
  WHERE kk.id = p_kartu_keluarga_id
    AND kk.desa_id = p_desa_id
    AND kk.status_kk = 'aktif'
  FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'KK tidak ditemukan atau tidak aktif.'; END IF;

  SELECT ak.id INTO v_member_id
  FROM public.anggota_keluarga ak
  WHERE ak.desa_id = p_desa_id
    AND ak.kartu_keluarga_id = p_kartu_keluarga_id
    AND ak.penduduk_id = p_penduduk_id
    AND ak.status_anggota = 'aktif'
    AND ak.tanggal_akhir IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'Anggota aktif tidak ditemukan pada KK ini.'; END IF;

  IF lower(btrim(p_hubungan_keluarga)) = 'kepala keluarga' THEN
    IF EXISTS (
      SELECT 1
      FROM public.kartu_keluarga kk
      WHERE kk.desa_id = p_desa_id
        AND kk.status_kk = 'aktif'
        AND kk.kepala_keluarga_id = p_penduduk_id
        AND kk.id <> p_kartu_keluarga_id
    ) THEN
      RAISE EXCEPTION 'Penduduk tersebut sudah menjadi kepala keluarga pada KK lain.';
    END IF;

    IF EXISTS (
      SELECT 1
      FROM public.anggota_keluarga ak
      WHERE ak.desa_id = p_desa_id
        AND ak.penduduk_id = p_penduduk_id
        AND ak.kartu_keluarga_id <> p_kartu_keluarga_id
        AND ak.status_anggota = 'aktif'
        AND ak.tanggal_akhir IS NULL
    ) THEN
      RAISE EXCEPTION 'Calon kepala keluarga masih aktif sebagai anggota KK lain.';
    END IF;

    UPDATE public.anggota_keluarga
    SET hubungan_keluarga = 'belum diverifikasi'
    WHERE desa_id = p_desa_id
      AND kartu_keluarga_id = p_kartu_keluarga_id
      AND penduduk_id = v_current_head
      AND penduduk_id <> p_penduduk_id
      AND status_anggota = 'aktif'
      AND tanggal_akhir IS NULL;

    UPDATE public.kartu_keluarga
    SET kepala_keluarga_id = p_penduduk_id
    WHERE id = p_kartu_keluarga_id AND desa_id = p_desa_id;

    UPDATE public.anggota_keluarga
    SET hubungan_keluarga = 'kepala keluarga', nomor_urut = 1
    WHERE id = v_member_id;
  ELSE
    IF v_current_head = p_penduduk_id THEN
      RAISE EXCEPTION 'Tetapkan kepala keluarga pengganti terlebih dahulu sebelum mengubah hubungan orang ini.';
    END IF;

    UPDATE public.anggota_keluarga
    SET hubungan_keluarga = btrim(p_hubungan_keluarga),
        nomor_urut = p_nomor_urut
    WHERE id = v_member_id;
  END IF;

  RETURN v_member_id;
END;
$function$;

CREATE OR REPLACE FUNCTION private.peta_keluarkan_anggota_kk(
  p_desa_id uuid,
  p_kartu_keluarga_id uuid,
  p_penduduk_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_nomor_kk text;
  v_member_id uuid;
BEGIN
  IF auth.uid() IS NULL
     OR NOT private.has_active_village_role(
       p_desa_id,
       ARRAY['administrator_platform','kepala_desa','sekretaris_desa','kasi_pemerintahan','operator_desa']::text[]
     ) THEN
    RAISE EXCEPTION 'Anda tidak memiliki hak untuk mengeluarkan anggota KK.';
  END IF;

  SELECT kk.nomor_kk INTO v_nomor_kk
  FROM public.kartu_keluarga kk
  WHERE kk.id = p_kartu_keluarga_id
    AND kk.desa_id = p_desa_id
    AND kk.status_kk = 'aktif'
    AND kk.kepala_keluarga_id IS DISTINCT FROM p_penduduk_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'KK tidak ditemukan, tidak aktif, atau penduduk tersebut masih menjadi kepala keluarga.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.kartu_keluarga kk
    WHERE kk.desa_id = p_desa_id
      AND kk.status_kk = 'aktif'
      AND kk.kepala_keluarga_id = p_penduduk_id
      AND kk.id <> p_kartu_keluarga_id
  ) THEN
    RAISE EXCEPTION 'Penduduk tersebut masih menjadi kepala keluarga pada KK lain.';
  END IF;

  UPDATE public.anggota_keluarga
  SET status_anggota = 'keluar',
      tanggal_akhir = current_date
  WHERE desa_id = p_desa_id
    AND kartu_keluarga_id = p_kartu_keluarga_id
    AND penduduk_id = p_penduduk_id
    AND status_anggota = 'aktif'
    AND tanggal_akhir IS NULL
  RETURNING id INTO v_member_id;

  IF NOT FOUND THEN RAISE EXCEPTION 'Anggota aktif tidak ditemukan.'; END IF;

  UPDATE public.penduduk p
  SET nomor_kartu_keluarga = NULL
  WHERE p.id = p_penduduk_id
    AND p.desa_id = p_desa_id
    AND p.status_penduduk = 'aktif'
    AND regexp_replace(coalesce(p.nomor_kartu_keluarga, ''), '[^0-9]', '', 'g')
      = regexp_replace(coalesce(v_nomor_kk, ''), '[^0-9]', '', 'g');

  RETURN v_member_id;
END;
$function$;

-- Public RPC entrypoints are invoker wrappers. The guarded implementation stays
-- in the non-exposed private schema and checks the user's active village role.
CREATE OR REPLACE FUNCTION public.peta_simpan_master_kk(
  p_desa_id uuid, p_kartu_keluarga_id uuid, p_bangunan_id uuid,
  p_nomor_kk text, p_kepala_keluarga_id uuid, p_alamat text,
  p_rt text, p_rw text, p_dusun text, p_tanggal_terbit date
)
RETURNS uuid
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $function$
  SELECT private.peta_simpan_master_kk(
    p_desa_id, p_kartu_keluarga_id, p_bangunan_id, p_nomor_kk,
    p_kepala_keluarga_id, p_alamat, p_rt, p_rw, p_dusun, p_tanggal_terbit
  );
$function$;

CREATE OR REPLACE FUNCTION public.peta_tambah_anggota_kk(
  p_desa_id uuid, p_kartu_keluarga_id uuid, p_penduduk_id uuid,
  p_hubungan_keluarga text, p_pindahkan boolean
)
RETURNS uuid
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $function$
  SELECT private.peta_tambah_anggota_kk(
    p_desa_id, p_kartu_keluarga_id, p_penduduk_id, p_hubungan_keluarga, p_pindahkan
  );
$function$;

CREATE OR REPLACE FUNCTION public.peta_ubah_hubungan_anggota_kk(
  p_desa_id uuid, p_kartu_keluarga_id uuid, p_penduduk_id uuid,
  p_hubungan_keluarga text, p_nomor_urut smallint
)
RETURNS uuid
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $function$
  SELECT private.peta_ubah_hubungan_anggota_kk(
    p_desa_id, p_kartu_keluarga_id, p_penduduk_id, p_hubungan_keluarga, p_nomor_urut
  );
$function$;

CREATE OR REPLACE FUNCTION public.peta_keluarkan_anggota_kk(
  p_desa_id uuid, p_kartu_keluarga_id uuid, p_penduduk_id uuid
)
RETURNS uuid
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $function$
  SELECT private.peta_keluarkan_anggota_kk(p_desa_id, p_kartu_keluarga_id, p_penduduk_id);
$function$;

REVOKE ALL ON FUNCTION private.peta_simpan_master_kk(uuid,uuid,uuid,text,uuid,text,text,text,text,date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.peta_tambah_anggota_kk(uuid,uuid,uuid,text,boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.peta_ubah_hubungan_anggota_kk(uuid,uuid,uuid,text,smallint) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.peta_keluarkan_anggota_kk(uuid,uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.peta_simpan_master_kk(uuid,uuid,uuid,text,uuid,text,text,text,text,date) TO authenticated;
GRANT EXECUTE ON FUNCTION private.peta_tambah_anggota_kk(uuid,uuid,uuid,text,boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION private.peta_ubah_hubungan_anggota_kk(uuid,uuid,uuid,text,smallint) TO authenticated;
GRANT EXECUTE ON FUNCTION private.peta_keluarkan_anggota_kk(uuid,uuid,uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.peta_simpan_master_kk(uuid,uuid,uuid,text,uuid,text,text,text,text,date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.peta_tambah_anggota_kk(uuid,uuid,uuid,text,boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.peta_ubah_hubungan_anggota_kk(uuid,uuid,uuid,text,smallint) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.peta_keluarkan_anggota_kk(uuid,uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.peta_simpan_master_kk(uuid,uuid,uuid,text,uuid,text,text,text,text,date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.peta_tambah_anggota_kk(uuid,uuid,uuid,text,boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.peta_ubah_hubungan_anggota_kk(uuid,uuid,uuid,text,smallint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.peta_keluarkan_anggota_kk(uuid,uuid,uuid) TO authenticated;