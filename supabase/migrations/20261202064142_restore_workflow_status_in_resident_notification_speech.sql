begin;

create or replace function private.notification_status_spoken(p_status text)
returns text
language sql
immutable
set search_path = ''
as $function$
  select case lower(coalesce(nullif(pg_catalog.btrim(p_status), ''), ''))
    when 'diajukan' then 'diajukan'
    when 'menunggu_persetujuan' then 'menunggu persetujuan'
    when 'disetujui' then 'disetujui'
    when 'dikembalikan' then 'dikembalikan untuk perbaikan'
    when 'ditolak' then 'ditolak'
    when 'diteruskan' then 'diteruskan ke tahap berikutnya'
    when 'diproses' then 'sedang diproses'
    when 'sedang_diproses' then 'sedang diproses'
    when 'selesai' then 'selesai'
    when 'dibatalkan' then 'dibatalkan'
    when 'menunggu_verifikasi' then 'menunggu verifikasi'
    when 'valid' then 'valid'
    when 'tidak_valid' then 'tidak valid dan perlu diperbaiki'
    when 'siap_ditandatangani' then 'siap ditandatangani'
    when 'perlu_perbaikan' then 'perlu perbaikan'
    when 'ditandatangani_fisik' then 'telah ditandatangani secara fisik'
    when 'ditandatangani_elektronik' then 'telah ditandatangani secara elektronik'
    else pg_catalog.replace(lower(coalesce(p_status, '')), '_', ' ')
  end;
$function$;

revoke all on function private.notification_status_spoken(text)
  from public, anon, authenticated;

-- Only the spoken TTS token is humanized. The written notification still keeps
-- its original status value and reference details.
do $emit_patch$
declare
  v_definition text;
  v_anchor text := $anchor$v_suara := pg_catalog.replace(v_suara, '{{' || v_item.key || '}}', coalesce(v_item.value, ''));$anchor$;
  v_replacement text := $replacement$v_spoken_value := case
      when v_item.key = 'status_baru'
        then private.notification_status_spoken(v_item.value)
      else coalesce(v_item.value, '')
    end;
    v_suara := pg_catalog.replace(v_suara, '{{' || v_item.key || '}}', v_spoken_value);$replacement$;
  v_count integer;
begin
  v_definition := pg_catalog.pg_get_functiondef(
    'private.emit_village_notification(uuid,text,text,uuid,jsonb,text,uuid)'::pg_catalog.regprocedure
  );
  v_count := (
    pg_catalog.length(v_definition)
    - pg_catalog.length(pg_catalog.replace(v_definition, v_anchor, ''))
  ) / pg_catalog.length(v_anchor);

  if v_count <> 1 then
    raise exception 'Anchor penggantian token TTS harus ditemukan tepat satu kali; ditemukan %.', v_count;
  end if;

  v_definition := pg_catalog.replace(v_definition, v_anchor, v_replacement);
  if pg_catalog.strpos(v_definition, 'notification_status_spoken(v_item.value)') = 0 then
    raise exception 'Validasi humanisasi status TTS gagal.';
  end if;

  execute v_definition;
end;
$emit_patch$;

