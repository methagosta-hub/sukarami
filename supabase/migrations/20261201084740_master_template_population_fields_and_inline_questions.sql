begin;

-- Identitas warga: sertakan seluruh kolom kontak/riwayat yang dapat dipilih
-- sebagai field kependudukan standar.
create or replace function public.portal_identitas_saya()
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_result jsonb;
  v_status text;
begin
  if v_user_id is null then
    raise exception 'Silakan masuk untuk melihat identitas akun.';
  end if;

  select p.status_verifikasi into v_status
  from public.pengaitan_akun_penduduk p
  where p.auth_user_id = v_user_id
  limit 1;

  select pg_catalog.jsonb_build_object(
    'tertaut', true,
    'status_pengaitan', p.status_verifikasi,
    'penduduk', pg_catalog.jsonb_build_object(
      'id', w.id,
      'nama_lengkap', w.nama_lengkap,
      'nik', w.nik,
      'nomor_kartu_keluarga', w.nomor_kartu_keluarga,
      'tempat_lahir', w.tempat_lahir,
      'tanggal_lahir', w.tanggal_lahir,
      'jenis_kelamin', w.jenis_kelamin,
      'agama', w.agama,
      'status_perkawinan', w.status_perkawinan,
      'pekerjaan', w.pekerjaan,
      'pendidikan_terakhir', w.pendidikan_terakhir,
      'kewarganegaraan', w.kewarganegaraan,
      'alamat', w.alamat,
      'rt', w.rt,
      'rw', w.rw,
      'dusun', w.dusun,
      'nomor_telepon', w.nomor_telepon,
      'email', w.email,
      'tanggal_pindah', w.tanggal_pindah,
      'tanggal_meninggal', w.tanggal_meninggal,
      'wilayah_id', w.wilayah_id,
      'alamat_wilayah', w.alamat_wilayah
    )
  )
  into v_result
  from public.pengaitan_akun_penduduk p
  join public.penduduk w on w.id = p.penduduk_id and w.desa_id = p.desa_id
  where p.auth_user_id = v_user_id
    and p.status_verifikasi = 'disetujui'
    and w.status_penduduk = 'aktif'
  limit 1;

  if v_result is not null then
    return v_result;
  end if;

  return pg_catalog.jsonb_build_object(
    'tertaut', false,
    'status_pengaitan', coalesce(v_status, 'belum_tertaut'),
    'penduduk', null
  );
end;
$function$;

-- Katalog publik membawa konfigurasi field kependudukan dari versi template aktif.
-- NULL menandakan layanan/template lama yang belum mempunyai konfigurasi baru.
create or replace function public.portal_katalog_layanan()
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  v_result jsonb;
begin
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', jl.id,
        'kode_layanan', jl.kode_layanan,
        'nama_layanan', jl.nama_layanan,
        'kelompok_layanan', jl.kelompok_layanan,
        'deskripsi', jl.deskripsi,
        'estimasi_hari_kerja', jl.estimasi_hari_kerja,
        'perlu_verifikasi_rt_rw', jl.perlu_verifikasi_rt_rw,
        'gunakan_template_surat', jl.gunakan_template_surat,
        'nama_templat_surat', t.nama_templat,
        'field_kependudukan', (
          select case
            when pg_catalog.jsonb_typeof(coalesce(
              tv.konfigurasi_tampilan #> '{editor,layout,standardResidentFields}',
              tv.konfigurasi_tampilan -> 'standardResidentFields'
            )) = 'array'
            then coalesce(
              tv.konfigurasi_tampilan #> '{editor,layout,standardResidentFields}',
              tv.konfigurasi_tampilan -> 'standardResidentFields'
            )
            else null
          end
          from public.versi_templat_surat tv
          where tv.desa_id = jl.desa_id
            and tv.templat_surat_id = jl.templat_surat_id
            and tv.diterbitkan = true
            and tv.berlaku_mulai <= current_date
          order by tv.nomor_versi desc, tv.dibuat_pada desc
          limit 1
        ),
        'persyaratan', coalesce((
          select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
            'id', r.id,
            'nama_persyaratan', r.nama_persyaratan,
            'uraian', r.uraian,
            'wajib', r.wajib,
            'format_diizinkan', r.format_diizinkan,
            'ukuran_maksimum_mb', r.ukuran_maksimum_mb
          ) order by r.urutan, r.nama_persyaratan)
          from public.persyaratan_layanan r
          where r.desa_id = jl.desa_id
            and r.jenis_layanan_id = jl.id
            and r.aktif = true
            and (r.versi_jenis_layanan_id is null or r.versi_jenis_layanan_id = v.id)
        ), '[]'::jsonb),
        'kolom_formulir', coalesce((
          select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
            'id', f.id,
            'nama_kolom', f.nama_kolom,
            'label_kolom', f.label_kolom,
            'tipe_input', f.tipe_input,
            'pilihan', f.pilihan,
            'nilai_bawaan', f.nilai_bawaan,
            'wajib_diisi', f.wajib_diisi,
            'petunjuk', f.petunjuk,
            'aturan_validasi', f.aturan_validasi,
            'sumber_template_surat', f.sumber_template_surat,
            'template_token', f.template_token
          ) order by f.urutan, f.label_kolom)
          from public.kolom_formulir_layanan f
          where f.desa_id = jl.desa_id
            and f.jenis_layanan_id = jl.id
            and f.aktif = true
            and (f.versi_jenis_layanan_id is null or f.versi_jenis_layanan_id = v.id)
        ), '[]'::jsonb)
      )
      order by jl.urutan, jl.nama_layanan
    ), '[]'::jsonb
  )
  into v_result
  from public.jenis_layanan jl
  left join lateral (
    select vjl.id
    from public.versi_jenis_layanan vjl
    where vjl.desa_id = jl.desa_id
      and vjl.jenis_layanan_id = jl.id
      and vjl.diterbitkan = true
      and vjl.berlaku_mulai <= current_date
      and (vjl.berlaku_sampai is null or vjl.berlaku_sampai >= current_date)
    order by vjl.nomor_versi desc
    limit 1
  ) v on true
  left join public.templat_surat t
    on t.id = jl.templat_surat_id
   and t.desa_id = jl.desa_id
  where jl.desa_id = (
      select d.id from public.desa d
      where d.slug = 'bandar-jaya' and d.aktif = true
      limit 1
    )
    and jl.aktif = true
    and jl.tampil_di_masyarakat = true
    and jl.dapat_diajukan_daring = true
    and (
      jl.gunakan_template_surat = false
      or exists (
        select 1 from public.versi_templat_surat tv
        where tv.desa_id = jl.desa_id
          and tv.templat_surat_id = jl.templat_surat_id
          and tv.diterbitkan = true
          and tv.berlaku_mulai <= current_date
      )
    );

  return v_result;
