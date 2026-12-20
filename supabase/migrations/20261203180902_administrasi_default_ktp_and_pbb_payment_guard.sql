-- Tambahan field bawaan untuk perubahan dokumen kependudukan.
INSERT INTO public.field_kategori_administrasi
  (desa_id, kategori_id, kunci, label, jenis_data, wajib, pilihan, petunjuk, urutan)
SELECT k.desa_id, k.id, f.kunci, f.label, f.jenis_data, false, f.pilihan::jsonb, f.petunjuk, f.urutan
FROM public.kategori_administrasi k
JOIN (VALUES
  ('kelengkapan_kk','perlu_pembaruan_kk','Perlu pembaruan Kartu Keluarga','checkbox','[]','Centang jika data KK memerlukan pembaruan.',30),
  ('dokumen_individu','perlu_perubahan_ktp','Perlu perubahan data KTP','checkbox','[]','Centang jika data KTP perlu diperbarui.',40),
  ('dokumen_individu','alasan_perubahan_ktp','Alasan perubahan KTP','select','["Perubahan alamat","Perubahan nama","Perubahan tanggal lahir","Perubahan status perkawinan","Perubahan pekerjaan","Lainnya"]','Pilih alasan perubahan data KTP.',50)
) AS f(kode,kunci,label,jenis_data,pilihan,petunjuk,urutan)
  ON true
WHERE k.kode = f.kode
ON CONFLICT (kategori_id, kunci) DO NOTHING;

-- Mencegah total cicilan/pembayaran melebihi nilai pajak terutang.
-- Kunci baris objek pajak agar transaksi paralel untuk NOP yang sama terserialisasi.
CREATE OR REPLACE FUNCTION private.validasi_pembayaran_pbb()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
DECLARE
  v_pajak_terutang numeric(14,2);
  v_total_pembayaran numeric(14,2);
BEGIN
  SELECT o.pajak_terutang
    INTO v_pajak_terutang
  FROM public.objek_pajak_pbb o
  WHERE o.id = NEW.objek_pajak_id
    AND o.desa_id = NEW.desa_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pembayaran harus tertaut ke objek pajak pada desa yang sama.';
  END IF;

  SELECT COALESCE(sum(p.jumlah_bayar), 0)::numeric(14,2)
    INTO v_total_pembayaran
  FROM public.pembayaran_pbb p
  WHERE p.objek_pajak_id = NEW.objek_pajak_id
    AND p.desa_id = NEW.desa_id
    AND p.id IS DISTINCT FROM NEW.id;

  IF v_total_pembayaran + NEW.jumlah_bayar > v_pajak_terutang THEN
    RAISE EXCEPTION 'Total pembayaran PBB tidak boleh melebihi pajak terutang. Sisa maksimal pembayaran: %.',
      GREATEST(v_pajak_terutang - v_total_pembayaran, 0);
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.validasi_pembayaran_pbb() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.validasi_pembayaran_pbb() TO authenticated;
