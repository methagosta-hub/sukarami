-- Add administration records attached directly to house/building polygons.
-- Existing KK and resident records remain unchanged.

ALTER TABLE public.kategori_administrasi
  DROP CONSTRAINT IF EXISTS kategori_administrasi_basis_entitas_check;

ALTER TABLE public.kategori_administrasi
  ADD CONSTRAINT kategori_administrasi_basis_entitas_check
  CHECK (basis_entitas IN (
    'kartu_keluarga',
    'anggota_keluarga',
    'bangunan_rumah_tertaut_kk',
    'bangunan_rumah_semua'
  ));

ALTER TABLE public.data_administrasi
  ADD COLUMN IF NOT EXISTS bangunan_id uuid;

ALTER TABLE public.data_administrasi
  ADD CONSTRAINT data_administrasi_bangunan_id_fkey
  FOREIGN KEY (bangunan_id)
  REFERENCES public.bangunan_rumah(id)
  ON DELETE RESTRICT;

ALTER TABLE public.data_administrasi
  DROP CONSTRAINT IF EXISTS data_administrasi_satu_entitas;

ALTER TABLE public.data_administrasi
  ADD CONSTRAINT data_administrasi_satu_entitas
  CHECK (
    (kartu_keluarga_id IS NOT NULL AND penduduk_id IS NULL AND bangunan_id IS NULL)
    OR (kartu_keluarga_id IS NULL AND penduduk_id IS NOT NULL AND bangunan_id IS NULL)
    OR (kartu_keluarga_id IS NULL AND penduduk_id IS NULL AND bangunan_id IS NOT NULL)
  );

CREATE UNIQUE INDEX IF NOT EXISTS data_administrasi_unik_bangunan
  ON public.data_administrasi (desa_id, kategori_id, bangunan_id, periode, kode_referensi)
  WHERE bangunan_id IS NOT NULL AND status_verifikasi <> 'diarsipkan';

CREATE INDEX IF NOT EXISTS data_administrasi_bangunan_idx
  ON public.data_administrasi (desa_id, bangunan_id)
  WHERE bangunan_id IS NOT NULL;

CREATE OR REPLACE FUNCTION private.validasi_data_administrasi()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
DECLARE
  v_basis text;
