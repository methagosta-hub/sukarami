-- Fondasi Administrasi Desa Terpadu
-- Kategori dan field bersifat dinamis; data ditautkan ke KK/anggota dan polygon rumah yang sudah ada.
-- Tidak mengubah tabel kependudukan maupun relasi bangunan_rumah_kartu_keluarga.

GRANT USAGE ON SCHEMA private TO authenticated;

CREATE TABLE public.kategori_administrasi (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  desa_id uuid NOT NULL REFERENCES public.desa(id) ON DELETE CASCADE,
  kode text NOT NULL,
  nama text NOT NULL,
  kelompok text NOT NULL DEFAULT 'Lainnya',
  deskripsi text,
  basis_entitas text NOT NULL DEFAULT 'kartu_keluarga'
    CHECK (basis_entitas IN ('kartu_keluarga','anggota_keluarga')),
  berkala boolean NOT NULL DEFAULT false,
  aktif boolean NOT NULL DEFAULT true,
  tampil_di_peta boolean NOT NULL DEFAULT false,
  konfigurasi_peta jsonb NOT NULL DEFAULT
    '{"enabled":false,"field_key":null,"rules":[],"fallback_color":"#94a3b8"}'::jsonb
    CHECK (jsonb_typeof(konfigurasi_peta) = 'object'),
  urutan integer NOT NULL DEFAULT 0,
  dibuat_oleh uuid REFERENCES public.pengguna(id) ON DELETE SET NULL,
  diperbarui_oleh uuid REFERENCES public.pengguna(id) ON DELETE SET NULL,
  dibuat_pada timestamptz NOT NULL DEFAULT now(),
  diperbarui_pada timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT kategori_administrasi_kode_unik UNIQUE (desa_id, kode),
  CONSTRAINT kategori_administrasi_nama_tidak_kosong CHECK (length(btrim(nama)) > 0),
  CONSTRAINT kategori_administrasi_kode_valid CHECK (kode ~ '^[a-z0-9][a-z0-9_-]{1,79}$')
);

CREATE TABLE public.field_kategori_administrasi (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  desa_id uuid NOT NULL REFERENCES public.desa(id) ON DELETE CASCADE,
  kategori_id uuid NOT NULL REFERENCES public.kategori_administrasi(id) ON DELETE CASCADE,
  kunci text NOT NULL,
  label text NOT NULL,
  jenis_data text NOT NULL CHECK (jenis_data IN (
    'checkbox','number','currency','text','textarea','select',
    'multiselect','date','period','file'
  )),
  wajib boolean NOT NULL DEFAULT false,
  pilihan jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(pilihan) = 'array'),
  nilai_default jsonb,
  petunjuk text,
  urutan integer NOT NULL DEFAULT 0,
  aktif boolean NOT NULL DEFAULT true,
  dibuat_pada timestamptz NOT NULL DEFAULT now(),
  diperbarui_pada timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT field_kategori_administrasi_kunci_unik UNIQUE (kategori_id, kunci),
  CONSTRAINT field_kategori_administrasi_kunci_valid CHECK (kunci ~ '^[a-z][a-z0-9_]{1,79}$'),
  CONSTRAINT field_kategori_administrasi_label_tidak_kosong CHECK (length(btrim(label)) > 0)
);

CREATE OR REPLACE FUNCTION private.validasi_field_kategori_administrasi()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.kategori_administrasi k
    WHERE k.id = NEW.kategori_id
      AND k.desa_id = NEW.desa_id
      AND k.aktif = true
  ) THEN
    RAISE EXCEPTION 'Kategori field tidak ditemukan atau bukan milik desa ini.';
  END IF;
  NEW.diperbarui_pada := now();
  RETURN NEW;
END;
$function$;

CREATE TRIGGER field_kategori_administrasi_validasi
BEFORE INSERT OR UPDATE ON public.field_kategori_administrasi
FOR EACH ROW EXECUTE FUNCTION private.validasi_field_kategori_administrasi();

