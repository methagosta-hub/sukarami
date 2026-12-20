-- Lengkapi event notifikasi aktivitas layanan, persuratan, dan administrasi warga.
-- Semua event memakai dispatcher dan deduplikasi yang sudah ada.
-- Tidak mengubah data transaksi lama; dua surat tanpa alur tanda tangan akan diberi notifikasi tindak lanjut satu kali.

insert into public.konfigurasi_notifikasi (
  desa_id, kode_event, nama_event, deskripsi, kategori,
  aktif, tampilkan_dashboard, suara_aktif, prioritas, target_role_codes,
  template_judul, template_pesan, template_suara,
  dibuat_pada, diperbarui_pada
)
select d.id, e.kode_event, e.nama_event, e.deskripsi, e.kategori,
       true, true, true, e.prioritas, e.target_role_codes,
       e.template_judul, e.template_pesan, e.template_suara,
       pg_catalog.now(), pg_catalog.now()
from public.desa d
cross join (
  values
  (
    'lampiran_permohonan_baru',
    'Lampiran permohonan baru',
    'Dokumen persyaratan baru diunggah warga dan menunggu pemeriksaan.',
    'pelayanan','penting',
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan']::text[],
    'Dokumen permohonan baru masuk',
    'Lampiran {{nama_file}} untuk permohonan {{kode_permohonan}} atas nama {{nama_penduduk}} menunggu pemeriksaan.',
    'Ada dokumen baru {{nama_file}} dari {{nama_penduduk}} untuk permohonan {{kode_permohonan}}. Silakan lakukan pemeriksaan.'
  ),
  (
    'lampiran_permohonan_valid',
    'Lampiran permohonan terverifikasi',
    'Lampiran persyaratan dinyatakan valid oleh petugas.',
    'pelayanan','normal',
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan']::text[],
    'Lampiran telah diverifikasi',
    'Lampiran {{nama_file}} untuk permohonan {{kode_permohonan}} telah dinyatakan valid.',
    'Lampiran {{nama_file}} untuk permohonan {{kode_permohonan}} telah diverifikasi dan dinyatakan valid.'
  ),
  (
    'lampiran_permohonan_tidak_valid',
    'Lampiran perlu diperbaiki',
    'Lampiran dinyatakan tidak valid dan memerlukan tindak lanjut.',
    'pelayanan','penting',
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan']::text[],
    'Lampiran perlu diperbaiki',
    'Lampiran {{nama_file}} untuk permohonan {{kode_permohonan}} perlu diperbaiki. {{catatan_verifikasi}}',
    'Lampiran {{nama_file}} untuk permohonan {{kode_permohonan}} perlu diperbaiki. {{catatan_verifikasi}}'
  ),
  (
    'tanggapan_revisi_pemohon',
    'Tanggapan revisi dari warga',
    'Pemohon mengirimkan tanggapan atau dokumen perbaikan atas permintaan revisi.',
    'pelayanan','penting',
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan']::text[],
    'Warga mengirim tanggapan revisi',
    '{{nama_penduduk}} telah mengirim tanggapan untuk permohonan {{kode_permohonan}}. Tanggapan: {{tanggapan}}',
    'Warga {{nama_penduduk}} telah mengirim tanggapan revisi untuk permohonan {{kode_permohonan}}. Silakan periksa kembali.'
  ),
  (
    'pengaduan_ditugaskan',
    'Pengaduan ditugaskan kepada Anda',
    'Pengaduan masyarakat ditugaskan atau dialihkan kepada petugas penanggung jawab.',
    'pengaduan','penting',
    array['administrator_platform','kepala_desa','sekretaris_desa','kasi_kesejahteraan','operator_desa','petugas_pelayanan']::text[],
    'Ada pengaduan yang ditugaskan kepada Anda',
    'Pengaduan {{kode_pengaduan}} berjudul {{judul_pengaduan}} dari {{nama_penduduk}} ditugaskan kepada Anda.',
    'Ada pengaduan masyarakat {{kode_pengaduan}} yang ditugaskan kepada Anda. Silakan periksa dan tindak lanjuti.'
  ),
  (
    'disposisi_diperbarui',
    'Disposisi surat diperbarui',
    'Disposisi surat dialihkan, diterima, statusnya berubah, atau tenggat tindak lanjut diperbarui.',
    'persuratan','penting',
    array['administrator_platform','sekretaris_desa','kaur_umum']::text[],
    'Ada pembaruan disposisi surat',
    'Disposisi diperbarui. Status: {{status_baru}}. Batas waktu: {{batas_waktu}}. {{instruksi}}',
    'Ada pembaruan disposisi surat. Status {{status_baru}}. Batas waktu {{batas_waktu}}. Silakan periksa instruksi.'
  ),
  (
    'pejabat_penandatangan_diubah',
    'Pejabat penandatangan berubah',
    'Penanggung jawab tanda tangan surat diganti dan pejabat baru perlu menindaklanjuti.',
    'persuratan','mendesak',
    array['administrator_platform','kepala_desa','sekretaris_desa']::text[],
    'Surat ditugaskan kepada Anda untuk ditandatangani',
    'Anda ditetapkan sebagai pejabat penandatangan surat {{nomor_surat}} dengan perihal {{perihal}}.',
    'Anda ditetapkan sebagai pejabat penandatangan surat {{nomor_surat}}. Perihal {{perihal}}. Silakan periksa pusat persetujuan.'
  ),
  (
    'permohonan_prioritas_berubah',
    'Prioritas permohonan berubah',
    'Tingkat prioritas permohonan pelayanan dinaikkan atau diturunkan.',
    'pelayanan','normal',
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan']::text[],
    'Prioritas permohonan diperbarui',
    'Prioritas permohonan {{kode_permohonan}} atas nama {{nama_penduduk}} berubah dari {{prioritas_lama}} menjadi {{prioritas_baru}}.',
    'Prioritas permohonan {{kode_permohonan}} atas nama {{nama_penduduk}} berubah menjadi {{prioritas_baru}}.'
  ),
  (
    'tindakan_permohonan_disetujui',
    'Tahapan permohonan disetujui',
    'Petugas menyetujui tahapan pemeriksaan atau persetujuan permohonan.',
    'pelayanan','normal',
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan']::text[],
    'Tahapan permohonan disetujui',
    'Permohonan {{kode_permohonan}} atas nama {{nama_penduduk}} telah disetujui pada tahapan {{nama_layanan}}. {{catatan}}',
    'Tahapan permohonan {{kode_permohonan}} atas nama {{nama_penduduk}} telah disetujui.'
  ),
  (
    'tindakan_permohonan_dikembalikan',
    'Permohonan dikembalikan untuk perbaikan',
    'Permohonan dikembalikan pada tahapan sebelumnya dan memerlukan tindak lanjut.',
    'pelayanan','penting',
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan']::text[],
    'Permohonan dikembalikan',
    'Permohonan {{kode_permohonan}} atas nama {{nama_penduduk}} dikembalikan untuk perbaikan. {{catatan}}',
    'Permohonan {{kode_permohonan}} atas nama {{nama_penduduk}} dikembalikan untuk perbaikan. Silakan periksa catatan tindak lanjut.'
  ),
  (
    'tindakan_permohonan_ditolak',
    'Permohonan ditolak pada tahapan',
    'Petugas menolak permohonan pada tahapan pemeriksaan atau persetujuan.',
    'pelayanan','penting',
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan']::text[],
    'Permohonan ditolak',
    'Permohonan {{kode_permohonan}} atas nama {{nama_penduduk}} ditolak pada tahapan {{nama_layanan}}. {{catatan}}',
    'Permohonan {{kode_permohonan}} atas nama {{nama_penduduk}} ditolak. Silakan periksa catatan keputusan.'
  ),
  (
    'tindakan_permohonan_diteruskan',
    'Permohonan diteruskan ke tahapan berikutnya',
    'Petugas meneruskan permohonan ke tahapan pemeriksaan atau persetujuan berikutnya.',
    'pelayanan','normal',
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan']::text[],
    'Permohonan diteruskan',
    'Permohonan {{kode_permohonan}} atas nama {{nama_penduduk}} diteruskan ke tahapan berikutnya.',
    'Permohonan {{kode_permohonan}} atas nama {{nama_penduduk}} diteruskan ke tahapan berikutnya.'
  ),
  (
    'surat_terbit_tanpa_alur_ttd',
    'Surat terbit belum memiliki alur tanda tangan',
    'Surat berstatus belum ditandatangani tetapi belum mempunyai catatan alur penandatanganan.',
    'persuratan','mendesak',
    array['administrator_platform','kepala_desa','sekretaris_desa','kasi_pemerintahan','operator_desa']::text[],
    'Surat belum masuk alur penandatanganan',
    'Surat {{nomor_surat}} dengan perihal {{perihal}} atas nama {{nama_penduduk}} belum memiliki alur penandatanganan. Periksa dan buat alurnya.',
    'Perhatian. Surat {{nomor_surat}} dengan perihal {{perihal}} belum memiliki alur penandatanganan. Perlu tindak lanjut.'
  ),
  (
    'informasi_publik_baru',
    'Permohonan informasi publik baru',
    'Warga mengirim permohonan informasi publik yang perlu dicatat dan ditangani.',
    'pelayanan','penting',
    array['administrator_platform','kepala_desa','sekretaris_desa','petugas_pelayanan','operator_desa']::text[],
    'Permohonan informasi publik baru',
    'Permohonan {{kode_permohonan}} dari {{nama_pemohon}} diterima. Informasi yang diminta: {{rincian_informasi}}',
    'Ada permohonan informasi publik baru dari {{nama_pemohon}}. Kode permohonan {{kode_permohonan}}. Silakan periksa.'
  ),
  (
    'informasi_publik_ditugaskan',
    'Permohonan informasi publik ditugaskan',
    'Permohonan informasi publik ditugaskan atau dialihkan kepada petugas.',
    'pelayanan','penting',
    array['administrator_platform','sekretaris_desa','petugas_pelayanan','operator_desa']::text[],
    'Permohonan informasi publik ditugaskan kepada Anda',
    'Anda ditugaskan menangani permohonan informasi {{kode_permohonan}} dari {{nama_pemohon}}.',
    'Anda menerima tugas menangani permohonan informasi publik {{kode_permohonan}}. Silakan periksa.'
  ),
  (
    'informasi_publik_status_berubah',
    'Status informasi publik berubah',
    'Status permohonan informasi publik berubah dan perlu dipantau.',
    'pelayanan','normal',
    array['administrator_platform','kepala_desa','sekretaris_desa','petugas_pelayanan','operator_desa']::text[],
    'Pembaruan permohonan informasi publik',
    'Permohonan {{kode_permohonan}} dari {{nama_pemohon}} berubah menjadi {{status_baru}}.',
    'Status permohonan informasi publik {{kode_permohonan}} dari {{nama_pemohon}} berubah menjadi {{status_baru}}.'
  ),
  (
    'usulan_masyarakat_baru',
    'Usulan masyarakat baru',
    'Warga menyampaikan usulan pembangunan atau kegiatan desa.',
    'pelayanan','penting',
    array['administrator_platform','kepala_desa','sekretaris_desa','kasi_pemerintahan','kasi_kesejahteraan','operator_desa','petugas_pelayanan']::text[],
    'Usulan masyarakat baru masuk',
    'Usulan {{kode_usulan}} berjudul {{judul_usulan}} dari {{nama_penduduk}} telah diterima.',
    'Ada usulan masyarakat baru dari {{nama_penduduk}}. Judul {{judul_usulan}}. Silakan periksa dan tentukan tindak lanjut.'
  ),
  (
    'usulan_masyarakat_ditugaskan',
    'Usulan masyarakat ditugaskan',
    'Usulan masyarakat dialihkan kepada petugas yang menangani tindak lanjut.',
    'pelayanan','penting',
    array['administrator_platform','kepala_desa','sekretaris_desa','kasi_pemerintahan','kasi_kesejahteraan','operator_desa']::text[],
    'Usulan masyarakat ditugaskan kepada Anda',
    'Anda ditugaskan menindaklanjuti usulan {{kode_usulan}} berjudul {{judul_usulan}}.',
    'Anda menerima tugas menindaklanjuti usulan masyarakat {{kode_usulan}}. Silakan periksa.'
  ),
  (
    'usulan_masyarakat_status_berubah',
    'Status usulan masyarakat berubah',
    'Status usulan masyarakat berubah dan perlu dipantau.',
    'pelayanan','normal',
    array['administrator_platform','kepala_desa','sekretaris_desa','kasi_pemerintahan','kasi_kesejahteraan','operator_desa','petugas_pelayanan']::text[],
    'Pembaruan status usulan masyarakat',
    'Usulan {{kode_usulan}} berjudul {{judul_usulan}} berubah menjadi {{status_baru}}.',
    'Status usulan masyarakat {{kode_usulan}} berubah menjadi {{status_baru}}.'
  ),
  (
    'peristiwa_kependudukan_baru',
    'Peristiwa kependudukan baru',
    'Peristiwa kelahiran, kematian, perpindahan, atau perubahan data masuk untuk diverifikasi.',
    'pelayanan','penting',
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan']::text[],
    'Peristiwa kependudukan perlu diverifikasi',
    'Peristiwa {{jenis_peristiwa}} untuk {{nama_penduduk}} tanggal {{tanggal_peristiwa}} menunggu verifikasi.',
    'Ada peristiwa kependudukan {{jenis_peristiwa}} untuk {{nama_penduduk}} yang menunggu verifikasi.'
  ),
  (
    'peristiwa_kependudukan_status_berubah',
    'Status peristiwa kependudukan berubah',
    'Status verifikasi peristiwa kependudukan berubah.',
    'pelayanan','normal',
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan']::text[],
    'Pembaruan verifikasi peristiwa kependudukan',
    'Peristiwa {{jenis_peristiwa}} untuk {{nama_penduduk}} berubah menjadi {{status_baru}}.',
    'Status peristiwa kependudukan {{jenis_peristiwa}} untuk {{nama_penduduk}} berubah menjadi {{status_baru}}.'
  )
) as e(
  kode_event,nama_event,deskripsi,kategori,prioritas,target_role_codes,
  template_judul,template_pesan,template_suara
)
where exists (
  select 1 from public.konfigurasi_notifikasi existing
  where existing.desa_id = d.id
)
on conflict (desa_id, kode_event) do nothing;


