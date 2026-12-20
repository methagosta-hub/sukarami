/*
  PEMBERSIHAN DATA LAYANAN & PERSURATAN - DESA Sukarami
  ==========================================================
  CATATAN: Eksekusi berhasil dilakukan pada 1 Desember 2026.
  File ini disimpan sebagai catatan/referensi. Jangan jalankan ulang
  tanpa memastikan bahwa data baru yang mungkin sudah dimasukkan boleh dihapus.

  Cakupan:
  - Hapus permohonan layanan dan semua detail/cascading-nya.
  - Hapus persyaratan, kolom formulir, versi layanan, dan jenis layanan.
  - Hapus seluruh Master Template beserta semua versinya.
  - Hapus surat terbit/draft, surat masuk/keluar, disposisi,
    alur tanda tangan, riwayat tanda tangan/revisi.
  - Hapus seluruh relasi paket template.
  - RESET nomor_urut_surat hingga 0 baris.

  Dipertahankan:
  - public.penduduk
  - public.pengguna, public.peran, public.pengguna_peran
  - public.desa dan semua master wilayah/jabatan
  - konfigurasi_notifikasi serta modul lain di luar cakupan

  Verifikasi setelah eksekusi:
  - penduduk: 102
  - pengguna: 3
  - peran: 14
  - pengguna_peran: 3
  - seluruh tabel transaksi/konfigurasi layanan dan persuratan di bawah: 0

  Catatan Storage:
  - SQL tidak menghapus file fisik Supabase Storage.
  - Objek yang masih tersimpan: arsip-surat-private=18,
    permohonan-warga-private=21, surat-pdf-qr=11 (total 50).
  - Penghapusan Storage API belum dilakukan karena CLI lokal tidak memiliki
    privilege untuk mengakses endpoint proyek.
*/

-- Catat desa secara eksplisit dan pastikan hanya satu desa aktif yang cocok.
DO $cleanup$
DECLARE
  v_desa_id uuid;
  v_penduduk_before bigint;
  v_pengguna_before bigint;
  v_peran_before bigint;
  v_pengguna_peran_before bigint;
BEGIN
  SELECT d.id INTO STRICT v_desa_id
  FROM public.desa d
  WHERE d.slug = 'bandar-jaya'
    AND d.aktif = true;

  SELECT count(*) INTO v_penduduk_before
  FROM public.penduduk WHERE desa_id = v_desa_id;
  SELECT count(*) INTO v_pengguna_before
  FROM public.pengguna WHERE desa_id = v_desa_id;
  SELECT count(*) INTO v_peran_before FROM public.peran;
  SELECT count(*) INTO v_pengguna_peran_before FROM public.pengguna_peran;

  DELETE FROM public.notifikasi
  WHERE desa_id = v_desa_id
    AND sumber_tabel IN (
      'permohonan_layanan','surat_terbit','surat_masuk',
      'surat_keluar','jenis_layanan','templat_surat'
    );

  DELETE FROM public.riwayat_penandatanganan_surat
  WHERE desa_id = v_desa_id;

  DELETE FROM public.riwayat_revisi_draft_surat
  WHERE desa_id = v_desa_id;

  DELETE FROM public.alur_penandatanganan_surat
  WHERE desa_id = v_desa_id;

  DELETE FROM public.disposisi_surat
  WHERE desa_id = v_desa_id;

  DELETE FROM public.surat_masuk
  WHERE desa_id = v_desa_id;

  DELETE FROM public.surat_keluar
  WHERE desa_id = v_desa_id;

  DELETE FROM public.permohonan_template_surat
  WHERE desa_id = v_desa_id;

  DELETE FROM public.surat_terbit
  WHERE desa_id = v_desa_id;

  DELETE FROM public.penduduk_sementara
  WHERE desa_id = v_desa_id;

  DELETE FROM public.permohonan_layanan
  WHERE desa_id = v_desa_id;

  -- Lepas keterkaitan legacy Master Template agar trigger sinkronisasi
  -- tidak menghalangi penghapusan template.
  UPDATE public.jenis_layanan
  SET gunakan_template_surat = false,
      templat_surat_id = null
  WHERE desa_id = v_desa_id
    AND (gunakan_template_surat = true OR templat_surat_id IS NOT NULL);

  DELETE FROM public.layanan_template_surat
  WHERE desa_id = v_desa_id;

  -- Reset nomor surat: penghitung untuk desa ini benar-benar dikosongkan.
  DELETE FROM public.nomor_urut_surat
  WHERE desa_id = v_desa_id;

  DELETE FROM public.persyaratan_layanan
  WHERE desa_id = v_desa_id;

  DELETE FROM public.kolom_formulir_layanan
  WHERE desa_id = v_desa_id;

  DELETE FROM public.versi_jenis_layanan
  WHERE desa_id = v_desa_id;

  DELETE FROM public.jenis_layanan
  WHERE desa_id = v_desa_id;

  -- Versi draft/terbit/arsip ikut terhapus melalui FK CASCADE.
  DELETE FROM public.templat_surat
  WHERE desa_id = v_desa_id;

  -- Pemeriksaan pelindung: tabel penduduk dan identitas/role tidak boleh berubah.
  IF (SELECT count(*) FROM public.penduduk WHERE desa_id = v_desa_id)
       <> v_penduduk_before THEN
    RAISE EXCEPTION 'Jumlah penduduk berubah; transaksi dibatalkan.';
  END IF;

  IF (SELECT count(*) FROM public.pengguna WHERE desa_id = v_desa_id)
       <> v_pengguna_before THEN
    RAISE EXCEPTION 'Jumlah pengguna berubah; transaksi dibatalkan.';
  END IF;

  IF (SELECT count(*) FROM public.peran) <> v_peran_before THEN
    RAISE EXCEPTION 'Jumlah peran berubah; transaksi dibatalkan.';
  END IF;

  IF (SELECT count(*) FROM public.pengguna_peran) <> v_pengguna_peran_before THEN
    RAISE EXCEPTION 'Relasi pengguna-peran berubah; transaksi dibatalkan.';
  END IF;