CREATE TABLE public.data_administrasi (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  desa_id uuid NOT NULL REFERENCES public.desa(id) ON DELETE CASCADE,
  kategori_id uuid NOT NULL REFERENCES public.kategori_administrasi(id) ON DELETE RESTRICT,
  kartu_keluarga_id uuid REFERENCES public.kartu_keluarga(id) ON DELETE RESTRICT,
  penduduk_id uuid REFERENCES public.penduduk(id) ON DELETE RESTRICT,
  periode text NOT NULL DEFAULT '',
  kode_referensi text NOT NULL DEFAULT '',
  nilai jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(nilai) = 'object'),
  status_verifikasi text NOT NULL DEFAULT 'terverifikasi'
    CHECK (status_verifikasi IN ('draft','menunggu_verifikasi','terverifikasi','perlu_perbaikan','diarsipkan')),
  catatan text,
  dibuat_oleh uuid REFERENCES public.pengguna(id) ON DELETE SET NULL,
  diperbarui_oleh uuid REFERENCES public.pengguna(id) ON DELETE SET NULL,
  dibuat_pada timestamptz NOT NULL DEFAULT now(),
  diperbarui_pada timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT data_administrasi_satu_entitas CHECK (
    (kartu_keluarga_id IS NOT NULL AND penduduk_id IS NULL)
    OR (kartu_keluarga_id IS NULL AND penduduk_id IS NOT NULL)
  )
);

CREATE UNIQUE INDEX data_administrasi_unik_kk
  ON public.data_administrasi (desa_id, kategori_id, kartu_keluarga_id, periode, kode_referensi)
  WHERE kartu_keluarga_id IS NOT NULL AND status_verifikasi <> 'diarsipkan';
CREATE UNIQUE INDEX data_administrasi_unik_penduduk
  ON public.data_administrasi (desa_id, kategori_id, penduduk_id, periode, kode_referensi)
  WHERE penduduk_id IS NOT NULL AND status_verifikasi <> 'diarsipkan';
CREATE INDEX data_administrasi_kategori_periode_idx
  ON public.data_administrasi (desa_id, kategori_id, periode);
CREATE INDEX data_administrasi_kk_idx
  ON public.data_administrasi (desa_id, kartu_keluarga_id)
  WHERE kartu_keluarga_id IS NOT NULL;
CREATE INDEX field_kategori_administrasi_kategori_idx
  ON public.field_kategori_administrasi (desa_id, kategori_id, aktif, urutan);

-- Modul PBB terstruktur: satu KK boleh memiliki beberapa objek pajak,
-- dan satu objek pajak dapat menerima beberapa transaksi/cicilan pembayaran.
CREATE TABLE public.objek_pajak_pbb (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  desa_id uuid NOT NULL REFERENCES public.desa(id) ON DELETE CASCADE,
  kartu_keluarga_id uuid NOT NULL REFERENCES public.kartu_keluarga(id) ON DELETE RESTRICT,
  nomor_objek_pajak text NOT NULL,
  tahun_pajak smallint NOT NULL CHECK (tahun_pajak BETWEEN 1900 AND 2200),
  pajak_terutang numeric(14,2) NOT NULL CHECK (pajak_terutang >= 0),
  catatan text,
  dibuat_oleh uuid REFERENCES public.pengguna(id) ON DELETE SET NULL,
  diperbarui_oleh uuid REFERENCES public.pengguna(id) ON DELETE SET NULL,
  dibuat_pada timestamptz NOT NULL DEFAULT now(),
  diperbarui_pada timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT objek_pajak_pbb_nop_tahun_unik UNIQUE (desa_id, nomor_objek_pajak, tahun_pajak),
  CONSTRAINT objek_pajak_pbb_nop_tidak_kosong CHECK (length(btrim(nomor_objek_pajak)) > 0)
);
CREATE INDEX objek_pajak_pbb_kk_tahun_idx
  ON public.objek_pajak_pbb (desa_id, kartu_keluarga_id, tahun_pajak);

