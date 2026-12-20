-- Tambah data nama orang tua dan golongan darah pada master penduduk.
ALTER TABLE public.penduduk
  ADD COLUMN IF NOT EXISTS nama_ayah text,
  ADD COLUMN IF NOT EXISTS nama_ibu text,
  ADD COLUMN IF NOT EXISTS golongan_darah text;

COMMENT ON COLUMN public.penduduk.nama_ayah IS 'Nama ayah sesuai sumber dokumen kependudukan.';
COMMENT ON COLUMN public.penduduk.nama_ibu IS 'Nama ibu sesuai sumber dokumen kependudukan.';
COMMENT ON COLUMN public.penduduk.golongan_darah IS 'Golongan darah; nilai sumber seperti Tidak Tahu dipertahankan.';