END;
$cleanup$;

-- Verifikasi hasil. Semua jumlah operasional pada baris ini harus 0.
SELECT
  (SELECT count(*) FROM public.penduduk
   WHERE desa_id = (SELECT id FROM public.desa WHERE slug='bandar-jaya' AND aktif=true)) AS penduduk_dipertahankan,
  (SELECT count(*) FROM public.pengguna
   WHERE desa_id = (SELECT id FROM public.desa WHERE slug='bandar-jaya' AND aktif=true)) AS pengguna_dipertahankan,
  (SELECT count(*) FROM public.peran) AS jumlah_peran,
  (SELECT count(*) FROM public.pengguna_peran) AS relasi_pengguna_peran,
  (SELECT count(*) FROM public.permohonan_layanan
   WHERE desa_id = (SELECT id FROM public.desa WHERE slug='bandar-jaya' AND aktif=true)) AS sisa_permohonan,
  (SELECT count(*) FROM public.jenis_layanan
   WHERE desa_id = (SELECT id FROM public.desa WHERE slug='bandar-jaya' AND aktif=true)) AS sisa_jenis_layanan,
  (SELECT count(*) FROM public.templat_surat
   WHERE desa_id = (SELECT id FROM public.desa WHERE slug='bandar-jaya' AND aktif=true)) AS sisa_master_template,
  (SELECT count(*) FROM public.surat_terbit
   WHERE desa_id = (SELECT id FROM public.desa WHERE slug='bandar-jaya' AND aktif=true)) AS sisa_surat_terbit,
  (SELECT count(*) FROM public.surat_masuk
   WHERE desa_id = (SELECT id FROM public.desa WHERE slug='bandar-jaya' AND aktif=true)) AS sisa_surat_masuk,
  (SELECT count(*) FROM public.surat_keluar
   WHERE desa_id = (SELECT id FROM public.desa WHERE slug='bandar-jaya' AND aktif=true)) AS sisa_surat_keluar,
  (SELECT count(*) FROM public.nomor_urut_surat
   WHERE desa_id = (SELECT id FROM public.desa WHERE slug='bandar-jaya' AND aktif=true)) AS sisa_nomor_urut_surat;