CREATE TABLE public.pembayaran_pbb (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  desa_id uuid NOT NULL REFERENCES public.desa(id) ON DELETE CASCADE,
  objek_pajak_id uuid NOT NULL REFERENCES public.objek_pajak_pbb(id) ON DELETE RESTRICT,
  tanggal_bayar date NOT NULL,
  jumlah_bayar numeric(14,2) NOT NULL CHECK (jumlah_bayar > 0),
  nomor_bukti text,
  bukti_path text,
  catatan text,
  dibuat_oleh uuid REFERENCES public.pengguna(id) ON DELETE SET NULL,
  dibuat_pada timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX pembayaran_pbb_objek_tanggal_idx
  ON public.pembayaran_pbb (desa_id, objek_pajak_id, tanggal_bayar);

-- Audit perubahan data administrasi. Actor auth UUID bukan ID profil perangkat.
CREATE TABLE public.riwayat_administrasi (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  desa_id uuid NOT NULL REFERENCES public.desa(id) ON DELETE CASCADE,
  tabel_sumber text NOT NULL,
  rekaman_id uuid NOT NULL,
  aksi text NOT NULL CHECK (aksi IN ('INSERT','UPDATE','DELETE')),
  actor_auth_user_id uuid,
  sebelum jsonb,
  sesudah jsonb,
  terjadi_pada timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX riwayat_administrasi_rekaman_idx
  ON public.riwayat_administrasi (desa_id, tabel_sumber, rekaman_id, terjadi_pada DESC);

-- Validasi relasi lintas tabel memastikan foreign key tidak dapat melintasi desa.
CREATE OR REPLACE FUNCTION private.validasi_objek_pajak_pbb()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.kartu_keluarga kk
    WHERE kk.id = NEW.kartu_keluarga_id
      AND kk.desa_id = NEW.desa_id
      AND kk.status_kk = 'aktif'
  ) THEN
    RAISE EXCEPTION 'Objek pajak harus tertaut ke KK aktif pada desa yang sama.';
  END IF;
  NEW.diperbarui_pada := now();
  RETURN NEW;
END;
$function$;

CREATE TRIGGER objek_pajak_pbb_validasi
BEFORE INSERT OR UPDATE ON public.objek_pajak_pbb
FOR EACH ROW EXECUTE FUNCTION private.validasi_objek_pajak_pbb();

CREATE OR REPLACE FUNCTION private.validasi_pembayaran_pbb()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.objek_pajak_pbb o
    WHERE o.id = NEW.objek_pajak_id
      AND o.desa_id = NEW.desa_id
  ) THEN
    RAISE EXCEPTION 'Pembayaran harus tertaut ke objek pajak pada desa yang sama.';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER pembayaran_pbb_validasi
BEFORE INSERT OR UPDATE ON public.pembayaran_pbb
FOR EACH ROW EXECUTE FUNCTION private.validasi_pembayaran_pbb();

REVOKE ALL ON FUNCTION private.validasi_field_kategori_administrasi() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.validasi_objek_pajak_pbb() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.validasi_pembayaran_pbb() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.validasi_field_kategori_administrasi() TO authenticated;
GRANT EXECUTE ON FUNCTION private.validasi_objek_pajak_pbb() TO authenticated;
GRANT EXECUTE ON FUNCTION private.validasi_pembayaran_pbb() TO authenticated;

-- Validasi tenant dan basis entitas dilakukan di database, bukan hanya UI.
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

  -- Semua nilai harus mempunyai definisi field aktif dan tipe JSON yang sesuai.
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
    IF NEW.kartu_keluarga_id IS NULL OR NEW.penduduk_id IS NOT NULL THEN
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
  ELSE
    IF NEW.penduduk_id IS NULL OR NEW.kartu_keluarga_id IS NOT NULL THEN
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
  END IF;

  NEW.diperbarui_pada := now();
  RETURN NEW;
