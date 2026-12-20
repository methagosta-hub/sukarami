ALTER TABLE public.data_administrasi
  DROP CONSTRAINT IF EXISTS data_administrasi_bangunan_id_fkey;

ALTER TABLE public.data_administrasi
  ADD CONSTRAINT data_administrasi_bangunan_id_fkey
  FOREIGN KEY (bangunan_id)
  REFERENCES public.bangunan_rumah(id)
  ON DELETE CASCADE;

COMMENT ON CONSTRAINT data_administrasi_bangunan_id_fkey
  ON public.data_administrasi
  IS 'Record administrasi berbasis rumah ikut dibersihkan saat polygon rumah dihapus; riwayat perubahan tercatat melalui audit trigger.';