create or replace function private.notification_activity_dispatcher()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_service text;
  v_target uuid;
  v_code text;
  v_status text;
  v_subject text;
  v_identity jsonb;
  v_request_id uuid;
  v_response_text text;
  v_event text;
begin
  if tg_table_name = 'permohonan_layanan' then
    select jl.nama_layanan
      into v_service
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
          'status_baru', new.status_permohonan,
          'prioritas_lama', old.prioritas,
          'prioritas_baru', new.prioritas
        ) || coalesce(v_identity, '{}'::jsonb),
        '/perangkat/pelayanan-kependudukan?permohonan=' || new.id::text
      );
    elsif new.prioritas is distinct from old.prioritas then
      perform private.emit_village_notification(
        new.desa_id, 'permohonan_prioritas_berubah', tg_table_name, new.id,
        pg_catalog.jsonb_build_object(
          'kode_permohonan', new.kode_permohonan,
          'nama_layanan', coalesce(v_service, 'Layanan desa'),
          'prioritas_lama', old.prioritas,
          'prioritas_baru', new.prioritas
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
        pg_catalog.jsonb_build_object(
          'status_lama', old.status_verifikasi,
          'status_baru', new.status_verifikasi
        ) || coalesce(v_identity, '{}'::jsonb),
        '/perangkat/pelayanan-kependudukan?tab=pengaitan'
      );
    end if;

  elsif tg_table_name = 'lampiran_permohonan' then
    select p.kode_permohonan, jl.nama_layanan, p.pemohon_penduduk_id
      into v_code, v_service, v_target
    from public.permohonan_layanan p
    left join public.jenis_layanan jl
      on jl.id = p.jenis_layanan_id
     and jl.desa_id = p.desa_id
    where p.id = new.permohonan_id
      and p.desa_id = new.desa_id;

    v_identity := private.notification_person_metadata(
      new.desa_id, v_target, new.permohonan_id
    );

    if tg_op = 'INSERT' then
      perform private.emit_village_notification(
        new.desa_id, 'lampiran_permohonan_baru', tg_table_name, new.id,
        pg_catalog.jsonb_build_object(
          'nama_file', new.nama_file,
          'kode_permohonan', coalesce(v_code, ''),
          'nama_layanan', coalesce(v_service, 'Layanan desa'),
          'status_verifikasi', new.status_verifikasi
        ) || coalesce(v_identity, '{}'::jsonb),
        '/perangkat/pelayanan-kependudukan?permohonan=' || new.permohonan_id::text
      );
    elsif new.status_verifikasi is distinct from old.status_verifikasi then
      if new.status_verifikasi = 'valid' then
        perform private.emit_village_notification(
          new.desa_id, 'lampiran_permohonan_valid', tg_table_name, new.id,
          pg_catalog.jsonb_build_object(
            'nama_file', new.nama_file,
            'kode_permohonan', coalesce(v_code, ''),
            'status_lama', old.status_verifikasi,
            'status_baru', new.status_verifikasi
          ) || coalesce(v_identity, '{}'::jsonb),
          '/perangkat/pelayanan-kependudukan?permohonan=' || new.permohonan_id::text
        );
      elsif new.status_verifikasi = 'tidak_valid' then
        perform private.emit_village_notification(
          new.desa_id, 'lampiran_permohonan_tidak_valid', tg_table_name, new.id,
          pg_catalog.jsonb_build_object(
            'nama_file', new.nama_file,
            'kode_permohonan', coalesce(v_code, ''),
            'catatan_verifikasi', coalesce(new.catatan_verifikasi, ''),
            'status_lama', old.status_verifikasi,
            'status_baru', new.status_verifikasi
          ) || coalesce(v_identity, '{}'::jsonb),
          '/perangkat/pelayanan-kependudukan?permohonan=' || new.permohonan_id::text
        );
      end if;
    end if;

  elsif tg_table_name = 'jawaban_formulir_permohonan' then
    if lower(pg_catalog.btrim(coalesce(new.nama_kolom, ''))) = 'tanggapan_pemohon'
      and new.nilai_jawaban is not null
      and new.nilai_jawaban not in ('null'::jsonb, '""'::jsonb, '{}'::jsonb)
      and (
        tg_op = 'INSERT'
        or new.nilai_jawaban is distinct from old.nilai_jawaban
      )
    then
      select p.kode_permohonan, jl.nama_layanan, p.pemohon_penduduk_id
        into v_code, v_service, v_target
      from public.permohonan_layanan p
      left join public.jenis_layanan jl
        on jl.id = p.jenis_layanan_id
       and jl.desa_id = p.desa_id
      where p.id = new.permohonan_id
        and p.desa_id = new.desa_id;

      v_identity := private.notification_person_metadata(
        new.desa_id, v_target, new.permohonan_id
      );
      v_response_text := case
        when pg_catalog.jsonb_typeof(new.nilai_jawaban) = 'string'
          then new.nilai_jawaban #>> '{}'
        else new.nilai_jawaban::text
      end;

      perform private.emit_village_notification(
        new.desa_id, 'tanggapan_revisi_pemohon', tg_table_name, new.id,
        pg_catalog.jsonb_build_object(
          'kode_permohonan', coalesce(v_code, ''),
          'nama_layanan', coalesce(v_service, 'Layanan desa'),
          'tanggapan', v_response_text
        ) || coalesce(v_identity, '{}'::jsonb),
        '/perangkat/pelayanan-kependudukan?permohonan=' || new.permohonan_id::text
      );
    end if;

  elsif tg_table_name = 'tindakan_persetujuan' then
    if new.tindakan <> 'catatan' then
      v_event := case new.tindakan
        when 'disetujui' then 'tindakan_permohonan_disetujui'
        when 'dikembalikan' then 'tindakan_permohonan_dikembalikan'
        when 'ditolak' then 'tindakan_permohonan_ditolak'
        when 'diteruskan' then 'tindakan_permohonan_diteruskan'
        else null
      end;

      if v_event is not null then
        select p.kode_permohonan, jl.nama_layanan, p.pemohon_penduduk_id
          into v_code, v_service, v_target
        from public.permohonan_layanan p
        left join public.jenis_layanan jl
          on jl.id = p.jenis_layanan_id
         and jl.desa_id = p.desa_id
        where p.id = new.permohonan_id
          and p.desa_id = new.desa_id;

        v_identity := private.notification_person_metadata(
          new.desa_id, v_target, new.permohonan_id
        );

        perform private.emit_village_notification(
          new.desa_id, v_event, tg_table_name, new.id,
          pg_catalog.jsonb_build_object(
            'kode_permohonan', coalesce(v_code, ''),
            'nama_layanan', coalesce(v_service, 'Layanan desa'),
            'tindakan', new.tindakan,
            'catatan', coalesce(new.catatan, '')
          ) || coalesce(v_identity, '{}'::jsonb),
          '/perangkat/pelayanan-kependudukan?permohonan=' || new.permohonan_id::text
        );
      end if;
    end if;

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
    elsif new.petugas_penanggung_jawab is distinct from old.petugas_penanggung_jawab
      and new.petugas_penanggung_jawab is not null then
      perform private.emit_village_notification(
        new.desa_id, 'pengaduan_ditugaskan', tg_table_name, new.id,
        pg_catalog.jsonb_build_object(
          'kode_pengaduan', new.kode_pengaduan,
          'kategori_pengaduan', new.kategori_pengaduan,
          'judul_pengaduan', new.judul_pengaduan,
          'status_baru', new.status_pengaduan
        ) || coalesce(v_identity, '{}'::jsonb),
        '/perangkat/pengaduan',
        new.petugas_penanggung_jawab
      );
    elsif new.status_pengaduan is distinct from old.status_pengaduan then
      perform private.emit_village_notification(
        new.desa_id, 'pengaduan_status_berubah', tg_table_name, new.id,
        pg_catalog.jsonb_build_object(
          'kode_pengaduan', new.kode_pengaduan,
          'status_lama', old.status_pengaduan,
          'status_baru', new.status_pengaduan
        ) || coalesce(v_identity, '{}'::jsonb),
        '/perangkat/pengaduan',
        new.petugas_penanggung_jawab
      );
    end if;

  elsif tg_table_name = 'disposisi_surat' then
    if tg_op = 'INSERT' then
      perform private.emit_village_notification(
        new.desa_id, 'disposisi_baru', tg_table_name, new.id,
        pg_catalog.jsonb_build_object(
          'instruksi', new.instruksi,
          'batas_waktu', coalesce(new.batas_waktu::text, ''),
          'status_baru', new.status
        ),
        '/perangkat/surat-arsip',
        new.kepada_pengguna_id
      );
    elsif new.kepada_pengguna_id is distinct from old.kepada_pengguna_id
       or new.status is distinct from old.status
       or new.batas_waktu is distinct from old.batas_waktu then
      perform private.emit_village_notification(
        new.desa_id, 'disposisi_diperbarui', tg_table_name, new.id,
        pg_catalog.jsonb_build_object(
          'instruksi', new.instruksi,
          'batas_waktu', coalesce(new.batas_waktu::text, ''),
          'status_lama', old.status,
          'status_baru', new.status,
          'penerima_berubah', new.kepada_pengguna_id is distinct from old.kepada_pengguna_id
        ),
        '/perangkat/surat-arsip',
        new.kepada_pengguna_id
      );
    end if;

  elsif tg_table_name = 'alur_penandatanganan_surat' then
    select s.nomor_surat, s.perihal, s.permohonan_id
      into v_code, v_subject, v_request_id
    from public.surat_terbit s
    where s.id = new.surat_terbit_id
      and s.desa_id = new.desa_id;

    v_identity := private.notification_person_metadata(
      new.desa_id, null, v_request_id
    );

    if tg_op = 'INSERT' then
      if new.status = 'diajukan' then
        perform private.emit_village_notification(
          new.desa_id, 'surat_diajukan_pemeriksaan', tg_table_name, new.id,
          pg_catalog.jsonb_build_object(
            'nomor_surat', coalesce(v_code, ''),
            'perihal', coalesce(v_subject, 'Naskah surat')
          ) || coalesce(v_identity, '{}'::jsonb),
          '/perangkat/penandatanganan?surat=' || new.surat_terbit_id::text
        );
      elsif new.status = 'siap_ditandatangani' then
        perform private.emit_village_notification(
          new.desa_id, 'surat_siap_ditandatangani', tg_table_name, new.id,
          pg_catalog.jsonb_build_object(
            'nomor_surat', coalesce(v_code, ''),
            'perihal', coalesce(v_subject, 'Naskah surat')
          ) || coalesce(v_identity, '{}'::jsonb),
          '/perangkat/penandatanganan?surat=' || new.surat_terbit_id::text,
          new.pejabat_penandatangan_id
        );
      elsif new.status in ('perlu_perbaikan','ditolak') then
        perform private.emit_village_notification(
          new.desa_id, 'surat_perlu_revisi', tg_table_name, new.id,
          pg_catalog.jsonb_build_object(
            'nomor_surat', coalesce(v_code, ''),
            'perihal', coalesce(v_subject, 'Naskah surat'),
            'catatan', coalesce(new.catatan_pemeriksaan, '')
          ) || coalesce(v_identity, '{}'::jsonb),
          '/perangkat/penandatanganan?surat=' || new.surat_terbit_id::text,
          new.diajukan_oleh
        );
      elsif new.status in ('ditandatangani_fisik','ditandatangani_elektronik') then
        perform private.emit_village_notification(
          new.desa_id, 'surat_selesai_ditandatangani', tg_table_name, new.id,
          pg_catalog.jsonb_build_object(
            'nomor_surat', coalesce(v_code, ''),
            'perihal', coalesce(v_subject, 'Naskah surat')
          ) || coalesce(v_identity, '{}'::jsonb),
          '/perangkat/penandatanganan?surat=' || new.surat_terbit_id::text,
          new.diajukan_oleh
        );
      end if;
    elsif new.pejabat_penandatangan_id is distinct from old.pejabat_penandatangan_id then
      perform private.emit_village_notification(
        new.desa_id, 'pejabat_penandatangan_diubah', tg_table_name, new.id,
        pg_catalog.jsonb_build_object(
          'nomor_surat', coalesce(v_code, ''),
          'perihal', coalesce(v_subject, 'Naskah surat'),
          'nama_penandatangan', coalesce((
            select p.nama_lengkap
            from public.pengguna p
            where p.id = new.pejabat_penandatangan_id
              and p.desa_id = new.desa_id
          ), 'Pejabat penandatangan'),
          'status_baru', new.status
        ) || coalesce(v_identity, '{}'::jsonb),
        '/perangkat/penandatanganan?surat=' || new.surat_terbit_id::text,
        new.pejabat_penandatangan_id
      );
    elsif new.status is distinct from old.status then
      if new.status = 'siap_ditandatangani' then
        perform private.emit_village_notification(
          new.desa_id, 'surat_siap_ditandatangani', tg_table_name, new.id,
          pg_catalog.jsonb_build_object(
            'nomor_surat', coalesce(v_code, ''),
            'perihal', coalesce(v_subject, 'Naskah surat')
          ) || coalesce(v_identity, '{}'::jsonb),
          '/perangkat/penandatanganan?surat=' || new.surat_terbit_id::text,
          new.pejabat_penandatangan_id
        );
      elsif new.status in ('perlu_perbaikan','ditolak') then
        perform private.emit_village_notification(
          new.desa_id, 'surat_perlu_revisi', tg_table_name, new.id,
          pg_catalog.jsonb_build_object(
            'nomor_surat', coalesce(v_code, ''),
            'perihal', coalesce(v_subject, 'Naskah surat'),
            'catatan', coalesce(new.catatan_pemeriksaan, '')
          ) || coalesce(v_identity, '{}'::jsonb),
          '/perangkat/penandatanganan?surat=' || new.surat_terbit_id::text,
          new.diajukan_oleh
        );
      elsif new.status in ('ditandatangani_fisik','ditandatangani_elektronik') then
        perform private.emit_village_notification(
          new.desa_id, 'surat_selesai_ditandatangani', tg_table_name, new.id,
          pg_catalog.jsonb_build_object(
            'nomor_surat', coalesce(v_code, ''),
            'perihal', coalesce(v_subject, 'Naskah surat')
          ) || coalesce(v_identity, '{}'::jsonb),
          '/perangkat/penandatanganan?surat=' || new.surat_terbit_id::text,
          new.diajukan_oleh
        );
      end if;
    end if;

  elsif tg_table_name = 'surat_terbit' then
    if tg_op = 'INSERT'
      and new.status_tanda_tangan = 'belum_ditandatangani'
      and not exists (
        select 1
        from public.alur_penandatanganan_surat a
        where a.desa_id = new.desa_id
          and a.surat_terbit_id = new.id
      )
    then
      v_identity := private.notification_person_metadata(
        new.desa_id, null, new.permohonan_id
      );

      perform private.emit_village_notification(
        new.desa_id, 'surat_terbit_tanpa_alur_ttd', tg_table_name, new.id,
        coalesce(v_identity, '{}'::jsonb) || pg_catalog.jsonb_build_object(
          'nomor_surat', coalesce(new.nomor_surat, ''),
          'perihal', coalesce(new.perihal, ''),
          'nama_penduduk', coalesce(
            nullif(new.nama_penerima, ''),
            nullif(v_identity->>'nama_penduduk', ''),
            'Pemohon'
          )
        ),
        '/perangkat/penandatanganan?surat=' || new.id::text
      );
    end if;

  elsif tg_table_name = 'permohonan_informasi_publik' then
    if tg_op = 'INSERT' then
      perform private.emit_village_notification(
        new.desa_id, 'informasi_publik_baru', tg_table_name, new.id,
        pg_catalog.jsonb_build_object(
          'kode_permohonan', new.kode_permohonan,
          'nama_pemohon', new.nama_pemohon,
          'rincian_informasi', new.rincian_informasi,
          'batas_jawaban', coalesce(new.batas_jawaban::text, ''),
          'status_baru', new.status_permohonan
        ),
        '/perangkat/informasi-publik'
      );
    elsif new.petugas_id is distinct from old.petugas_id and new.petugas_id is not null then
      perform private.emit_village_notification(
        new.desa_id, 'informasi_publik_ditugaskan', tg_table_name, new.id,
        pg_catalog.jsonb_build_object(
          'kode_permohonan', new.kode_permohonan,
          'nama_pemohon', new.nama_pemohon,
          'rincian_informasi', new.rincian_informasi,
          'status_baru', new.status_permohonan
        ),
        '/perangkat/informasi-publik',
        new.petugas_id
      );
    elsif new.status_permohonan is distinct from old.status_permohonan then
      perform private.emit_village_notification(
        new.desa_id, 'informasi_publik_status_berubah', tg_table_name, new.id,
        pg_catalog.jsonb_build_object(
          'kode_permohonan', new.kode_permohonan,
          'nama_pemohon', new.nama_pemohon,
          'status_lama', old.status_permohonan,
          'status_baru', new.status_permohonan
        ),
        '/perangkat/informasi-publik',
        new.petugas_id
      );
    end if;

  elsif tg_table_name = 'usulan_masyarakat' then
    v_identity := private.notification_person_metadata(
      new.desa_id, new.penduduk_id, null
    );

    if tg_op = 'INSERT' then
      perform private.emit_village_notification(
        new.desa_id, 'usulan_masyarakat_baru', tg_table_name, new.id,
        pg_catalog.jsonb_build_object(
          'kode_usulan', new.kode_usulan,
          'judul_usulan', new.judul_usulan,
          'kategori_usulan', new.kategori_usulan,
          'status_baru', new.status_usulan,
          'lokasi_usulan', coalesce(new.lokasi_usulan, '')
        ) || coalesce(v_identity, '{}'::jsonb),
        '/perangkat/pembangunan'
      );
    elsif new.diproses_oleh is distinct from old.diproses_oleh and new.diproses_oleh is not null then
      perform private.emit_village_notification(
        new.desa_id, 'usulan_masyarakat_ditugaskan', tg_table_name, new.id,
        pg_catalog.jsonb_build_object(
          'kode_usulan', new.kode_usulan,
          'judul_usulan', new.judul_usulan,
          'kategori_usulan', new.kategori_usulan,
          'status_baru', new.status_usulan
        ) || coalesce(v_identity, '{}'::jsonb),
        '/perangkat/pembangunan',
        new.diproses_oleh
      );
    elsif new.status_usulan is distinct from old.status_usulan then
      perform private.emit_village_notification(
        new.desa_id, 'usulan_masyarakat_status_berubah', tg_table_name, new.id,
        pg_catalog.jsonb_build_object(
          'kode_usulan', new.kode_usulan,
          'judul_usulan', new.judul_usulan,
          'status_lama', old.status_usulan,
          'status_baru', new.status_usulan,
          'catatan_tindak_lanjut', coalesce(new.catatan_tindak_lanjut, '')
        ) || coalesce(v_identity, '{}'::jsonb),
        '/perangkat/pembangunan',
        new.diproses_oleh
      );
    end if;

  elsif tg_table_name = 'peristiwa_kependudukan' then
    v_identity := private.notification_person_metadata(
      new.desa_id, new.penduduk_id, null
    );

    if tg_op = 'INSERT' then
      perform private.emit_village_notification(
        new.desa_id, 'peristiwa_kependudukan_baru', tg_table_name, new.id,
        pg_catalog.jsonb_build_object(
          'jenis_peristiwa', new.jenis_peristiwa,
          'tanggal_peristiwa', new.tanggal_peristiwa::text,
          'nomor_dokumen', coalesce(new.nomor_dokumen, ''),
          'status_baru', new.status_verifikasi
        ) || coalesce(v_identity, '{}'::jsonb),
        '/perangkat/kependudukan'
      );
    elsif new.status_verifikasi is distinct from old.status_verifikasi then
      perform private.emit_village_notification(
        new.desa_id, 'peristiwa_kependudukan_status_berubah', tg_table_name, new.id,
        pg_catalog.jsonb_build_object(
          'jenis_peristiwa', new.jenis_peristiwa,
          'status_lama', old.status_verifikasi,
          'status_baru', new.status_verifikasi
        ) || coalesce(v_identity, '{}'::jsonb),
        '/perangkat/kependudukan'
      );
    end if;

  elsif tg_table_name = 'surat_masuk' then
    if tg_op = 'INSERT' then
      perform private.emit_village_notification(
        new.desa_id, 'surat_masuk_baru', tg_table_name, new.id,
        pg_catalog.jsonb_build_object(
          'pengirim', new.pengirim,
          'perihal', new.perihal,
          'nomor_agenda', coalesce(new.nomor_agenda, '')
        ),
        '/perangkat/surat-arsip'
      );
    end if;

  elsif tg_table_name = 'surat_keluar' then
    if tg_op = 'INSERT' then
      perform private.emit_village_notification(
        new.desa_id, 'surat_keluar_baru', tg_table_name, new.id,
        pg_catalog.jsonb_build_object(
          'perihal', new.perihal,
          'nomor_surat', coalesce(new.nomor_surat, '')
        ),
        '/perangkat/surat-arsip'
      );
    end if;

  elsif tg_table_name = 'pengguna' then
    if tg_op = 'INSERT' and new.status_akun = 'menunggu_verifikasi' then
      perform private.emit_village_notification(
        new.desa_id, 'akun_perangkat_baru', tg_table_name, new.id,
        pg_catalog.jsonb_build_object('nama_pengguna', new.nama_lengkap),
        '/perangkat/hak-akses'
      );
    end if;
  end if;

  return new;
end;
$function$;


-- Perluas event update yang sebelumnya hanya mengawasi satu kolom.
drop trigger if exists trg_notify_permohonan_status on public.permohonan_layanan;
create trigger trg_notify_permohonan_status
after update of status_permohonan, prioritas
on public.permohonan_layanan
for each row
execute function private.notification_activity_dispatcher();

drop trigger if exists trg_notify_pengaduan_update on public.pengaduan_masyarakat;
create trigger trg_notify_pengaduan_update
after update of status_pengaduan, petugas_penanggung_jawab
on public.pengaduan_masyarakat
for each row
execute function private.notification_activity_dispatcher();

drop trigger if exists trg_notify_disposisi_update on public.disposisi_surat;
create trigger trg_notify_disposisi_update
after update of kepada_pengguna_id, status, batas_waktu
on public.disposisi_surat
for each row
execute function private.notification_activity_dispatcher();

drop trigger if exists trg_notify_signing_update on public.alur_penandatanganan_surat;
create trigger trg_notify_signing_update
after update of status, pejabat_penandatangan_id
on public.alur_penandatanganan_surat
for each row
execute function private.notification_activity_dispatcher();


-- Lampiran: dokumen masuk serta hasil pemeriksaan petugas.
drop trigger if exists trg_notify_lampiran_permohonan_insert on public.lampiran_permohonan;
create trigger trg_notify_lampiran_permohonan_insert
after insert on public.lampiran_permohonan
for each row
execute function private.notification_activity_dispatcher();

drop trigger if exists trg_notify_lampiran_permohonan_update on public.lampiran_permohonan;
create trigger trg_notify_lampiran_permohonan_update
after update of status_verifikasi
on public.lampiran_permohonan
for each row
execute function private.notification_activity_dispatcher();


-- Tanggapan warga: hanya kolom tanggapan_pemohon, bukan snapshot data formulir umum.
drop trigger if exists trg_notify_tanggapan_revisi_pemohon on public.jawaban_formulir_permohonan;
create trigger trg_notify_tanggapan_revisi_pemohon
after insert or update of nama_kolom, nilai_jawaban
on public.jawaban_formulir_permohonan
for each row
execute function private.notification_activity_dispatcher();


-- Tindakan keputusan penting saja; catatan internal tidak menghasilkan notifikasi.
drop trigger if exists trg_notify_tindakan_persetujuan on public.tindakan_persetujuan;
create trigger trg_notify_tindakan_persetujuan
after insert on public.tindakan_persetujuan
for each row
execute function private.notification_activity_dispatcher();


-- Modul informasi publik.
drop trigger if exists trg_notify_informasi_publik_insert on public.permohonan_informasi_publik;
create trigger trg_notify_informasi_publik_insert
after insert on public.permohonan_informasi_publik
for each row
execute function private.notification_activity_dispatcher();

drop trigger if exists trg_notify_informasi_publik_update on public.permohonan_informasi_publik;
create trigger trg_notify_informasi_publik_update
after update of status_permohonan, petugas_id
on public.permohonan_informasi_publik
for each row
execute function private.notification_activity_dispatcher();


-- Usulan masyarakat.
drop trigger if exists trg_notify_usulan_masyarakat_insert on public.usulan_masyarakat;
create trigger trg_notify_usulan_masyarakat_insert
after insert on public.usulan_masyarakat
for each row
execute function private.notification_activity_dispatcher();

drop trigger if exists trg_notify_usulan_masyarakat_update on public.usulan_masyarakat;
create trigger trg_notify_usulan_masyarakat_update
after update of status_usulan, diproses_oleh
on public.usulan_masyarakat
for each row
execute function private.notification_activity_dispatcher();


-- Peristiwa kependudukan.
drop trigger if exists trg_notify_peristiwa_kependudukan_insert on public.peristiwa_kependudukan;
create trigger trg_notify_peristiwa_kependudukan_insert
after insert on public.peristiwa_kependudukan
for each row
execute function private.notification_activity_dispatcher();

drop trigger if exists trg_notify_peristiwa_kependudukan_update on public.peristiwa_kependudukan;
create trigger trg_notify_peristiwa_kependudukan_update
after update of status_verifikasi
on public.peristiwa_kependudukan
for each row
execute function private.notification_activity_dispatcher();


-- Periksa surat terbit di akhir transaksi agar alur yang dibuat pada transaksi yang sama tidak dianggap hilang.
drop trigger if exists trg_notify_surat_terbit_orphan_signing on public.surat_terbit;
create constraint trigger trg_notify_surat_terbit_orphan_signing
after insert on public.surat_terbit
deferrable initially deferred
for each row
execute function private.notification_activity_dispatcher();


-- Backfill notifikasi untuk surat lama yang masih belum ditandatangani dan tidak memiliki alur.
do $backfill$
declare
  r record;
  v_identity jsonb;
begin
  for r in
    select s.id, s.desa_id, s.permohonan_id, s.nomor_surat,
           s.perihal, s.nama_penerima
    from public.surat_terbit s
    where s.status_tanda_tangan = 'belum_ditandatangani'
      and not exists (
        select 1
        from public.alur_penandatanganan_surat a
        where a.desa_id = s.desa_id
          and a.surat_terbit_id = s.id
      )
  loop
    v_identity := private.notification_person_metadata(
      r.desa_id, null, r.permohonan_id
    );

    perform private.emit_village_notification(
      r.desa_id, 'surat_terbit_tanpa_alur_ttd', 'surat_terbit', r.id,
      coalesce(v_identity, '{}'::jsonb) || pg_catalog.jsonb_build_object(
        'nomor_surat', coalesce(r.nomor_surat, ''),
        'perihal', coalesce(r.perihal, ''),
        'nama_penduduk', coalesce(
          nullif(r.nama_penerima, ''),
          nullif(v_identity->>'nama_penduduk', ''),
          'Pemohon'
        )
      ),
      '/perangkat/penandatanganan?surat=' || r.id::text
    );
  end loop;
end;
$backfill$;


-- Tambahkan tabel aktivitas yang dipakai dashboard ke publikasi Realtime.
do $realtime$
declare
  v_table text;
begin
  if exists (
    select 1 from pg_catalog.pg_publication
    where pubname = 'supabase_realtime'
  ) then
    foreach v_table in array array[
      'lampiran_permohonan',
      'jawaban_formulir_permohonan',
      'tindakan_persetujuan',
      'surat_terbit',
      'permohonan_informasi_publik',
      'usulan_masyarakat',
      'peristiwa_kependudukan'
    ]
    loop
      if not exists (
        select 1
        from pg_catalog.pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = v_table
      ) then
        execute pg_catalog.format(
          'alter publication supabase_realtime add table public.%I',
          v_table
        );
      end if;
    end loop;
  end if;
end;
$realtime$;