END;
$function$;

CREATE TRIGGER data_administrasi_validasi
BEFORE INSERT OR UPDATE ON public.data_administrasi
FOR EACH ROW EXECUTE FUNCTION private.validasi_data_administrasi();

CREATE OR REPLACE FUNCTION private.audit_administrasi_row()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_row jsonb;
  v_desa_id uuid;
  v_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Perubahan administrasi harus berasal dari sesi perangkat yang terautentikasi.';
  END IF;

  IF TG_OP = 'DELETE' THEN
    v_row := to_jsonb(OLD);
  ELSE
    v_row := to_jsonb(NEW);
  END IF;

  v_desa_id := (v_row ->> 'desa_id')::uuid;
  v_id := (v_row ->> 'id')::uuid;

  INSERT INTO public.riwayat_administrasi (
    desa_id, tabel_sumber, rekaman_id, aksi, actor_auth_user_id, sebelum, sesudah
  )
  VALUES (
    v_desa_id, TG_TABLE_NAME, v_id, TG_OP, auth.uid(),
    CASE WHEN TG_OP IN ('UPDATE','DELETE') THEN to_jsonb(OLD) ELSE NULL END,
    CASE WHEN TG_OP IN ('INSERT','UPDATE') THEN to_jsonb(NEW) ELSE NULL END
  );

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER data_administrasi_audit
AFTER INSERT OR UPDATE OR DELETE ON public.data_administrasi
FOR EACH ROW EXECUTE FUNCTION private.audit_administrasi_row();
CREATE TRIGGER objek_pajak_pbb_audit
AFTER INSERT OR UPDATE OR DELETE ON public.objek_pajak_pbb
FOR EACH ROW EXECUTE FUNCTION private.audit_administrasi_row();
CREATE TRIGGER pembayaran_pbb_audit
AFTER INSERT OR UPDATE OR DELETE ON public.pembayaran_pbb
FOR EACH ROW EXECUTE FUNCTION private.audit_administrasi_row();

REVOKE ALL ON FUNCTION private.validasi_data_administrasi() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.audit_administrasi_row() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.validasi_data_administrasi() TO authenticated;
GRANT EXECUTE ON FUNCTION private.audit_administrasi_row() TO authenticated;

-- Semua tabel adalah data internal desa. RLS berlaku untuk setiap akses API.
ALTER TABLE public.kategori_administrasi ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.field_kategori_administrasi ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.data_administrasi ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.objek_pajak_pbb ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pembayaran_pbb ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.riwayat_administrasi ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.kategori_administrasi TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.field_kategori_administrasi TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.data_administrasi TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.objek_pajak_pbb TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pembayaran_pbb TO authenticated;
GRANT SELECT ON public.riwayat_administrasi TO authenticated;

CREATE POLICY kategori_administrasi_select_perangkat
ON public.kategori_administrasi FOR SELECT TO authenticated
USING (private.has_active_village_role(desa_id, ARRAY[
  'administrator_platform','kepala_desa','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan'
]::text[]));
CREATE POLICY kategori_administrasi_manage_admin
ON public.kategori_administrasi FOR ALL TO authenticated
USING (private.has_active_village_role(desa_id, ARRAY['administrator_platform']::text[]))
WITH CHECK (private.has_active_village_role(desa_id, ARRAY['administrator_platform']::text[]));

CREATE POLICY field_administrasi_select_perangkat
ON public.field_kategori_administrasi FOR SELECT TO authenticated
USING (private.has_active_village_role(desa_id, ARRAY[
  'administrator_platform','kepala_desa','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan'
]::text[]));
CREATE POLICY field_administrasi_manage_admin
ON public.field_kategori_administrasi FOR ALL TO authenticated
USING (private.has_active_village_role(desa_id, ARRAY['administrator_platform']::text[]))
WITH CHECK (private.has_active_village_role(desa_id, ARRAY['administrator_platform']::text[]));