update public.konfigurasi_notifikasi as c
set template_suara = v.template_suara
from (values
  ('permohonan_baru',
   'Permohonan baru untuk layanan {{nama_layanan}} dari {{nama_lengkap}}, alamat {{alamat_sampai_desa}}. Pengajuan telah diterima dan menunggu pemeriksaan.'),
  ('permohonan_menunggu_persetujuan',
   'Permohonan layanan {{nama_layanan}} dari {{nama_lengkap}}, alamat {{alamat_sampai_desa}}, sekarang menunggu persetujuan Kepala Desa.'),
  ('permohonan_prioritas_berubah',
   'Prioritas permohonan layanan {{nama_layanan}} atas nama {{nama_lengkap}}, alamat {{alamat_sampai_desa}}, diperbarui menjadi {{prioritas_baru}}. Mohon sesuaikan penanganannya.'),
  ('permohonan_status_berubah',
   'Status permohonan layanan {{nama_layanan}} atas nama {{nama_lengkap}}, alamat {{alamat_sampai_desa}}, sekarang {{status_baru}}.'),
  ('tindakan_permohonan_disetujui',
   'Tahap permohonan layanan {{nama_layanan}} atas nama {{nama_lengkap}}, alamat {{alamat_sampai_desa}}, telah disetujui dan diteruskan ke proses berikutnya.'),
  ('tindakan_permohonan_dikembalikan',
   'Permohonan layanan {{nama_layanan}} atas nama {{nama_lengkap}}, alamat {{alamat_sampai_desa}}, dikembalikan untuk dilengkapi atau diperbaiki. Silakan periksa catatan petugas.'),
  ('tindakan_permohonan_ditolak',
   'Permohonan layanan {{nama_layanan}} atas nama {{nama_lengkap}}, alamat {{alamat_sampai_desa}}, ditolak pada tahap pemeriksaan. Silakan periksa catatan keputusan.'),
  ('tindakan_permohonan_diteruskan',
   'Permohonan layanan {{nama_layanan}} atas nama {{nama_lengkap}}, alamat {{alamat_sampai_desa}}, diteruskan ke tahapan pelayanan berikutnya.'),
  ('lampiran_permohonan_baru',
   'Dokumen pendukung untuk layanan {{nama_layanan}} atas nama {{nama_lengkap}}, alamat {{alamat_sampai_desa}}, telah diterima dan menunggu pemeriksaan.'),
  ('lampiran_permohonan_valid',
   'Dokumen pendukung untuk layanan atas nama {{nama_lengkap}}, alamat {{alamat_sampai_desa}}, telah diperiksa dan dinyatakan valid.'),
  ('lampiran_permohonan_tidak_valid',
   'Dokumen pendukung untuk layanan atas nama {{nama_lengkap}}, alamat {{alamat_sampai_desa}}, belum valid dan perlu diperbaiki. Silakan periksa catatan verifikasi.'),
  ('tanggapan_revisi_pemohon',
   'Pemohon {{nama_lengkap}}, alamat {{alamat_sampai_desa}}, telah mengirim tanggapan atas permintaan perbaikan layanan {{nama_layanan}}. Silakan periksa kembali permohonannya.'),
  ('pengaitan_akun_baru',
   'Permintaan pengaitan akun milik {{nama_lengkap}}, alamat {{alamat_sampai_desa}}, telah diterima dan menunggu verifikasi petugas.'),
  ('pengaitan_akun_status_berubah',
   'Status pengaitan akun milik {{nama_lengkap}}, alamat {{alamat_sampai_desa}}, sekarang {{status_baru}}.'),
  ('peristiwa_kependudukan_baru',
   'Peristiwa kependudukan {{jenis_peristiwa}} untuk {{nama_lengkap}}, alamat {{alamat_sampai_desa}}, telah dicatat dan menunggu verifikasi.'),
  ('peristiwa_kependudukan_status_berubah',
   'Verifikasi peristiwa kependudukan {{jenis_peristiwa}} untuk {{nama_lengkap}}, alamat {{alamat_sampai_desa}}, sekarang {{status_baru}}.'),
  ('pengaduan_baru',
   'Pengaduan masyarakat kategori {{kategori_pengaduan}} dari {{nama_lengkap}}, alamat {{alamat_sampai_desa}}, telah diterima dan menunggu tindak lanjut.'),
  ('pengaduan_ditugaskan',
   'Pengaduan masyarakat dari {{nama_lengkap}}, alamat {{alamat_sampai_desa}}, telah ditugaskan kepada petugas untuk ditindaklanjuti.'),
  ('pengaduan_status_berubah',
   'Status pengaduan masyarakat dari {{nama_lengkap}}, alamat {{alamat_sampai_desa}}, sekarang {{status_baru}}.'),
  ('usulan_masyarakat_baru',
   'Usulan masyarakat {{judul_usulan}} dari {{nama_lengkap}}, alamat {{alamat_sampai_desa}}, telah diterima dan menunggu penelaahan.'),
  ('usulan_masyarakat_ditugaskan',
   'Usulan masyarakat {{judul_usulan}} dari {{nama_lengkap}}, alamat {{alamat_sampai_desa}}, telah ditugaskan kepada petugas untuk ditindaklanjuti.'),
  ('usulan_masyarakat_status_berubah',
   'Status usulan masyarakat {{judul_usulan}} dari {{nama_lengkap}}, alamat {{alamat_sampai_desa}}, sekarang {{status_baru}}.'),
  ('draft_surat_baru',
   'Draft surat untuk {{nama_lengkap}}, alamat {{alamat_sampai_desa}}, telah dibuat dan menunggu pemeriksaan awal.'),
  ('surat_diajukan_pemeriksaan',
   'Surat untuk {{nama_lengkap}}, alamat {{alamat_sampai_desa}}, telah diajukan dan sekarang menunggu pemeriksaan naskah.'),
  ('surat_siap_ditandatangani',
   'Surat untuk {{nama_lengkap}}, alamat {{alamat_sampai_desa}}, telah selesai diperiksa dan siap ditandatangani oleh pejabat terkait.'),
  ('surat_perlu_revisi',
   'Status surat untuk {{nama_lengkap}}, alamat {{alamat_sampai_desa}}, sekarang {{status_baru}}. Proses tanda tangan belum dapat dilanjutkan; periksa catatan koreksi.'),
  ('surat_selesai_ditandatangani',
   'Surat untuk {{nama_lengkap}}, alamat {{alamat_sampai_desa}}, telah ditandatangani. Proses penandatanganan selesai.'),
  ('surat_terbit_tanpa_alur_ttd',
   'Surat untuk {{nama_lengkap}}, alamat {{alamat_sampai_desa}}, belum memiliki alur penandatanganan. Proses berikutnya adalah membuat alur dan menetapkan pejabat penandatangan.'),
  ('pejabat_penandatangan_diubah',
   'Surat untuk {{nama_lengkap}}, alamat {{alamat_sampai_desa}}, sekarang ditugaskan kepada {{nama_penandatangan}} sebagai pejabat penandatangan. Proses berikutnya menunggu pemeriksaan dan tanda tangan.')
) as v(kode_event,template_suara)
where c.kode_event = v.kode_event
  and c.aktif = true;

