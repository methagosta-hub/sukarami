-- Kelola anggota keluarga melalui detail KK pada Peta Kependudukan.
-- Tidak menambah/mengubah tabel, kolom, atau data penduduk.
-- Trigger private.trg_sync_anggota_keluarga_nomor_kk tetap menjadi sumber
-- sinkronisasi ketika nomor_kartu_keluarga penduduk diarahkan ke KK aktif.

DROP POLICY IF EXISTS anggota_keluarga_insert_petugas_peta
  ON public.anggota_keluarga;

CREATE POLICY anggota_keluarga_insert_petugas_peta
ON public.anggota_keluarga
FOR INSERT
TO authenticated
WITH CHECK (
  private.has_active_village_role(
    anggota_keluarga.desa_id,
    ARRAY[
      'administrator_platform',
      'kepala_desa',
      'sekretaris_desa',
      'kasi_pemerintahan',
      'operator_desa'
    ]::text[]
  )
  AND anggota_keluarga.status_anggota = 'aktif'
  AND anggota_keluarga.tanggal_akhir IS NULL
  AND EXISTS (
    SELECT 1
    FROM public.kartu_keluarga AS kk
    JOIN public.penduduk AS p
      ON p.id = anggota_keluarga.penduduk_id
     AND p.desa_id = kk.desa_id
    WHERE kk.id = anggota_keluarga.kartu_keluarga_id
      AND kk.desa_id = anggota_keluarga.desa_id
      AND kk.status_kk = 'aktif'
      AND p.status_penduduk = 'aktif'
      AND regexp_replace(coalesce(kk.nomor_kk, ''), '[^0-9]', '', 'g') <> ''
      AND regexp_replace(coalesce(kk.nomor_kk, ''), '[^0-9]', '', 'g')
          = regexp_replace(coalesce(p.nomor_kartu_keluarga, ''), '[^0-9]', '', 'g')
  )
);

DROP POLICY IF EXISTS anggota_keluarga_update_petugas_peta
  ON public.anggota_keluarga;

CREATE POLICY anggota_keluarga_update_petugas_peta
ON public.anggota_keluarga
FOR UPDATE
TO authenticated
USING (
  private.has_active_village_role(
    anggota_keluarga.desa_id,
    ARRAY[
      'administrator_platform',
      'kepala_desa',
      'sekretaris_desa',
      'kasi_pemerintahan',
      'operator_desa'
    ]::text[]
  )
  AND EXISTS (
    SELECT 1
    FROM public.kartu_keluarga AS kk
    JOIN public.penduduk AS p
      ON p.id = anggota_keluarga.penduduk_id
     AND p.desa_id = kk.desa_id
    WHERE kk.id = anggota_keluarga.kartu_keluarga_id
      AND kk.desa_id = anggota_keluarga.desa_id
  )
)
WITH CHECK (
  private.has_active_village_role(
    anggota_keluarga.desa_id,
    ARRAY[
      'administrator_platform',
      'kepala_desa',
      'sekretaris_desa',
      'kasi_pemerintahan',
      'operator_desa'
    ]::text[]
  )
  AND anggota_keluarga.status_anggota = 'aktif'
  AND anggota_keluarga.tanggal_akhir IS NULL
  AND EXISTS (
    SELECT 1
    FROM public.kartu_keluarga AS kk
    JOIN public.penduduk AS p
      ON p.id = anggota_keluarga.penduduk_id
     AND p.desa_id = kk.desa_id
    WHERE kk.id = anggota_keluarga.kartu_keluarga_id
      AND kk.desa_id = anggota_keluarga.desa_id
      AND kk.status_kk = 'aktif'
      AND p.status_penduduk = 'aktif'
      AND regexp_replace(coalesce(kk.nomor_kk, ''), '[^0-9]', '', 'g') <> ''
      AND regexp_replace(coalesce(kk.nomor_kk, ''), '[^0-9]', '', 'g')
          = regexp_replace(coalesce(p.nomor_kartu_keluarga, ''), '[^0-9]', '', 'g')
  )
);