CREATE POLICY data_administrasi_select_perangkat
ON public.data_administrasi FOR SELECT TO authenticated
USING (private.has_active_village_role(desa_id, ARRAY[
  'administrator_platform','kepala_desa','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan'
]::text[]));
CREATE POLICY data_administrasi_insert_operator
ON public.data_administrasi FOR INSERT TO authenticated
WITH CHECK (private.has_active_village_role(desa_id, ARRAY[
  'administrator_platform','kepala_desa','sekretaris_desa','kasi_pemerintahan','operator_desa'
]::text[]));
CREATE POLICY data_administrasi_update_operator
ON public.data_administrasi FOR UPDATE TO authenticated
USING (private.has_active_village_role(desa_id, ARRAY[
  'administrator_platform','kepala_desa','sekretaris_desa','kasi_pemerintahan','operator_desa'
]::text[]))
WITH CHECK (private.has_active_village_role(desa_id, ARRAY[
  'administrator_platform','kepala_desa','sekretaris_desa','kasi_pemerintahan','operator_desa'
]::text[]));
CREATE POLICY data_administrasi_delete_admin
ON public.data_administrasi FOR DELETE TO authenticated
USING (private.has_active_village_role(desa_id, ARRAY['administrator_platform']::text[]));

CREATE POLICY objek_pajak_pbb_select_perangkat
ON public.objek_pajak_pbb FOR SELECT TO authenticated
USING (private.has_active_village_role(desa_id, ARRAY[
  'administrator_platform','kepala_desa','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan'
]::text[]));
CREATE POLICY objek_pajak_pbb_insert_operator
ON public.objek_pajak_pbb FOR INSERT TO authenticated
WITH CHECK (private.has_active_village_role(desa_id, ARRAY[
  'administrator_platform','kepala_desa','sekretaris_desa','kasi_pemerintahan','operator_desa'
]::text[]));
CREATE POLICY objek_pajak_pbb_update_operator
ON public.objek_pajak_pbb FOR UPDATE TO authenticated
USING (private.has_active_village_role(desa_id, ARRAY[
  'administrator_platform','kepala_desa','sekretaris_desa','kasi_pemerintahan','operator_desa'
]::text[]))
WITH CHECK (private.has_active_village_role(desa_id, ARRAY[
  'administrator_platform','kepala_desa','sekretaris_desa','kasi_pemerintahan','operator_desa'
]::text[]));
CREATE POLICY objek_pajak_pbb_delete_admin
ON public.objek_pajak_pbb FOR DELETE TO authenticated
USING (private.has_active_village_role(desa_id, ARRAY['administrator_platform']::text[]));

CREATE POLICY pembayaran_pbb_select_perangkat
ON public.pembayaran_pbb FOR SELECT TO authenticated
USING (private.has_active_village_role(desa_id, ARRAY[
  'administrator_platform','kepala_desa','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan'
]::text[]));
CREATE POLICY pembayaran_pbb_insert_operator
ON public.pembayaran_pbb FOR INSERT TO authenticated
WITH CHECK (private.has_active_village_role(desa_id, ARRAY[
  'administrator_platform','kepala_desa','sekretaris_desa','kasi_pemerintahan','operator_desa'
]::text[]));
CREATE POLICY pembayaran_pbb_update_operator
ON public.pembayaran_pbb FOR UPDATE TO authenticated
USING (private.has_active_village_role(desa_id, ARRAY[
  'administrator_platform','kepala_desa','sekretaris_desa','kasi_pemerintahan','operator_desa'
]::text[]))
WITH CHECK (private.has_active_village_role(desa_id, ARRAY[
  'administrator_platform','kepala_desa','sekretaris_desa','kasi_pemerintahan','operator_desa'
]::text[]));
CREATE POLICY pembayaran_pbb_delete_admin
ON public.pembayaran_pbb FOR DELETE TO authenticated
USING (private.has_active_village_role(desa_id, ARRAY['administrator_platform']::text[]));