end;
$function$;

-- Data dari master penduduk ditambahkan ke snapshot permohonan, lalu field
-- kependudukan yang ditandai wajib divalidasi di server (bukan hanya di UI).
create or replace function private.apply_standard_resident_template_fields()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_context record;
  v_template_id uuid;
  v_fields jsonb;
  v_field jsonb;
  v_key text;
  v_label text;
  v_value jsonb;
  v_extra jsonb;
  v_enabled boolean;
  v_required boolean;
  v_category text;
begin
  if new.nama_kolom <> 'data_pemohon_portal' then
    return new;
  end if;

  select r.desa_id, r.pemohon_penduduk_id, jl.templat_surat_id
  into v_context
  from public.permohonan_layanan r
  join public.jenis_layanan jl
    on jl.id = r.jenis_layanan_id and jl.desa_id = r.desa_id
  where r.id = new.permohonan_id;

  if not found then
    return new;
  end if;

  v_category := new.nilai_jawaban ->> 'kategori_penduduk';

  if new.nilai_jawaban ->> 'sumber' = 'master_penduduk'
     and v_context.pemohon_penduduk_id is not null then
    select pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object(
      'nomor_telepon', p.nomor_telepon,
      'email', p.email,
      'tanggal_pindah', p.tanggal_pindah,
      'tanggal_meninggal', p.tanggal_meninggal
    ))
    into v_extra
    from public.penduduk p
    where p.id = v_context.pemohon_penduduk_id
      and p.desa_id = v_context.desa_id;

    new.nilai_jawaban := coalesce(new.nilai_jawaban, '{}'::jsonb)
      || coalesce(v_extra, '{}'::jsonb);
  end if;

  if v_context.templat_surat_id is null then
    return new;
  end if;

  select coalesce(
    tv.konfigurasi_tampilan #> '{editor,layout,standardResidentFields}',
    tv.konfigurasi_tampilan -> 'standardResidentFields'
  )
  into v_fields
  from public.versi_templat_surat tv
  where tv.desa_id = v_context.desa_id
    and tv.templat_surat_id = v_context.templat_surat_id
    and tv.diterbitkan = true
    and tv.berlaku_mulai <= current_date
  order by tv.nomor_versi desc, tv.dibuat_pada desc
  limit 1;

  if pg_catalog.jsonb_typeof(v_fields) <> 'array' then
    return new;
  end if;

  for v_field in
    select item.value
    from pg_catalog.jsonb_array_elements(v_fields) as item(value)
  loop
    v_enabled := coalesce((v_field ->> 'enabled')::boolean, false);
    v_required := coalesce((v_field ->> 'required')::boolean, false);
    if not v_enabled or not v_required then
      continue;
    end if;

    v_key := nullif(v_field ->> 'key', '');
    if v_key is null then
      continue;
    end if;

    -- NIK bayi/belum memiliki NIK tidak boleh divalidasi sebagai NIK pribadi.
    if v_category = 'BELUM_MEMILIKI_NIK_DESA' and v_key = 'nik' then
      continue;
    end if;

    v_label := coalesce(nullif(v_field ->> 'label', ''), v_key);
    v_value := new.nilai_jawaban -> v_key;

    if v_key = 'alamat_wilayah' then
      if pg_catalog.jsonb_typeof(v_value) <> 'object'
         or nullif(pg_catalog.btrim(v_value ->> 'province_code'), '') is null
         or nullif(pg_catalog.btrim(v_value ->> 'regency_code'), '') is null
         or nullif(pg_catalog.btrim(v_value ->> 'district_code'), '') is null
         or nullif(pg_catalog.btrim(v_value ->> 'village_code'), '') is null then
        raise exception 'Field kependudukan wajib dilengkapi: %.', v_label;
      end if;
    elsif v_value is null
       or v_value = 'null'::jsonb
       or (pg_catalog.jsonb_typeof(v_value) = 'string' and pg_catalog.btrim(v_value #>> '{}') = '')
       or (pg_catalog.jsonb_typeof(v_value) = 'array' and pg_catalog.jsonb_array_length(v_value) = 0) then
      raise exception 'Field kependudukan wajib dilengkapi: %.', v_label;
    end if;
  end loop;

  return new;
end;
$function$;

drop trigger if exists trg_apply_standard_resident_template_fields
  on public.jawaban_formulir_permohonan;

create trigger trg_apply_standard_resident_template_fields
before insert or update on public.jawaban_formulir_permohonan
for each row
execute function private.apply_standard_resident_template_fields();

-- Sinkronisasi field tambahan: aktif/nonaktif dan urutannya berasal dari
-- konfigurasi field custom, bukan lagi mode Non-NIK.
do $migration$
declare
  v_definition text;
  v_before text;
  v_after text;
begin
  v_definition := pg_catalog.pg_get_functiondef(
    'private.refresh_layanan_formulir_templat(uuid)'::regprocedure
  );

  v_before := v_definition;
  v_definition := replace(
    v_definition,
    '  v_validation jsonb;',
    E'  v_validation jsonb;\n  v_enabled boolean;\n  v_order integer;'
  );
  v_definition := replace(
    v_definition,
    '    v_required := true;',
    E'    v_required := true;\n    v_enabled := true;\n    v_order := null;'
  );
  v_definition := replace(
    v_definition,
    '      v_required := coalesce((v_field_config ->> ''required'')::boolean, true);',
    E'      v_required := coalesce((v_field_config ->> ''required'')::boolean, true);\n      v_enabled := coalesce((v_field_config ->> ''enabled'')::boolean, true);\n      v_order := nullif(v_field_config ->> ''order'', '''')::integer;'
  );
  v_definition := replace(
    v_definition,
    E'        (select coalesce(max(f.urutan),0) + 10\n         from public.kolom_formulir_layanan f\n         where f.desa_id = v_template.desa_id and f.jenis_layanan_id = v_service.id),\n        true, true, v_token',
    E'        coalesce(v_order, (select coalesce(max(f.urutan),0) + 10\n         from public.kolom_formulir_layanan f\n         where f.desa_id = v_template.desa_id and f.jenis_layanan_id = v_service.id)),\n        v_enabled, true, v_token'
  );
  v_definition := replace(
    v_definition,
    E'          petunjuk = v_help,\n          aktif = true',
    E'          petunjuk = v_help,\n          urutan = coalesce(v_order, urutan),\n          aktif = v_enabled'
  );

  if v_definition = v_before
     or position('v_enabled boolean' in v_definition) = 0
     or position('aktif = v_enabled' in v_definition) = 0 then
    raise exception 'Penyesuaian fungsi sinkronisasi field template tidak dapat diterapkan; definisi fungsi berubah.';
  end if;

  execute v_definition;
end;
$migration$;

-- Placeholder field baku kependudukan tidak boleh dibuat sebagai pertanyaan
-- custom kedua; nilai dasarnya diambil dari snapshot pemohon.
do $migration$
declare
  v_definition text;
  v_before text;
begin
  v_definition := pg_catalog.pg_get_functiondef(
    'private.refresh_layanan_formulir_templat(uuid)'::regprocedure
  );
  v_before := v_definition;
  v_definition := replace(
    v_definition,
    '''rt_rw'',''rt'',''rw'',''dusun''',
    '''rt_rw'',''rt'',''rw'',''dusun'',''nomor_telepon'',''email'',''tanggal_pindah'',''tanggal_meninggal'''
  );
  if v_definition = v_before then
    raise exception 'Daftar token kependudukan pada fungsi sinkronisasi tidak ditemukan.';
  end if;
  execute v_definition;
end;
$migration$;

-- Pastikan seluruh field snapshot (termasuk nomor telepon dan email) tersedia
-- untuk substitusi placeholder saat pembuatan draft otomatis.
do $migration$
declare
  v_definition text;
  v_before text;
begin
  v_definition := pg_catalog.pg_get_functiondef(
    'private.create_service_letter_draft(uuid,jsonb,jsonb)'::regprocedure
  );
  v_before := v_definition;
  v_definition := replace(
    v_definition,
    E'  );\n\n  v_html := v_version.isi_templat;',
    E'  );\n\n  v_values := v_values || coalesce(v_snapshot, ''{}''::jsonb);\n\n  v_html := v_version.isi_templat;'
  );
  if v_definition = v_before then
    raise exception 'Titik penyisipan snapshot pada fungsi pembuatan draft otomatis tidak ditemukan.';
  end if;
  execute v_definition;
end;
$migration$;

commit;
