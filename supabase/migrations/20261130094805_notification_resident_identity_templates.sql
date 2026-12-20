-- Add safe, customizable resident identity fields to every notification template.
-- Resolve identity from the resident master table first, then the portal's
-- data_pemohon_portal snapshot for non-village / unregistered applicants.
-- NIK, KK numbers, phone numbers, email and date of birth are intentionally
-- excluded from notification metadata and TTS.

create or replace function private.notification_person_metadata(
  p_desa_id uuid,
  p_penduduk_id uuid default null,
  p_permohonan_id uuid default null
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  with snapshot as (
    select coalesce((
      select a.nilai_jawaban
      from public.jawaban_formulir_permohonan a
      where a.desa_id = p_desa_id
        and a.permohonan_id = p_permohonan_id
        and a.nama_kolom = 'data_pemohon_portal'
      order by a.dibuat_pada asc
      limit 1
    ), '{}'::jsonb) as value
  ),
  person as (
    select p.*
    from public.penduduk p
    where p.id = p_penduduk_id
      and p.desa_id = p_desa_id
    limit 1
  ),
  resolved as (
    select
      coalesce(
        nullif(person.nama_lengkap, ''),
        nullif(snapshot.value->>'nama_lengkap', ''),
        nullif(snapshot.value->>'nama_penduduk', ''),
        nullif(snapshot.value->>'nama_anak', ''),
        nullif(snapshot.value->>'nama_wali', ''),
        'Pemohon'
      ) as nama_penduduk,
      coalesce(
        nullif(person.alamat, ''),
        nullif(snapshot.value->>'alamat', ''),
        nullif(snapshot.value->>'alamat_domisili', ''),
        ''
      ) as alamat,
      coalesce(
        nullif(person.rt, ''),
        nullif(snapshot.value->>'rt', ''),
        ''
      ) as rt,
      coalesce(
        nullif(person.rw, ''),
        nullif(snapshot.value->>'rw', ''),
        ''
      ) as rw,
      coalesce(
        nullif(person.dusun, ''),
        nullif(snapshot.value->>'dusun', ''),
        nullif(w.nama_wilayah, ''),
        ''
      ) as dusun,
      coalesce(
        nullif(person.jenis_kelamin, ''),
        nullif(snapshot.value->>'jenis_kelamin', ''),
        ''
      ) as jenis_kelamin,
      coalesce(
        nullif(person.pekerjaan, ''),
        nullif(snapshot.value->>'pekerjaan', ''),
        ''
      ) as pekerjaan,
      coalesce(
        nullif(snapshot.value->>'kategori_penduduk', ''),
        case when person.id is not null then 'NIK_DESA' else '' end
      ) as kategori_penduduk,
      nullif(snapshot.value->>'nama_wali', '') as nama_wali,
      nullif(snapshot.value->>'nama_anak', '') as nama_anak
    from snapshot
    left join person on true
    left join public.wilayah_administratif w
      on w.id = person.wilayah_id
     and w.desa_id = p_desa_id
  )
  select jsonb_build_object(
    'nama_penduduk', resolved.nama_penduduk,
    'nama_pemohon', resolved.nama_penduduk,
    'nama_lengkap', resolved.nama_penduduk,
    'nama_wali', coalesce(resolved.nama_wali, ''),
    'nama_anak', coalesce(resolved.nama_anak, ''),
    'alamat', resolved.alamat,
    'rt', resolved.rt,
    'rw', resolved.rw,
    'dusun', resolved.dusun,
    'alamat_lengkap',
      coalesce(nullif(resolved.alamat, ''), '')
      || case when resolved.rt <> '' then
        case when resolved.alamat <> '' then ', ' else '' end || 'RT ' || resolved.rt
        else '' end
      || case when resolved.rw <> '' then ', RW ' || resolved.rw else '' end
      || case when resolved.dusun <> '' then ', Dusun ' || resolved.dusun else '' end,
    'lokasi',
      coalesce(nullif(resolved.alamat, ''), '')
      || case when resolved.rt <> '' then
        case when resolved.alamat <> '' then ', ' else '' end || 'RT ' || resolved.rt
        else '' end
      || case when resolved.rw <> '' then ', RW ' || resolved.rw else '' end
      || case when resolved.dusun <> '' then ', Dusun ' || resolved.dusun else '' end,
    'jenis_kelamin', resolved.jenis_kelamin,
    'pekerjaan', resolved.pekerjaan,
    'kategori_penduduk', resolved.kategori_penduduk
  )
  from resolved;
$function$;

revoke all on function private.notification_person_metadata(uuid,uuid,uuid)
  from public, anon, authenticated;

-- Reuse the same person metadata across requests, account linking, complaints,
-- and service-letter approvals. The original dispatcher remains the source of
-- event routing; only the whitelisted identity payload is added.
do $migration$
declare
  v_definition text;
  v_old text;
  v_new text;
begin
  select pg_get_functiondef(
    'private.notification_activity_dispatcher()'::regprocedure
  )
  into v_definition;

  v_old := E'  v_category text;\nbegin';
  v_new := E'  v_category text;\n  v_identity jsonb;\n  v_request_id uuid;\nbegin';

  if position(v_old in v_definition) = 0 then
    raise exception 'Notification dispatcher declaration was not found; identity patch stopped.';
  end if;
  v_definition := replace(v_definition, v_old, v_new);

  v_old := $old$
  if tg_table_name = 'permohonan_layanan' then
    select jl.nama_layanan into v_service
    from public.jenis_layanan jl
    where jl.id = new.jenis_layanan_id
      and jl.desa_id = new.desa_id;

    if tg_op = 'INSERT' then
      perform private.emit_village_notification(
        new.desa_id, 'permohonan_baru', tg_table_name, new.id,
        pg_catalog.jsonb_build_object(
          'kode_permohonan', new.kode_permohonan,
          'nama_layanan', coalesce(v_service, 'Layanan desa')
        ),
        '/perangkat/pelayanan-kependudukan?permohonan=' || new.id::text
      );
    elsif new.status_permohonan is distinct from old.status_permohonan then
      perform private.emit_village_notification(
        new.desa_id,
        case when new.status_permohonan = 'menunggu_persetujuan'
          then 'permohonan_menunggu_persetujuan'
          else 'permohonan_status_berubah' end,
        tg_table_name, new.id,
        pg_catalog.jsonb_build_object(
          'kode_permohonan', new.kode_permohonan,
          'nama_layanan', coalesce(v_service, 'Layanan desa'),
          'status_lama', old.status_permohonan,
          'status_baru', new.status_permohonan
        ),
        '/perangkat/pelayanan-kependudukan?permohonan=' || new.id::text
      );
    end if;

  elsif tg_table_name = 'pengaitan_akun_penduduk' then
    if tg_op = 'INSERT' then
      perform private.emit_village_notification(
        new.desa_id, 'pengaitan_akun_baru', tg_table_name, new.id,
        pg_catalog.jsonb_build_object('status_baru', new.status_verifikasi),
        '/perangkat/pelayanan-kependudukan?tab=pengaitan'
      );
    elsif new.status_verifikasi is distinct from old.status_verifikasi then
      perform private.emit_village_notification(
        new.desa_id, 'pengaitan_akun_status_berubah', tg_table_name, new.id,
        pg_catalog.jsonb_build_object('status_baru', new.status_verifikasi),
        '/perangkat/pelayanan-kependudukan?tab=pengaitan'
      );
    end if;
$old$;

  v_new := $new$
  if tg_table_name = 'permohonan_layanan' then
    select jl.nama_layanan into v_service
    from public.jenis_layanan jl
    where jl.id = new.jenis_layanan_id
      and jl.desa_id = new.desa_id;

    v_identity := private.notification_person_metadata(
      new.desa_id, new.pemohon_penduduk_id, new.id
    );

    if tg_op = 'INSERT' then
      perform private.emit_village_notification(
        new.desa_id, 'permohonan_baru', tg_table_name, new.id,
        pg_catalog.jsonb_build_object(
          'kode_permohonan', new.kode_permohonan,
          'nama_layanan', coalesce(v_service, 'Layanan desa')
        ) || coalesce(v_identity, '{}'::jsonb),
        '/perangkat/pelayanan-kependudukan?permohonan=' || new.id::text
      );
    elsif new.status_permohonan is distinct from old.status_permohonan then
      perform private.emit_village_notification(
        new.desa_id,
        case when new.status_permohonan = 'menunggu_persetujuan'
          then 'permohonan_menunggu_persetujuan'
          else 'permohonan_status_berubah' end,
        tg_table_name, new.id,
        pg_catalog.jsonb_build_object(
          'kode_permohonan', new.kode_permohonan,
          'nama_layanan', coalesce(v_service, 'Layanan desa'),
          'status_lama', old.status_permohonan,
          'status_baru', new.status_permohonan
        ) || coalesce(v_identity, '{}'::jsonb),
        '/perangkat/pelayanan-kependudukan?permohonan=' || new.id::text
      );
    end if;

  elsif tg_table_name = 'pengaitan_akun_penduduk' then
    v_identity := private.notification_person_metadata(
      new.desa_id, new.penduduk_id, null
    );
    if tg_op = 'INSERT' then
      perform private.emit_village_notification(
        new.desa_id, 'pengaitan_akun_baru', tg_table_name, new.id,
        pg_catalog.jsonb_build_object('status_baru', new.status_verifikasi)
          || coalesce(v_identity, '{}'::jsonb),
        '/perangkat/pelayanan-kependudukan?tab=pengaitan'
      );
    elsif new.status_verifikasi is distinct from old.status_verifikasi then
      perform private.emit_village_notification(
        new.desa_id, 'pengaitan_akun_status_berubah', tg_table_name, new.id,
        pg_catalog.jsonb_build_object('status_baru', new.status_verifikasi)
          || coalesce(v_identity, '{}'::jsonb),
        '/perangkat/pelayanan-kependudukan?tab=pengaitan'
      );
    end if;
$new$;

  if position(v_old in v_definition) = 0 then
    raise exception 'Request/account-link notification branches were not found; identity patch stopped.';
  end if;
  v_definition := replace(v_definition, v_old, v_new);

  v_old := $old$
  elsif tg_table_name = 'pengaduan_masyarakat' then
    if tg_op = 'INSERT' then
      perform private.emit_village_notification(
        new.desa_id, 'pengaduan_baru', tg_table_name, new.id,
        pg_catalog.jsonb_build_object(
          'kode_pengaduan', new.kode_pengaduan,
          'kategori_pengaduan', new.kategori_pengaduan,
          'judul_pengaduan', new.judul_pengaduan
        ),
        '/perangkat/pengaduan'
      );
    elsif new.status_pengaduan is distinct from old.status_pengaduan then
      perform private.emit_village_notification(
        new.desa_id, 'pengaduan_status_berubah', tg_table_name, new.id,
        pg_catalog.jsonb_build_object(
          'kode_pengaduan', new.kode_pengaduan,
          'status_baru', new.status_pengaduan
        ),
        '/perangkat/pengaduan',
        new.petugas_penanggung_jawab
      );
    end if;

  elsif tg_table_name = 'alur_penandatanganan_surat' then
    select s.nomor_surat, s.perihal into v_code, v_subject
    from public.surat_terbit s
    where s.id = new.surat_terbit_id
      and s.desa_id = new.desa_id;
$old$;

  v_new := $new$
  elsif tg_table_name = 'pengaduan_masyarakat' then
    v_identity := private.notification_person_metadata(
      new.desa_id, new.pelapor_penduduk_id, null
    );
    if tg_op = 'INSERT' then
      perform private.emit_village_notification(
        new.desa_id, 'pengaduan_baru', tg_table_name, new.id,
        pg_catalog.jsonb_build_object(
          'kode_pengaduan', new.kode_pengaduan,
          'kategori_pengaduan', new.kategori_pengaduan,
          'judul_pengaduan', new.judul_pengaduan
        ) || coalesce(v_identity, '{}'::jsonb),
        '/perangkat/pengaduan'
      );
    elsif new.status_pengaduan is distinct from old.status_pengaduan then
      perform private.emit_village_notification(
        new.desa_id, 'pengaduan_status_berubah', tg_table_name, new.id,
        pg_catalog.jsonb_build_object(
          'kode_pengaduan', new.kode_pengaduan,
          'status_baru', new.status_pengaduan
        ) || coalesce(v_identity, '{}'::jsonb),
        '/perangkat/pengaduan',
        new.petugas_penanggung_jawab
      );
    end if;

  elsif tg_table_name = 'alur_penandatanganan_surat' then
    select s.nomor_surat, s.perihal, s.permohonan_id into v_code, v_subject, v_request_id
    from public.surat_terbit s
    where s.id = new.surat_terbit_id
      and s.desa_id = new.desa_id;
    v_identity := private.notification_person_metadata(
      new.desa_id, null, v_request_id
    );
  $new$;

  if position(v_old in v_definition) = 0 then
    raise exception 'Complaint/signing notification branches were not found; identity patch stopped.';
  end if;
  v_definition := replace(v_definition, v_old, v_new);

  -- Add identity metadata to the remaining signing messages.
  v_old := E'          \'perihal\', coalesce(v_subject, \'Naskah surat\')\n        ),';
  v_new := E'          \'perihal\', coalesce(v_subject, \'Naskah surat\')\n        ) || coalesce(v_identity, \'{}\'::jsonb),';
  if position(v_old in v_definition) = 0 then
    raise exception 'Signing message metadata was not found; identity patch stopped.';
  end if;
  v_definition := replace(v_definition, v_old, v_new);

  execute v_definition;
end
$migration$;

-- Default examples demonstrate use of resident name and address fields.
-- Administrators can edit each text or disable individual event types later.
update public.konfigurasi_notifikasi
set
  template_pesan = case kode_event
    when 'permohonan_baru' then
      'Permohonan {{kode_permohonan}} dari {{nama_penduduk}} untuk layanan {{nama_layanan}}. Alamat: {{alamat_lengkap}}.'
    when 'permohonan_menunggu_persetujuan' then
      '{{nama_penduduk}} dari RT {{rt}} RW {{rw}}, Dusun {{dusun}}, mengajukan {{nama_layanan}} dengan kode {{kode_permohonan}} dan menunggu keputusan.'
    when 'permohonan_status_berubah' then
      'Permohonan {{kode_permohonan}} atas nama {{nama_penduduk}}, alamat {{alamat_lengkap}}, berubah menjadi {{status_baru}}.'
    when 'pengaitan_akun_baru' then
      'Permintaan pengaitan akun untuk {{nama_penduduk}}, alamat {{alamat_lengkap}}, RT {{rt}} RW {{rw}} menunggu verifikasi.'
    when 'pengaitan_akun_status_berubah' then
      'Status pengaitan akun {{nama_penduduk}} dari RT {{rt}} RW {{rw}} berubah menjadi {{status_baru}}.'
    when 'pengaduan_baru' then
      'Pengaduan {{kode_pengaduan}} dari {{nama_penduduk}}, alamat {{alamat_lengkap}}, kategori {{kategori_pengaduan}} telah diterima.'
    when 'pengaduan_status_berubah' then
      'Pengaduan {{kode_pengaduan}} dari {{nama_penduduk}} berubah menjadi {{status_baru}}.'
    else template_pesan
  end,
  template_suara = case kode_event
    when 'permohonan_baru' then
      'Perhatian. Permohonan baru dari {{nama_penduduk}}. Alamat {{alamat}}. RT {{rt}}, RW {{rw}}, Dusun {{dusun}}. Jenis layanan {{nama_layanan}}. Kode permohonan {{kode_permohonan}}.'
    when 'permohonan_menunggu_persetujuan' then
      'Permohonan {{nama_layanan}} dari {{nama_penduduk}}, RT {{rt}}, RW {{rw}}, Dusun {{dusun}}, menunggu keputusan Kepala Desa. Kode permohonan {{kode_permohonan}}.'
    when 'permohonan_status_berubah' then
      'Pembaruan permohonan untuk {{nama_penduduk}}, alamat {{alamat_lengkap}}. Status sekarang {{status_baru}}.'
    when 'pengaitan_akun_baru' then
      'Ada permintaan pengaitan akun dari {{nama_penduduk}}, alamat {{alamat_lengkap}}, RT {{rt}} RW {{rw}}.'
    when 'pengaitan_akun_status_berubah' then
      'Status pengaitan akun {{nama_penduduk}} berubah menjadi {{status_baru}}.'
    when 'pengaduan_baru' then
      'Pengaduan baru dari {{nama_penduduk}}, alamat {{alamat_lengkap}}. Kategori {{kategori_pengaduan}}. Kode pengaduan {{kode_pengaduan}}.'
    when 'pengaduan_status_berubah' then
      'Pembaruan pengaduan dari {{nama_penduduk}}. Status {{status_baru}}.'
    when 'surat_diajukan_pemeriksaan' then
      'Surat untuk {{nama_penduduk}} dari alamat {{alamat_lengkap}}, perihal {{perihal}}, menunggu pemeriksaan.'
    when 'surat_siap_ditandatangani' then
      'Surat untuk {{nama_penduduk}}, alamat {{alamat_lengkap}}, perihal {{perihal}}, siap ditandatangani.'
    when 'surat_perlu_revisi' then
      'Surat untuk {{nama_penduduk}}, perihal {{perihal}}, perlu diperbaiki.'
    when 'surat_selesai_ditandatangani' then
      'Surat untuk {{nama_penduduk}}, perihal {{perihal}}, telah ditandatangani.'
    else template_suara
  end
where kode_event in (
  'permohonan_baru',
  'permohonan_menunggu_persetujuan',
  'permohonan_status_berubah',
  'pengaitan_akun_baru',
  'pengaitan_akun_status_berubah',
  'pengaduan_baru',
  'pengaduan_status_berubah',
  'surat_diajukan_pemeriksaan',
  'surat_siap_ditandatangani',
  'surat_perlu_revisi',
  'surat_selesai_ditandatangani'
);
