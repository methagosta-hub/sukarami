-- Statistik publik agregat yang dibatasi untuk Desa Sukarami.
CREATE OR REPLACE FUNCTION public.get_public_muara_teladan_statistics()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
  WITH desa_ref AS (
    SELECT id, luas_wilayah_ha
    FROM public.desa
    WHERE slug = 'muara-teladan'
      AND aktif = true
    LIMIT 1
  ),
  penduduk_aktif AS (
    SELECT p.id, p.desa_id, p.wilayah_id, p.jenis_kelamin,
           p.pekerjaan, p.pendidikan_terakhir, p.rw, p.status_perkawinan,
           p.tanggal_lahir, p.diperbarui_pada
    FROM public.penduduk p
    JOIN desa_ref d ON d.id = p.desa_id
    WHERE p.status_penduduk = 'aktif'
  ),
  penduduk_usia AS (
    SELECT p.*,
      CASE WHEN p.tanggal_lahir IS NULL THEN NULL
        ELSE extract(year FROM age(current_date, p.tanggal_lahir))::int
      END AS usia
    FROM penduduk_aktif p
  ),
  dusun_aktif AS (
    SELECT w.id, w.nama_wilayah
    FROM public.wilayah_administratif w
    JOIN desa_ref d ON d.id = w.desa_id
    WHERE w.jenis_wilayah = 'dusun' AND w.aktif = true
  ),
  rt_aktif AS (
    SELECT rt.id, rt.nama_wilayah AS nama_rt, dusun.nama_wilayah AS nama_dusun
    FROM public.wilayah_administratif rt
    JOIN desa_ref d ON d.id = rt.desa_id
    JOIN dusun_aktif dusun ON dusun.id = rt.wilayah_induk_id
    WHERE rt.jenis_wilayah = 'rt' AND rt.aktif = true
  ),
  distribusi_rt AS (
    SELECT rt.nama_dusun AS dusun, rt.nama_rt AS rt, count(p.id)::int AS jumlah_penduduk
    FROM rt_aktif rt
    LEFT JOIN penduduk_aktif p ON p.wilayah_id = rt.id
    GROUP BY rt.id, rt.nama_dusun, rt.nama_rt
    UNION ALL
    SELECT 'Wilayah belum terpetakan'::text, 'RT belum diisi'::text, count(*)::int
    FROM penduduk_aktif p
    WHERE NOT EXISTS (SELECT 1 FROM rt_aktif rt WHERE rt.id = p.wilayah_id)
    HAVING count(*) > 0
  ),
  distribusi_gender AS (
    SELECT coalesce(nullif(btrim(jenis_kelamin), ''), 'Belum diisi') AS label, count(*)::int AS jumlah
    FROM penduduk_aktif GROUP BY 1
  ),
  distribusi_pekerjaan AS (
    SELECT coalesce(nullif(btrim(pekerjaan), ''), 'Belum diisi') AS label, count(*)::int AS jumlah
    FROM penduduk_aktif GROUP BY 1
  ),
  distribusi_pendidikan AS (
    SELECT coalesce(nullif(btrim(pendidikan_terakhir), ''), 'Belum diisi') AS label, count(*)::int AS jumlah
    FROM penduduk_aktif GROUP BY 1
  ),
  distribusi_perkawinan AS (
    SELECT
      CASE lower(regexp_replace(btrim(status_perkawinan), '[[:space:]_-]+', '_', 'g'))
        WHEN 'belum_kawin' THEN 1
        WHEN 'kawin' THEN 2
        WHEN 'cerai_hidup' THEN 3
        WHEN 'cerai_mati' THEN 4
        ELSE 5
      END AS urutan,
      count(*)::int AS jumlah
    FROM penduduk_aktif
    GROUP BY 1
  ),
  distribusi_usia AS (
    SELECT
      CASE WHEN usia IS NULL THEN 'Belum diketahui'
        WHEN usia = 0 THEN '0 tahun'
        ELSE (((usia - 1) / 10) * 10 + 1)::text || '–' ||
             (((usia - 1) / 10) * 10 + 10)::text || ' tahun'
      END AS label,
      CASE WHEN usia IS NULL THEN 2147483647
        WHEN usia = 0 THEN 0
        ELSE ((usia - 1) / 10) * 10 + 1
      END AS urutan,
      count(*)::int AS jumlah
    FROM penduduk_usia
    GROUP BY 1, 2
  )
  SELECT jsonb_build_object(
    'jumlah_penduduk', (SELECT count(*)::int FROM penduduk_aktif),
    'luas_wilayah_ha', (SELECT luas_wilayah_ha FROM desa_ref),
    'jumlah_dusun', (SELECT count(*)::int FROM dusun_aktif),
    'jumlah_rt', (SELECT count(*)::int FROM rt_aktif),
    'jumlah_rw', (SELECT count(DISTINCT nullif(btrim(rw), ''))::int FROM penduduk_aktif),
    'jenis_kelamin', coalesce((
      SELECT jsonb_agg(jsonb_build_object('label', label, 'jumlah', jumlah) ORDER BY jumlah DESC, label)
      FROM distribusi_gender
    ), '[]'::jsonb),
    'pekerjaan', coalesce((
      SELECT jsonb_agg(jsonb_build_object('label', label, 'jumlah', jumlah) ORDER BY jumlah DESC, label)
      FROM distribusi_pekerjaan
    ), '[]'::jsonb),
    'pendidikan', coalesce((
      SELECT jsonb_agg(jsonb_build_object('label', label, 'jumlah', jumlah) ORDER BY jumlah DESC, label)
      FROM distribusi_pendidikan
    ), '[]'::jsonb),
    'penduduk_per_rt', coalesce((
      SELECT jsonb_agg(jsonb_build_object('dusun', dusun, 'rt', rt, 'jumlah_penduduk', jumlah_penduduk) ORDER BY dusun, rt)
      FROM distribusi_rt
    ), '[]'::jsonb),
    'kelompok_usia', coalesce((
      SELECT jsonb_agg(jsonb_build_object('label', label, 'jumlah', jumlah) ORDER BY urutan, label)
      FROM distribusi_usia
    ), '[]'::jsonb),
    'status_perkawinan', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'label', (ARRAY['Belum kawin', 'Kawin', 'Cerai hidup', 'Cerai mati', 'Belum diketahui'])[urutan],
        'jumlah', jumlah
      ) ORDER BY urutan)
      FROM distribusi_perkawinan
    ), '[]'::jsonb),
    'diperbarui_pada', (SELECT max(diperbarui_pada) FROM penduduk_aktif)
  );
$function$;

REVOKE ALL ON FUNCTION public.get_public_muara_teladan_statistics() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_muara_teladan_statistics() TO anon, authenticated;
