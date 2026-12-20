-- Portal Pelayanan Masyarakat: katalog publik, permohonan milik warga,
-- lampiran privat, dan akses baca yang dibatasi pada pemohon terverifikasi.
-- Migration ini disiapkan lokal; belum diterapkan ke database.

create or replace function public.portal_katalog_layanan()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', jl.id,
        'kode_layanan', jl.kode_layanan,
        'nama_layanan', jl.nama_layanan,
        'kelompok_layanan', jl.kelompok_layanan,
        'deskripsi', jl.deskripsi,
        'estimasi_hari_kerja', jl.estimasi_hari_kerja,
        'perlu_verifikasi_rt_rw', jl.perlu_verifikasi_rt_rw,
        'persyaratan', coalesce((
          select jsonb_agg(jsonb_build_object(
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
          select jsonb_agg(jsonb_build_object(
            'id', f.id,
            'nama_kolom', f.nama_kolom,
            'label_kolom', f.label_kolom,
            'tipe_input', f.tipe_input,
            'pilihan', f.pilihan,
            'nilai_bawaan', f.nilai_bawaan,
            'wajib_diisi', f.wajib_diisi,
            'petunjuk', f.petunjuk,
            'aturan_validasi', f.aturan_validasi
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
  where jl.desa_id = (
      select d.id from public.desa d
      where d.slug = 'bandar-jaya' and d.aktif = true
      limit 1
    )
    and jl.aktif = true
    and jl.tampil_di_masyarakat = true
    and jl.dapat_diajukan_daring = true;

  return v_result;
end;
$$;

create or replace function public.portal_identitas_saya()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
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

  select jsonb_build_object(
    'tertaut', true,
    'status_pengaitan', p.status_verifikasi,
    'penduduk', jsonb_build_object(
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
      'wilayah_id', w.wilayah_id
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

  return jsonb_build_object(
    'tertaut', false,
    'status_pengaitan', coalesce(v_status, 'belum_tertaut'),
    'penduduk', null
  );
end;
$$;

create or replace function public.portal_kirim_permohonan(
  p_jenis_layanan_id uuid,
  p_kategori_penduduk text,
  p_data_pemohon jsonb,
  p_jawaban jsonb,
  p_catatan_pemohon text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_desa_id uuid;
  v_service public.jenis_layanan%rowtype;
  v_version_id uuid;
  v_resident public.penduduk%rowtype;
  v_resident_id uuid;
  v_wilayah_id uuid;
  v_snapshot jsonb;
  v_request_id uuid;
  v_code text;
  v_field record;
  v_value jsonb;
  v_note text := nullif(left(trim(coalesce(p_catatan_pemohon, '')), 1000), '');
  v_now timestamptz := clock_timestamp();
begin
  if v_user_id is null then
    raise exception 'Silakan masuk sebelum mengirim permohonan.';
  end if;

  if p_data_pemohon is null or jsonb_typeof(p_data_pemohon) <> 'object' then
    raise exception 'Data pemohon belum lengkap.';
  end if;
  if p_jawaban is null or jsonb_typeof(p_jawaban) <> 'object' then
    raise exception 'Format jawaban formulir tidak valid.';
  end if;

  select d.id into v_desa_id
  from public.desa d
  where d.slug = 'bandar-jaya' and d.aktif = true
  limit 1;

  if v_desa_id is null then
    raise exception 'Data Desa Sukarami belum tersedia.';
  end if;

  select * into v_service
  from public.jenis_layanan jl
  where jl.id = p_jenis_layanan_id
    and jl.desa_id = v_desa_id
    and jl.aktif = true
    and jl.tampil_di_masyarakat = true
    and jl.dapat_diajukan_daring = true
  limit 1;

  if not found then
    raise exception 'Layanan tidak tersedia untuk pengajuan daring.';
  end if;

  select vjl.id into v_version_id
  from public.versi_jenis_layanan vjl
  where vjl.desa_id = v_desa_id
    and vjl.jenis_layanan_id = p_jenis_layanan_id
    and vjl.diterbitkan = true
    and vjl.berlaku_mulai <= current_date
    and (vjl.berlaku_sampai is null or vjl.berlaku_sampai >= current_date)
  order by vjl.nomor_versi desc
  limit 1;

  if p_kategori_penduduk = 'NIK_DESA' then
    select w.* into v_resident
    from public.pengaitan_akun_penduduk a
    join public.penduduk w on w.id = a.penduduk_id and w.desa_id = a.desa_id
    where a.auth_user_id = v_user_id
      and a.desa_id = v_desa_id
      and a.status_verifikasi = 'disetujui'
      and w.status_penduduk = 'aktif'
    limit 1;

    if not found then
      raise exception 'Akun belum terhubung dan diverifikasi dengan data penduduk desa. Hubungi petugas pelayanan untuk proses pengaitan.';
    end if;

    v_resident_id := v_resident.id;
    v_wilayah_id := v_resident.wilayah_id;
    v_snapshot := jsonb_build_object(
      'versi', 1,
      'sumber', 'master_penduduk',
      'kategori_penduduk', p_kategori_penduduk,
      'nama_lengkap', v_resident.nama_lengkap,
      'nik', v_resident.nik,
      'nomor_kartu_keluarga', v_resident.nomor_kartu_keluarga,
      'tempat_lahir', v_resident.tempat_lahir,
      'tanggal_lahir', v_resident.tanggal_lahir,
      'jenis_kelamin', v_resident.jenis_kelamin,
      'agama', v_resident.agama,
      'status_perkawinan', v_resident.status_perkawinan,
      'pekerjaan', v_resident.pekerjaan,
      'pendidikan_terakhir', v_resident.pendidikan_terakhir,
      'kewarganegaraan', v_resident.kewarganegaraan,
      'alamat', v_resident.alamat,
      'rt', v_resident.rt,
      'rw', v_resident.rw,
      'dusun', v_resident.dusun
    );
  elsif p_kategori_penduduk = 'NIK_LUAR_DESA' then
    if length(regexp_replace(coalesce(p_data_pemohon->>'nik', ''), '[^0-9]', '', 'g')) <> 16
       or nullif(trim(coalesce(p_data_pemohon->>'nama_lengkap', '')), '') is null
       or nullif(trim(coalesce(p_data_pemohon->>'tanggal_lahir', '')), '') is null then
      raise exception 'Nama, NIK 16 digit, dan tanggal lahir wajib dilengkapi untuk warga luar desa.';
    end if;
    v_snapshot := p_data_pemohon || jsonb_build_object(
      'versi', 1,
      'sumber', 'input_pemohon',
      'kategori_penduduk', p_kategori_penduduk
    );
  elsif p_kategori_penduduk = 'BELUM_MEMILIKI_NIK_DESA' then
    if nullif(trim(coalesce(p_data_pemohon->>'nama_wali', '')), '') is null
       or nullif(trim(coalesce(p_data_pemohon->>'nik_wali', '')), '') is null
       or nullif(trim(coalesce(p_data_pemohon->>'tanggal_lahir', '')), '') is null then
      raise exception 'Nama wali, NIK wali, dan tanggal lahir anak wajib dilengkapi untuk pengajuan bayi/belum memiliki NIK.';
    end if;
    v_snapshot := p_data_pemohon || jsonb_build_object(
      'versi', 1,
      'sumber', 'input_pemohon',
      'kategori_penduduk', p_kategori_penduduk
    );
  else
    raise exception 'Kategori penduduk tidak dikenali.';
  end if;

  -- Validasi field dinamis terhadap master layanan yang aktif.
  for v_field in
    select f.id, f.nama_kolom, f.label_kolom, f.wajib_diisi
    from public.kolom_formulir_layanan f
    where f.desa_id = v_desa_id
      and f.jenis_layanan_id = p_jenis_layanan_id
      and f.aktif = true
      and (f.versi_jenis_layanan_id is null or f.versi_jenis_layanan_id = v_version_id)
    order by f.urutan, f.label_kolom
  loop
    v_value := p_jawaban -> v_field.nama_kolom;
    if v_field.wajib_diisi and (
      v_value is null or v_value = 'null'::jsonb or v_value = '""'::jsonb
    ) then
      raise exception 'Kolom wajib belum diisi: %.', v_field.label_kolom;
    end if;

    -- Validasi saja. Jawaban disimpan setelah baris permohonan memperoleh ID.
  end loop;

  v_code := 'BJ-' || to_char(v_now at time zone 'Asia/Jakarta', 'YYYYMMDD')
    || '-' || upper(substr(encode(gen_random_bytes(5), 'hex'), 1, 8));

  perform set_config('app.permohonan_portal_workflow', 'on', true);

  insert into public.permohonan_layanan (
    desa_id, kode_permohonan, jenis_layanan_id, versi_jenis_layanan_id,
    pemohon_penduduk_id, wilayah_id, diajukan_oleh, tanggal_pengajuan,
    status_permohonan, prioritas, catatan_pemohon
  ) values (
    v_desa_id, v_code, p_jenis_layanan_id, v_version_id,
    v_resident_id, v_wilayah_id, v_user_id, v_now,
    'diajukan', 'normal', v_note
  ) returning id into v_request_id;

  insert into public.jawaban_formulir_permohonan (
    desa_id, permohonan_id, kolom_formulir_id, nama_kolom, nilai_jawaban, dibuat_pada, diperbarui_pada
  ) values (
    v_desa_id, v_request_id, null, 'data_pemohon_portal', v_snapshot, v_now, v_now
  );

  -- Simpan semua jawaban master setelah ID permohonan tersedia.
  for v_field in
    select f.id, f.nama_kolom
    from public.kolom_formulir_layanan f
    where f.desa_id = v_desa_id
      and f.jenis_layanan_id = p_jenis_layanan_id
      and f.aktif = true
      and (f.versi_jenis_layanan_id is null or f.versi_jenis_layanan_id = v_version_id)
    order by f.urutan, f.label_kolom
  loop
    v_value := p_jawaban -> v_field.nama_kolom;
    if v_value is not null and v_value <> 'null'::jsonb then
      insert into public.jawaban_formulir_permohonan (
        desa_id, permohonan_id, kolom_formulir_id, nama_kolom, nilai_jawaban, dibuat_pada, diperbarui_pada
      ) values (
        v_desa_id, v_request_id, v_field.id, v_field.nama_kolom, v_value, v_now, v_now
      );
    end if;
  end loop;

  insert into public.riwayat_status_permohonan (
    desa_id, permohonan_id, status_sebelumnya, status_baru,
    catatan, diubah_oleh, diubah_pada
  ) values (
    v_desa_id, v_request_id, null, 'diajukan',
    'Permohonan dikirim melalui Portal Pelayanan Masyarakat.', v_user_id, v_now
  );

  perform set_config('app.permohonan_portal_workflow', 'off', true);

  return jsonb_build_object(
    'id', v_request_id,
    'kode_permohonan', v_code,
    'tanggal_pengajuan', v_now,
    'status_permohonan', 'diajukan'
  );
end;
$$;

create or replace function public.portal_daftar_permohonan_saya()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_resident_id uuid;
  v_result jsonb;
begin
  if v_user_id is null then
    raise exception 'Silakan masuk untuk melihat permohonan Anda.';
  end if;

  select a.penduduk_id into v_resident_id
  from public.pengaitan_akun_penduduk a
  where a.auth_user_id = v_user_id
    and a.status_verifikasi = 'disetujui'
  limit 1;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', req.id,
      'kode_permohonan', req.kode_permohonan,
      'jenis_layanan_id', req.jenis_layanan_id,
      'nama_layanan', jl.nama_layanan,
      'tanggal_pengajuan', req.tanggal_pengajuan,
      'status_permohonan', req.status_permohonan,
      'tanggal_selesai', req.tanggal_selesai,
      'catatan_pemohon', req.catatan_pemohon,
      'data_pemohon', coalesce((
        select a.nilai_jawaban
        from public.jawaban_formulir_permohonan a
        where a.permohonan_id = req.id and a.nama_kolom = 'data_pemohon_portal'
        limit 1
      ), '{}'::jsonb),
      'jawaban_formulir', coalesce((
        select jsonb_object_agg(a.nama_kolom, a.nilai_jawaban)
        from public.jawaban_formulir_permohonan a
        where a.permohonan_id = req.id
          and a.nama_kolom not in ('data_pemohon_portal','pemeriksaan_persyaratan','tanggapan_pemohon')
      ), '{}'::jsonb),
      'riwayat', coalesce((
        select jsonb_agg(jsonb_build_object(
          'status_sebelumnya', h.status_sebelumnya,
          'status_baru', h.status_baru,
          'diubah_pada', h.diubah_pada
        ) order by h.diubah_pada)
        from public.riwayat_status_permohonan h
        where h.permohonan_id = req.id
      ), '[]'::jsonb),
      'tanggapan_terakhir', (
        select a.catatan
        from public.tindakan_persetujuan a
        where a.permohonan_id = req.id
          and a.tindakan = 'dikembalikan'
          and nullif(trim(coalesce(a.catatan, '')), '') is not null
        order by a.dilakukan_pada desc
        limit 1
      ),
      'lampiran', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', l.id,
          'nama_file', l.nama_file,
          'status_verifikasi', l.status_verifikasi,
          'persyaratan_id', l.persyaratan_id
        ) order by l.dibuat_pada)
        from public.lampiran_permohonan l
        where l.permohonan_id = req.id
      ), '[]'::jsonb),
      'surat', coalesce((
        select jsonb_agg(jsonb_build_object(
          'nomor_surat', s.nomor_surat,
          'tanggal_surat', s.tanggal_surat,
          'perihal', s.perihal,
          'status_tanda_tangan', s.status_tanda_tangan
        ) order by s.dibuat_pada desc)
        from public.surat_terbit s
        where s.permohonan_id = req.id
      ), '[]'::jsonb)
    )
    order by req.tanggal_pengajuan desc
  ), '[]'::jsonb)
  into v_result
  from public.permohonan_layanan req
  join public.jenis_layanan jl on jl.id = req.jenis_layanan_id and jl.desa_id = req.desa_id
  where req.diajukan_oleh = v_user_id
     or (v_resident_id is not null and req.pemohon_penduduk_id = v_resident_id);

  return v_result;
end;
$$;

create or replace function public.portal_kirim_perbaikan(
  p_permohonan_id uuid,
  p_pesan text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_request public.permohonan_layanan%rowtype;
  v_now timestamptz := clock_timestamp();
  v_payload jsonb;
begin
  if v_user_id is null then
    raise exception 'Silakan masuk untuk mengirim tanggapan.';
  end if;

  if nullif(trim(coalesce(p_pesan, '')), '') is null then
    raise exception 'Tanggapan perbaikan belum diisi.';
  end if;

  select * into v_request
  from public.permohonan_layanan req
  where req.id = p_permohonan_id
    and (req.diajukan_oleh = v_user_id or exists (
      select 1 from public.pengaitan_akun_penduduk a
      where a.auth_user_id = v_user_id
        and a.status_verifikasi = 'disetujui'
        and a.penduduk_id = req.pemohon_penduduk_id
    ))
  for update;

  if not found then
    raise exception 'Permohonan tidak ditemukan pada akun Anda.';
  end if;
  if v_request.status_permohonan <> 'perlu_perbaikan' then
    raise exception 'Tanggapan hanya dapat dikirim ketika permohonan berstatus perlu perbaikan.';
  end if;

  v_payload := jsonb_build_object('pesan', left(trim(p_pesan), 2000), 'dikirim_pada', v_now);
  insert into public.jawaban_formulir_permohonan (
    desa_id, permohonan_id, kolom_formulir_id, nama_kolom, nilai_jawaban, dibuat_pada, diperbarui_pada
  ) values (
    v_request.desa_id, v_request.id, null, 'tanggapan_pemohon', jsonb_build_array(v_payload), v_now, v_now
  )
  on conflict (permohonan_id, nama_kolom)
  do update set
    nilai_jawaban = coalesce(public.jawaban_formulir_permohonan.nilai_jawaban, '[]'::jsonb) || excluded.nilai_jawaban,
    diperbarui_pada = excluded.diperbarui_pada;
end;
$$;

create or replace function public.portal_catat_lampiran(
  p_permohonan_id uuid,
  p_persyaratan_id uuid,
  p_nama_file text,
  p_file_path text,
  p_tipe_mime text,
  p_ukuran_byte bigint
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_request public.permohonan_layanan%rowtype;
  v_requirement public.persyaratan_layanan%rowtype;
  v_extension text;
  v_id uuid;
begin
  if v_user_id is null then
    raise exception 'Silakan masuk untuk mengunggah dokumen.';
  end if;

  select * into v_request
  from public.permohonan_layanan req
  where req.id = p_permohonan_id
    and (req.diajukan_oleh = v_user_id or exists (
      select 1 from public.pengaitan_akun_penduduk a
      where a.auth_user_id = v_user_id
        and a.status_verifikasi = 'disetujui'
        and a.penduduk_id = req.pemohon_penduduk_id
    ))
  limit 1;

  if not found then
    raise exception 'Permohonan tidak ditemukan pada akun Anda.';
  end if;

  if p_file_path is null or left(p_file_path, length(v_user_id::text || '/' || p_permohonan_id::text || '/'))
    <> v_user_id::text || '/' || p_permohonan_id::text || '/' then
    raise exception 'Lokasi file tidak sesuai dengan akun dan permohonan ini.';
  end if;

  if coalesce(p_ukuran_byte, 0) < 1 or p_ukuran_byte > 10485760 then
    raise exception 'Ukuran file harus lebih dari 0 dan maksimal 10 MB.';
  end if;

  v_extension := lower(regexp_replace(coalesce(p_nama_file, ''), '^.*[.]', ''));
  if v_extension not in ('pdf','jpg','jpeg','png') then
    raise exception 'Format file harus PDF, JPG, JPEG, atau PNG.';
  end if;

  if p_persyaratan_id is not null then
    select * into v_requirement
    from public.persyaratan_layanan r
    where r.id = p_persyaratan_id
      and r.desa_id = v_request.desa_id
      and r.jenis_layanan_id = v_request.jenis_layanan_id
      and r.aktif = true
    limit 1;
    if not found then
      raise exception 'Persyaratan tidak valid untuk layanan ini.';
    end if;
    if not (v_extension = any(v_requirement.format_diizinkan)) then
      raise exception 'Format file tidak sesuai dengan persyaratan yang dipilih.';
    end if;
    if p_ukuran_byte > (v_requirement.ukuran_maksimum_mb * 1048576) then
      raise exception 'Ukuran file melampaui batas persyaratan.';
    end if;
  end if;

  insert into public.lampiran_permohonan (
    desa_id, permohonan_id, persyaratan_id, nama_file, file_path,
    tipe_mime, ukuran_byte, status_verifikasi, diunggah_oleh
  ) values (
    v_request.desa_id, v_request.id, p_persyaratan_id,
    left(coalesce(p_nama_file, 'lampiran'), 255), p_file_path,
    left(coalesce(p_tipe_mime, ''), 120), p_ukuran_byte,
    'menunggu', v_user_id
  )
  returning id into v_id;

  return v_id;
end;
$$;

-- Portal pengajuan hanya menambahkan kejadian status awal milik auth user.
-- Semua perubahan status berikutnya tetap harus memakai RPC alur pelayanan resmi.
create or replace function private.guard_riwayat_status_permohonan_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_actor_id uuid;
  v_desa_id uuid;
begin
  if current_setting('app.permohonan_portal_workflow', true) = 'on' then
    if new.status_sebelumnya is not null
       or new.status_baru is distinct from 'diajukan'
       or new.diubah_oleh is distinct from (select auth.uid())
       or not exists (
         select 1
         from public.permohonan_layanan req
         where req.id = new.permohonan_id
           and req.desa_id = new.desa_id
           and req.status_permohonan = 'diajukan'
           and req.diajukan_oleh = (select auth.uid())
       ) then
      raise exception 'Riwayat awal portal tidak sesuai dengan pemilik permohonan.';
    end if;
    return new;
  end if;

  select u.id, u.desa_id into v_actor_id, v_desa_id
  from public.pengguna u
  where u.auth_user_id = (select auth.uid())
    and u.status_akun = 'aktif'
  limit 1;

  if v_actor_id is null
     or new.desa_id is distinct from v_desa_id
     or new.diubah_oleh is distinct from (select auth.uid()) then
    raise exception 'Identitas pencatat riwayat permohonan tidak valid.';
  end if;

  if current_setting('app.permohonan_status_workflow', true) = 'on' then
    if not exists (
      select 1 from public.permohonan_layanan req
      where req.id = new.permohonan_id
        and req.desa_id = v_desa_id
        and req.status_permohonan = new.status_baru
    ) then
      raise exception 'Riwayat status tidak sesuai dengan status permohonan saat ini.';
    end if;
    return new;
  end if;

  if new.status_sebelumnya is not null
     or new.status_baru is distinct from 'diajukan'
     or not exists (
       select 1 from public.permohonan_layanan req
       where req.id = new.permohonan_id
         and req.desa_id = v_desa_id
         and req.status_permohonan = 'diajukan'
         and req.diajukan_oleh = (select auth.uid())
     ) then
    raise exception 'Riwayat perubahan status harus dibuat melalui RPC pelayanan.';
  end if;

  if exists (
    select 1 from public.riwayat_status_permohonan h
    where h.permohonan_id = new.permohonan_id
      and h.status_sebelumnya is null
      and h.status_baru = 'diajukan'
  ) then
    raise exception 'Riwayat awal permohonan sudah tercatat.';
  end if;

  return new;
end;
$$;

-- Bucket privat: folder pertama adalah auth.uid(), folder kedua request UUID.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'permohonan-warga-private',
  'permohonan-warga-private',
  false,
  10485760,
  array['application/pdf','image/jpeg','image/png']::text[]
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists portal_warga_upload_lampiran_sendiri on storage.objects;
create policy portal_warga_upload_lampiran_sendiri
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'permohonan-warga-private'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and coalesce((storage.foldername(name))[2], '') <> ''
);

drop policy if exists portal_warga_baca_lampiran_sendiri on storage.objects;
create policy portal_warga_baca_lampiran_sendiri
on storage.objects
for select
to authenticated
using (
  bucket_id = 'permohonan-warga-private'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (
      select 1
      from public.permohonan_layanan req
      where req.id::text = (storage.foldername(name))[2]
        and private.has_active_village_role(
          req.desa_id,
          array['administrator_platform','kepala_desa','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan']::text[]
        )
    )
  )
);

revoke all on function public.portal_katalog_layanan() from public;
grant execute on function public.portal_katalog_layanan() to anon, authenticated;

revoke all on function public.portal_identitas_saya() from public;
grant execute on function public.portal_identitas_saya() to authenticated;

revoke all on function public.portal_kirim_permohonan(uuid,text,jsonb,jsonb,text) from public;
grant execute on function public.portal_kirim_permohonan(uuid,text,jsonb,jsonb,text) to authenticated;

revoke all on function public.portal_daftar_permohonan_saya() from public;
grant execute on function public.portal_daftar_permohonan_saya() to authenticated;

revoke all on function public.portal_kirim_perbaikan(uuid,text) from public;
grant execute on function public.portal_kirim_perbaikan(uuid,text) to authenticated;

revoke all on function public.portal_catat_lampiran(uuid,uuid,text,text,text,bigint) from public;
grant execute on function public.portal_catat_lampiran(uuid,uuid,text,text,text,bigint) to authenticated;