create or replace function private.notify_signing_roles_for_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_event text;
  v_nomor_surat text;
  v_perihal text;
  v_permohonan_id uuid;
  v_identity jsonb;
begin
  if tg_op <> 'UPDATE' or new.status is not distinct from old.status then
    return new;
  end if;

  v_event := case
    when new.status = 'siap_ditandatangani' then 'surat_siap_ditandatangani'
    when new.status in ('perlu_perbaikan', 'ditolak') then 'surat_perlu_revisi'
    when new.status in ('ditandatangani_fisik', 'ditandatangani_elektronik') then 'surat_selesai_ditandatangani'
    else null
  end;

  if v_event is null then
    return new;
  end if;

  select s.nomor_surat, s.perihal, s.permohonan_id
    into v_nomor_surat, v_perihal, v_permohonan_id
  from public.surat_terbit s
  where s.id = new.surat_terbit_id
    and s.desa_id = new.desa_id;

  v_identity := private.notification_person_metadata(
    new.desa_id, null, v_permohonan_id
  );

  perform private.emit_village_notification(
    new.desa_id,
    v_event,
    'alur_penandatanganan_surat',
    new.id,
    coalesce(v_identity, '{}'::jsonb) || pg_catalog.jsonb_build_object(
      'nomor_surat', coalesce(v_nomor_surat, ''),
      'perihal', coalesce(v_perihal, 'Naskah surat'),
      'catatan', coalesce(new.catatan_pemeriksaan, ''),
      'status_baru', new.status
    ),
    '/perangkat/penandatanganan?surat=' || new.surat_terbit_id::text
  );

  return new;
end;
$function$;

revoke all on function private.notify_signing_roles_for_status()
  from public, anon, authenticated;

-- Include the signing status in both the initial and subsequent signing
-- notification payloads so the TTS can state the actual process outcome.
do $dispatcher_patch$
declare
  v_definition text;
  v_anchor text := $anchor$            'catatan', coalesce(new.catatan_pemeriksaan, '')$anchor$;
  v_replacement text := $replacement$            'catatan', coalesce(new.catatan_pemeriksaan, ''),
            'status_baru', new.status$replacement$;
  v_count integer;
begin
  v_definition := pg_catalog.pg_get_functiondef(
    'private.notification_activity_dispatcher()'::pg_catalog.regprocedure
  );

  v_count := (
    pg_catalog.length(v_definition)
    - pg_catalog.length(pg_catalog.replace(v_definition, v_anchor, ''))
  ) / pg_catalog.length(v_anchor);

  if v_count <> 2 then
    raise exception 'Anchor status penandatanganan harus ditemukan dua kali; ditemukan %.', v_count;
  end if;

  v_definition := pg_catalog.replace(v_definition, v_anchor, v_replacement);
  if pg_catalog.strpos(v_definition, '''status_baru'', new.status') = 0 then
    raise exception 'Validasi status penandatanganan pada dispatcher gagal.';
  end if;

  execute v_definition;
end;
$dispatcher_patch$;

notify pgrst, 'reload schema';

commit;
