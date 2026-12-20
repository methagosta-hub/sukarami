-- Peta publik Desa Sukarami.
-- Popup keluarga mengikuti struktur informasi dashboard, tetapi NIK tidak dibaca,
-- tidak dikembalikan oleh RPC, dan tidak pernah dikirim ke browser publik.

create or replace function public.get_public_population_map()
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public
as $function$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', b.id,
        'kode_bangunan', b.kode_bangunan,
        'bentuk_geojson', b.bentuk_geojson,
        'status_verifikasi', b.status_verifikasi,
        'alamat', b.alamat,
        'rt', b.rt,
        'rw', b.rw,
        'dusun', b.dusun,
        'memiliki_kk', exists (
          select 1
          from public.bangunan_rumah_kartu_keluarga rel
          where rel.desa_id = b.desa_id
            and rel.bangunan_id = b.id
            and rel.berlaku_sampai is null
        ),
        'households', coalesce((
          select jsonb_agg(
            jsonb_build_object(
              'id', kk.id,
              'nomor_kk', kk.nomor_kk,
              'alamat', kk.alamat,
              'rt', kk.rt,
              'rw', kk.rw,
              'dusun', kk.dusun,
              'kepala_keluarga', (
                select jsonb_build_object(
                  'id', head.id,
                  'nama_lengkap', head.nama_lengkap,
                  'jenis_kelamin', head.jenis_kelamin,
                  'tempat_lahir', head.tempat_lahir,
                  'tanggal_lahir', head.tanggal_lahir,
                  'agama', head.agama,
                  'status_perkawinan', head.status_perkawinan,
                  'pekerjaan', head.pekerjaan,
                  'pendidikan_terakhir', head.pendidikan_terakhir,
                  'kewarganegaraan', head.kewarganegaraan,
                  'alamat', head.alamat,
                  'rt', head.rt,
                  'rw', head.rw,
                  'dusun', head.dusun,
                  'nomor_telepon', head.nomor_telepon,
                  'email', head.email,
                  'status_penduduk', head.status_penduduk
                )
                from public.penduduk head
                where head.id = kk.kepala_keluarga_id
                  and head.desa_id = kk.desa_id
              ),
              'anggota_keluarga', coalesce((
                select jsonb_agg(
                  jsonb_build_object(
                    'id', ak.id,
                    'hubungan_keluarga', ak.hubungan_keluarga,
                    'nomor_urut', ak.nomor_urut,
                    'status_anggota', ak.status_anggota,
                    'penduduk', (
                      select jsonb_build_object(
                        'id', p.id,
                        'nama_lengkap', p.nama_lengkap,
                        'jenis_kelamin', p.jenis_kelamin,
                        'tempat_lahir', p.tempat_lahir,
                        'tanggal_lahir', p.tanggal_lahir,
                        'agama', p.agama,
                        'status_perkawinan', p.status_perkawinan,
                        'pekerjaan', p.pekerjaan,
                        'pendidikan_terakhir', p.pendidikan_terakhir,
                        'kewarganegaraan', p.kewarganegaraan,
                        'alamat', p.alamat,
                        'rt', p.rt,
                        'rw', p.rw,
                        'dusun', p.dusun,
                        'nomor_telepon', p.nomor_telepon,
                        'email', p.email,
                        'status_penduduk', p.status_penduduk
                      )
                      from public.penduduk p
                      where p.id = ak.penduduk_id
                        and p.desa_id = ak.desa_id
                    )
                  )
                  order by coalesce(ak.nomor_urut, 999), p.nama_lengkap
                )
                from public.anggota_keluarga ak
                join public.penduduk p on p.id = ak.penduduk_id and p.desa_id = ak.desa_id
                where ak.desa_id = kk.desa_id
                  and ak.kartu_keluarga_id = kk.id
              ), '[]'::jsonb)
            )
            order by kk.nomor_kk
          )
          from public.bangunan_rumah_kartu_keluarga rel
          join public.kartu_keluarga kk
            on kk.id = rel.kartu_keluarga_id
           and kk.desa_id = rel.desa_id
          where rel.desa_id = b.desa_id
            and rel.bangunan_id = b.id
            and rel.berlaku_sampai is null
            and kk.status_kk = 'aktif'
        ), '[]'::jsonb)
      )
      order by b.kode_bangunan
    ),
    '[]'::jsonb
  )
  from public.bangunan_rumah b
  join public.desa d on d.id = b.desa_id
  where d.slug = 'bandar-jaya'
    and b.status_verifikasi = 'terverifikasi';
$function$;

revoke all on function public.get_public_population_map() from public;
grant execute on function public.get_public_population_map() to anon, authenticated;

comment on function public.get_public_population_map() is
  'Peta publik Sukarami: geometri bangunan terverifikasi dan identitas keluarga tanpa kolom NIK.';