BEGIN
  SELECT k.basis_entitas INTO v_basis
  FROM public.kategori_administrasi k
  WHERE k.id = NEW.kategori_id
    AND k.desa_id = NEW.desa_id
    AND k.aktif = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kategori administrasi tidak ditemukan, tidak aktif, atau bukan milik desa ini.';
  END IF;

  -- Every submitted value must refer to an active field configured for this category.
  IF EXISTS (
    SELECT 1
    FROM jsonb_each(NEW.nilai) entry
    LEFT JOIN public.field_kategori_administrasi f
      ON f.kategori_id = NEW.kategori_id
      AND f.desa_id = NEW.desa_id
      AND f.kunci = entry.key
      AND f.aktif = true
    WHERE f.id IS NULL
  ) THEN
    RAISE EXCEPTION 'Data memuat field yang tidak terdaftar pada kategori ini.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.field_kategori_administrasi f
    WHERE f.kategori_id = NEW.kategori_id
      AND f.desa_id = NEW.desa_id
      AND f.aktif = true
      AND f.wajib = true
      AND (
        NOT (NEW.nilai ? f.kunci)
        OR NEW.nilai -> f.kunci = 'null'::jsonb
        OR NEW.nilai -> f.kunci = '""'::jsonb
      )
  ) THEN
    RAISE EXCEPTION 'Field wajib pada kategori ini belum diisi.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_each(NEW.nilai) entry
    JOIN public.field_kategori_administrasi f
      ON f.kategori_id = NEW.kategori_id
      AND f.desa_id = NEW.desa_id
      AND f.kunci = entry.key
      AND f.aktif = true
    WHERE NOT (
      (f.jenis_data = 'checkbox' AND jsonb_typeof(entry.value) = 'boolean')
      OR (f.jenis_data IN ('number','currency') AND jsonb_typeof(entry.value) = 'number')
      OR (f.jenis_data = 'multiselect' AND jsonb_typeof(entry.value) = 'array')
      OR (f.jenis_data IN ('text','textarea','select','date','period','file') AND jsonb_typeof(entry.value) = 'string')
    )
  ) THEN
    RAISE EXCEPTION 'Satu atau lebih nilai tidak sesuai dengan jenis field yang ditentukan.';
  END IF;

  IF v_basis = 'kartu_keluarga' THEN
    IF NEW.kartu_keluarga_id IS NULL OR NEW.penduduk_id IS NOT NULL OR NEW.bangunan_id IS NOT NULL THEN
      RAISE EXCEPTION 'Kategori ini harus ditautkan ke satu Kartu Keluarga.';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.kartu_keluarga kk
      WHERE kk.id = NEW.kartu_keluarga_id
        AND kk.desa_id = NEW.desa_id
        AND kk.status_kk = 'aktif'
    ) THEN
      RAISE EXCEPTION 'Kartu Keluarga tidak ditemukan atau tidak aktif di desa ini.';
    END IF;

  ELSIF v_basis = 'anggota_keluarga' THEN
    IF NEW.penduduk_id IS NULL OR NEW.kartu_keluarga_id IS NOT NULL OR NEW.bangunan_id IS NOT NULL THEN
      RAISE EXCEPTION 'Kategori ini harus ditautkan ke satu anggota/penduduk.';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.penduduk p
      WHERE p.id = NEW.penduduk_id
        AND p.desa_id = NEW.desa_id
        AND p.status_penduduk = 'aktif'
    ) THEN
      RAISE EXCEPTION 'Penduduk tidak ditemukan atau tidak aktif di desa ini.';
    END IF;

  ELSIF v_basis IN ('bangunan_rumah_tertaut_kk', 'bangunan_rumah_semua') THEN
    IF NEW.bangunan_id IS NULL OR NEW.kartu_keluarga_id IS NOT NULL OR NEW.penduduk_id IS NOT NULL THEN
      RAISE EXCEPTION 'Kategori ini harus ditautkan ke satu bangunan rumah.';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.bangunan_rumah b
      WHERE b.id = NEW.bangunan_id
        AND b.desa_id = NEW.desa_id
    ) THEN
      RAISE EXCEPTION 'Bangunan rumah tidak ditemukan atau bukan milik desa ini.';
    END IF;
    IF v_basis = 'bangunan_rumah_tertaut_kk' AND NOT EXISTS (
      SELECT 1
      FROM public.bangunan_rumah_kartu_keluarga rel
      JOIN public.kartu_keluarga kk
        ON kk.id = rel.kartu_keluarga_id
       AND kk.desa_id = rel.desa_id
      WHERE rel.desa_id = NEW.desa_id
        AND rel.bangunan_id = NEW.bangunan_id
        AND rel.berlaku_sampai IS NULL
        AND kk.status_kk = 'aktif'
    ) THEN
      RAISE EXCEPTION 'Kategori ini hanya menerima rumah yang memiliki tautan ke KK aktif.';
    END IF;

  ELSE
    RAISE EXCEPTION 'Basis pendataan kategori tidak dikenali.';
  END IF;

  NEW.diperbarui_pada := now();
  RETURN NEW;
END;
$function$;

COMMENT ON COLUMN public.data_administrasi.bangunan_id IS
  'Bangunan rumah yang menjadi entitas pendataan untuk kategori berbasis rumah.';
COMMENT ON COLUMN public.kategori_administrasi.basis_entitas IS
  'Basis pendataan: KK, individu, rumah bertaut KK aktif, atau seluruh rumah termasuk yang belum bertaut.';
COMMENT ON TABLE public.data_administrasi IS
  'Data kategori dinamis yang ditautkan tepat ke satu KK, penduduk, atau bangunan rumah.';