CREATE POLICY riwayat_administrasi_select_pimpinan
ON public.riwayat_administrasi FOR SELECT TO authenticated
USING (private.has_active_village_role(desa_id, ARRAY[
  'administrator_platform','kepala_desa','sekretaris_desa','kasi_pemerintahan'
]::text[]));

-- Rekap PBB per SPPT/NOP, lengkap untuk cicilan dan visualisasi berdasarkan KK.
CREATE OR REPLACE VIEW public.rekap_pbb
WITH (security_invoker = true)
AS
SELECT
  o.id AS objek_pajak_id,
  o.desa_id,
  o.kartu_keluarga_id,
  o.nomor_objek_pajak,
  o.tahun_pajak,
  o.pajak_terutang,
  COALESCE(sum(p.jumlah_bayar), 0)::numeric(14,2) AS total_dibayar,
  GREATEST(o.pajak_terutang - COALESCE(sum(p.jumlah_bayar), 0), 0)::numeric(14,2) AS sisa_tunggakan,
  CASE
    WHEN COALESCE(sum(p.jumlah_bayar), 0) >= o.pajak_terutang THEN 'lunas'
    WHEN COALESCE(sum(p.jumlah_bayar), 0) > 0 THEN 'sebagian'
    ELSE 'belum_bayar'
  END AS status_pembayaran,
  count(p.id)::integer AS jumlah_transaksi
FROM public.objek_pajak_pbb o
LEFT JOIN public.pembayaran_pbb p
  ON p.objek_pajak_id = o.id AND p.desa_id = o.desa_id
GROUP BY o.id;

GRANT SELECT ON public.rekap_pbb TO authenticated;

-- Kategori awal. Administrator System tetap dapat menambah, menonaktifkan,
-- dan mengubah kategori/field tanpa migrasi database berikutnya.
INSERT INTO public.kategori_administrasi
  (desa_id, kode, nama, kelompok, deskripsi, basis_entitas, berkala, tampil_di_peta, konfigurasi_peta, urutan)
SELECT
  d.id, seed.kode, seed.nama, seed.kelompok, seed.deskripsi,
  seed.basis_entitas, seed.berkala, seed.tampil_di_peta, seed.konfigurasi_peta::jsonb, seed.urutan
FROM public.desa d
CROSS JOIN (VALUES
  ('pbb','Pajak Bumi dan Bangunan','Perpajakan','Data objek pajak, pembayaran, dan tunggakan PBB per KK.','kartu_keluarga',true,true,
   '{"enabled":true,"field_key":"status_pembayaran","rules":[{"operator":"equals","value":"lunas","label":"Lunas","color":"#16a34a"},{"operator":"equals","value":"sebagian","label":"Sebagian","color":"#f59e0b"},{"operator":"equals","value":"belum_bayar","label":"Belum bayar","color":"#dc2626"}],"fallback_color":"#94a3b8"}',10),
  ('kelengkapan_kk','Kelengkapan Administrasi KK','Kependudukan','Pendataan kelengkapan dokumen administrasi keluarga.','kartu_keluarga',false,true,
   '{"enabled":true,"field_key":"status","rules":[{"operator":"equals","value":true,"label":"Lengkap","color":"#16a34a"},{"operator":"equals","value":false,"label":"Belum lengkap","color":"#dc2626"}],"fallback_color":"#94a3b8"}',20),
  ('bantuan_sosial','Bantuan Sosial','Bantuan Sosial','Pendataan keluarga penerima dan jenis bantuan sosial.','kartu_keluarga',true,true,
   '{"enabled":true,"field_key":"penerima","rules":[{"operator":"equals","value":true,"label":"Penerima bantuan","color":"#7c3aed"},{"operator":"equals","value":false,"label":"Bukan penerima","color":"#94a3b8"}],"fallback_color":"#64748b"}',30),
  ('dokumen_individu','Dokumen Anggota Keluarga','Kependudukan','Pendataan dokumen identitas dan peristiwa untuk tiap anggota keluarga.','anggota_keluarga',false,false,
   '{"enabled":false,"field_key":null,"rules":[],"fallback_color":"#94a3b8"}',40)
) AS seed(kode,nama,kelompok,deskripsi,basis_entitas,berkala,tampil_di_peta,konfigurasi_peta,urutan)
WHERE d.slug = 'bandar-jaya'
ON CONFLICT (desa_id, kode) DO NOTHING;

