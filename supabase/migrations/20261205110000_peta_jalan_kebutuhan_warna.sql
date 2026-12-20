-- Warna kustom per blok pemeliharaan/pembangunan jalan.
-- NULL berarti gunakan warna otomatis berdasarkan jenis dan status.
ALTER TABLE public.peta_jalan_kebutuhan
  ADD COLUMN IF NOT EXISTS warna text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'peta_jalan_kebutuhan_warna_hex_check'
      AND conrelid = 'public.peta_jalan_kebutuhan'::regclass
  ) THEN
    ALTER TABLE public.peta_jalan_kebutuhan
      ADD CONSTRAINT peta_jalan_kebutuhan_warna_hex_check
      CHECK (warna IS NULL OR warna ~ '^#[0-9A-Fa-f]{6}$');
  END IF;
END;
$$;

COMMENT ON COLUMN public.peta_jalan_kebutuhan.warna IS
  'Warna kustom blok jalan dalam format #RRGGBB. NULL menggunakan warna otomatis sesuai jenis kebutuhan dan status.';