INSERT INTO public.field_kategori_administrasi
  (desa_id, kategori_id, kunci, label, jenis_data, wajib, pilihan, petunjuk, urutan)
SELECT k.desa_id, k.id, f.kunci, f.label, f.jenis_data, f.wajib, f.pilihan::jsonb, f.petunjuk, f.urutan
FROM public.kategori_administrasi k
JOIN (VALUES
  ('kelengkapan_kk','status','Dokumen KK tersedia','checkbox',false,'[]','Centang jika dokumen KK sudah tersedia.',10),
  ('kelengkapan_kk','catatan','Catatan kelengkapan','textarea',false,'[]','Contoh: perlu pembaruan data alamat.',20),
  ('bantuan_sosial','penerima','Penerima bantuan','checkbox',false,'[]','Centang jika keluarga tercatat sebagai penerima bantuan.',10),
  ('bantuan_sosial','jenis_bantuan','Jenis bantuan','multiselect',false,'["PKH","BPNT","BLT Desa","Bantuan lainnya"]','Pilih satu atau lebih jenis bantuan.',20),
  ('bantuan_sosial','nominal','Nominal bantuan','currency',false,'[]','Nominal bantuan sesuai periode pencatatan.',30),
  ('bantuan_sosial','periode_bantuan','Periode bantuan','period',false,'[]','Contoh: 2026 atau 2026-Triwulan 1.',40),
  ('dokumen_individu','ktp_elektronik','Memiliki KTP Elektronik','checkbox',false,'[]','Status kepemilikan KTP elektronik.',10),
  ('dokumen_individu','akta_kelahiran','Memiliki Akta Kelahiran','checkbox',false,'[]','Status kepemilikan akta kelahiran.',20),
  ('dokumen_individu','akta_kematian','Akta Kematian (bila relevan)','checkbox',false,'[]','Isi sesuai kebutuhan administrasi peristiwa.',30)
) AS f(kode,kunci,label,jenis_data,wajib,pilihan,petunjuk,urutan)
  ON true
WHERE k.kode = f.kode
ON CONFLICT (kategori_id, kunci) DO NOTHING;

COMMENT ON TABLE public.kategori_administrasi IS
  'Master kategori administrasi desa yang dapat dikonfigurasi Administrator System.';
COMMENT ON TABLE public.field_kategori_administrasi IS
  'Definisi field dinamis untuk setiap kategori administrasi desa.';
COMMENT ON TABLE public.data_administrasi IS
  'Data kategori dinamis yang ditautkan ke satu KK atau satu penduduk.';
COMMENT ON TABLE public.objek_pajak_pbb IS
  'Objek pajak PBB per KK dan tahun pajak; mendukung lebih dari satu NOP per KK.';
COMMENT ON TABLE public.pembayaran_pbb IS
  'Transaksi/cicilan pembayaran untuk objek pajak PBB.';
COMMENT ON TABLE public.riwayat_administrasi IS
  'Audit perubahan data administrasi internal desa; tidak tersedia untuk publik.';
