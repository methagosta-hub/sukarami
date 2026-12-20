-- Notification Center, live dashboard refresh, and browser TTS.
-- Existing notifikasi table is extended; no existing notifications are deleted.

alter table public.notifikasi
  add column if not exists kode_event text,
  add column if not exists sumber_tabel text,
  add column if not exists sumber_id uuid,
  add column if not exists kunci_deduplikasi text;

create unique index if not exists notifikasi_kunci_deduplikasi_uidx
  on public.notifikasi (kunci_deduplikasi)
  where kunci_deduplikasi is not null;

create table if not exists public.konfigurasi_notifikasi (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  kode_event text not null,
  nama_event text not null,
  deskripsi text not null default '',
  kategori text not null default 'informasi',
  aktif boolean not null default true,
  tampilkan_dashboard boolean not null default true,
  suara_aktif boolean not null default true,
  prioritas text not null default 'normal'
    check (prioritas in ('normal','penting','mendesak')),
  target_role_codes text[] not null default array[]::text[],
  template_judul text not null,
  template_pesan text not null,
  template_suara text not null,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  unique (desa_id, kode_event)
);

create index if not exists konfigurasi_notifikasi_desa_idx
  on public.konfigurasi_notifikasi(desa_id, aktif);

alter table public.konfigurasi_notifikasi enable row level security;

grant select, insert, update, delete
  on public.konfigurasi_notifikasi to authenticated;

drop policy if exists konfigurasi_notifikasi_admin_select
  on public.konfigurasi_notifikasi;
create policy konfigurasi_notifikasi_admin_select
  on public.konfigurasi_notifikasi
  for select to authenticated
  using (private.has_active_village_role(
    desa_id, array['administrator_platform']::text[]
  ));

drop policy if exists konfigurasi_notifikasi_admin_insert
  on public.konfigurasi_notifikasi;
create policy konfigurasi_notifikasi_admin_insert
  on public.konfigurasi_notifikasi
  for insert to authenticated
  with check (private.has_active_village_role(
    desa_id, array['administrator_platform']::text[]
  ));

drop policy if exists konfigurasi_notifikasi_admin_update
  on public.konfigurasi_notifikasi;
create policy konfigurasi_notifikasi_admin_update
  on public.konfigurasi_notifikasi
  for update to authenticated
  using (private.has_active_village_role(
    desa_id, array['administrator_platform']::text[]
  ))
  with check (private.has_active_village_role(
    desa_id, array['administrator_platform']::text[]
  ));

drop policy if exists konfigurasi_notifikasi_admin_delete
  on public.konfigurasi_notifikasi;
create policy konfigurasi_notifikasi_admin_delete
  on public.konfigurasi_notifikasi
  for delete to authenticated
  using (private.has_active_village_role(
    desa_id, array['administrator_platform']::text[]
  ));

-- A user can read and mark only their own notifications.
alter table public.notifikasi enable row level security;
grant select on public.notifikasi to authenticated;
grant update (dibaca, dibaca_pada) on public.notifikasi to authenticated;
revoke insert, delete on public.notifikasi from anon, authenticated;

drop policy if exists notifikasi_baca_milik_sendiri
  on public.notifikasi;
create policy notifikasi_baca_milik_sendiri
  on public.notifikasi
  for select to authenticated
  using (
    auth_user_id = (select auth.uid())
    and exists (
      select 1
      from public.pengguna p
      where p.id = notifikasi.pengguna_id
        and p.auth_user_id = (select auth.uid())
        and p.desa_id = notifikasi.desa_id
        and p.status_akun = 'aktif'
    )
  );

drop policy if exists notifikasi_tandai_milik_sendiri
  on public.notifikasi;
create policy notifikasi_tandai_milik_sendiri
  on public.notifikasi
  for update to authenticated
  using (
    auth_user_id = (select auth.uid())
    and exists (
      select 1 from public.pengguna p
      where p.id = notifikasi.pengguna_id
        and p.auth_user_id = (select auth.uid())
        and p.desa_id = notifikasi.desa_id
        and p.status_akun = 'aktif'
    )
  )
  with check (
    auth_user_id = (select auth.uid())
    and exists (
      select 1 from public.pengguna p
      where p.id = notifikasi.pengguna_id
        and p.auth_user_id = (select auth.uid())
        and p.desa_id = notifikasi.desa_id
        and p.status_akun = 'aktif'
    )
  );

-- Seed configurable event types for each village without overwriting admin edits.
insert into public.konfigurasi_notifikasi (
  desa_id, kode_event, nama_event, deskripsi, kategori, prioritas,
  target_role_codes, template_judul, template_pesan, template_suara
)
select d.id, seed.kode_event, seed.nama_event, seed.deskripsi, seed.kategori,
       seed.prioritas, seed.target_role_codes, seed.template_judul,
       seed.template_pesan, seed.template_suara
from public.desa d
cross join (values
  (
    'permohonan_baru',
    'Permohonan pelayanan baru',
    'Warga mengirim permohonan pelayanan dari portal masyarakat.',
    'pelayanan', 'penting',
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan']::text[],
    'Permohonan baru masuk',
    'Permohonan {{kode_permohonan}} untuk layanan {{nama_layanan}} telah masuk.',
    'Perhatian. Permohonan pelayanan baru telah masuk. Kode {{kode_permohonan}}. Silakan periksa antrean pelayanan.'
  ),
  (
    'permohonan_menunggu_persetujuan',
    'Permohonan menunggu persetujuan',
    'Permohonan sudah melewati pemeriksaan dan memerlukan keputusan pejabat.',
    'pelayanan', 'mendesak',
    array['administrator_platform','kepala_desa','sekretaris_desa']::text[],
    'Menunggu keputusan',
    'Permohonan {{kode_permohonan}} membutuhkan keputusan.',
    'Ada permohonan masyarakat yang menunggu keputusan. Kode {{kode_permohonan}}. Silakan buka Pusat Persetujuan.'
  ),
  (
    'permohonan_status_berubah',
    'Status permohonan berubah',
    'Status proses pelayanan berubah.',
    'pelayanan', 'normal',
    array['administrator_platform','kepala_desa','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan']::text[],
    'Pembaruan permohonan',
    'Status permohonan {{kode_permohonan}} berubah menjadi {{status_baru}}.',
    'Pembaruan permohonan. Kode {{kode_permohonan}} sekarang berstatus {{status_baru}}.'
  ),
  (
    'pengaitan_akun_baru',
    'Pengaitan akun masyarakat',
    'Warga mengajukan pengaitan akun portal ke data penduduk.',
    'akun', 'normal',
    array['administrator_platform','operator_desa','petugas_pelayanan']::text[],
    'Pengaitan akun menunggu verifikasi',
    'Ada permintaan pengaitan akun penduduk yang perlu diverifikasi.',
    'Ada permintaan pengaitan akun masyarakat yang menunggu verifikasi. Silakan periksa data pengaitan.'
  ),
  (
    'pengaitan_akun_status_berubah',
    'Status pengaitan akun berubah',
    'Permintaan pengaitan akun disetujui, ditolak, atau dicabut.',
    'akun', 'normal',
    array['administrator_platform','operator_desa']::text[],
    'Pembaruan pengaitan akun',
    'Status pengaitan akun masyarakat berubah menjadi {{status_baru}}.',
    'Status pengaitan akun masyarakat berubah menjadi {{status_baru}}.'
  ),
  (
    'pengaduan_baru',
    'Pengaduan masyarakat baru',
    'Pengaduan baru diterima melalui portal masyarakat.',
    'pengaduan', 'penting',
    array['administrator_platform','kepala_desa','sekretaris_desa','kasi_kesejahteraan']::text[],
    'Pengaduan baru diterima',
    'Pengaduan {{kode_pengaduan}} dengan kategori {{kategori_pengaduan}} telah diterima.',
    'Perhatian. Pengaduan masyarakat baru telah diterima. Kode {{kode_pengaduan}}. Silakan periksa dan tetapkan tindak lanjut.'
  ),
  (
    'pengaduan_status_berubah',
    'Status pengaduan berubah',
    'Pengaduan ditugaskan atau status tindak lanjutnya berubah.',
    'pengaduan', 'normal',
    array['administrator_platform','kepala_desa','sekretaris_desa','kasi_kesejahteraan']::text[],
    'Pembaruan pengaduan',
    'Status pengaduan {{kode_pengaduan}} berubah menjadi {{status_baru}}.',
    'Pembaruan pengaduan masyarakat. Kode {{kode_pengaduan}}. Status {{status_baru}}.'
  ),
  (
    'surat_diajukan_pemeriksaan',
    'Surat diajukan untuk pemeriksaan',
    'Naskah surat masuk ke antrean pemeriksaan Sekretaris Desa atau Kasi Pemerintahan.',
    'persuratan', 'penting',
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan']::text[],
    'Surat menunggu pemeriksaan',
    'Surat {{nomor_surat}} dengan perihal {{perihal}} menunggu pemeriksaan.',
    'Ada surat baru yang menunggu pemeriksaan. {{perihal}}. Silakan buka Pusat Persetujuan.'
  ),
  (
    'surat_siap_ditandatangani',
    'Surat siap ditandatangani',
    'Naskah telah lolos pemeriksaan dan masuk antrean pejabat penandatangan.',
    'persuratan', 'mendesak',
    array['administrator_platform','kepala_desa','sekretaris_desa']::text[],
    'Surat siap ditandatangani',
    'Surat {{nomor_surat}} dengan perihal {{perihal}} siap ditandatangani.',
    'Ada surat yang siap ditandatangani. {{perihal}}. Silakan buka Pusat Persetujuan.'
  ),
  (
    'surat_perlu_revisi',
    'Surat perlu diperbaiki',
    'Naskah surat dikembalikan kepada petugas pembuat.',
    'persuratan', 'penting',
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan']::text[],
    'Surat dikembalikan untuk revisi',
    'Surat {{nomor_surat}} perlu diperbaiki. {{catatan}}',
    'Surat perlu diperbaiki. {{perihal}}. Silakan buka catatan pemeriksaan.'
  ),
  (
    'surat_selesai_ditandatangani',
    'Surat selesai ditandatangani',
    'Pejabat telah menyelesaikan proses tanda tangan.',
    'persuratan', 'normal',
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan']::text[],
    'Surat telah ditandatangani',
    'Surat {{nomor_surat}} telah ditandatangani.',
    'Surat {{perihal}} telah ditandatangani. Silakan lanjutkan proses berikutnya.'
  ),
  (
    'surat_masuk_baru',
    'Surat masuk baru',
    'Surat masuk baru dicatat pada register desa.',
    'persuratan', 'normal',
    array['administrator_platform','sekretaris_desa','kaur_umum']::text[],
    'Surat masuk baru',
    'Surat dari {{pengirim}} dengan perihal {{perihal}} telah dicatat.',
    'Ada surat masuk baru dari {{pengirim}}. Perihal {{perihal}}.'
  ),
  (
    'disposisi_baru',
    'Disposisi baru diberikan',
    'Surat atau instruksi diteruskan kepada perangkat yang ditugaskan.',
    'persuratan', 'penting',
    array['administrator_platform','sekretaris_desa','kaur_umum']::text[],
    'Anda menerima disposisi baru',
    'Ada disposisi baru yang diberikan kepada Anda. {{instruksi}}',
    'Anda menerima tugas disposisi surat baru. Silakan periksa instruksi dan batas waktunya.'
  ),
  (
    'surat_keluar_baru',
    'Surat keluar baru',
    'Surat keluar baru tercatat dalam register.',
    'persuratan', 'normal',
    array['administrator_platform','sekretaris_desa','kaur_umum']::text[],
    'Surat keluar tercatat',
    'Surat keluar dengan perihal {{perihal}} telah dicatat.',
    'Surat keluar baru telah dicatat. Perihal {{perihal}}.'
  ),
  (
    'akun_perangkat_baru',
    'Akun perangkat baru',
    'Akun pengguna perangkat desa baru menunggu verifikasi.',
    'akun', 'normal',
    array['administrator_platform']::text[],
    'Akun baru menunggu verifikasi',
    'Ada akun perangkat baru yang perlu diperiksa.',
    'Ada akun perangkat baru yang menunggu verifikasi administrator.'
  )
) as seed(
  kode_event,nama_event,deskripsi,kategori,prioritas,target_role_codes,
  template_judul,template_pesan,template_suara
)
on conflict (desa_id, kode_event) do nothing;

-- Insert a per-user notification; only this trusted trigger helper may write.
create or replace function private.emit_village_notification(
  p_desa_id uuid,
  p_kode_event text,
  p_sumber_tabel text,
  p_sumber_id uuid,
  p_metadata jsonb default '{}'::jsonb,
  p_tautan text default '/perangkat/notifikasi',
  p_target_pengguna_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_config public.konfigurasi_notifikasi%rowtype;
  v_user record;
  v_item record;
  v_judul text;
  v_pesan text;
  v_suara text;
  v_key text;
  v_data jsonb;
begin
  select * into v_config
  from public.konfigurasi_notifikasi c
  where c.desa_id = p_desa_id
    and c.kode_event = p_kode_event
    and c.aktif = true
    and c.tampilkan_dashboard = true
  limit 1;

  if not found then
    return;
  end if;

  v_judul := v_config.template_judul;
  v_pesan := v_config.template_pesan;
  v_suara := v_config.template_suara;

  for v_item in
    select e.key, e.value
    from pg_catalog.jsonb_each_text(coalesce(p_metadata, '{}'::jsonb)) e
  loop
    v_judul := pg_catalog.replace(v_judul, '{{' || v_item.key || '}}', coalesce(v_item.value, ''));
    v_pesan := pg_catalog.replace(v_pesan, '{{' || v_item.key || '}}', coalesce(v_item.value, ''));
    v_suara := pg_catalog.replace(v_suara, '{{' || v_item.key || '}}', coalesce(v_item.value, ''));
  end loop;

  v_data := coalesce(p_metadata, '{}'::jsonb)
    || pg_catalog.jsonb_build_object(
      'kode_event', p_kode_event,
      'speech_text', v_suara,
      'suara_aktif', v_config.suara_aktif,
      'prioritas', v_config.prioritas
    );

  if p_target_pengguna_id is not null then
    for v_user in
      select p.id as pengguna_id, p.auth_user_id
      from public.pengguna p
      where p.id = p_target_pengguna_id
        and p.desa_id = p_desa_id
        and p.status_akun = 'aktif'
        and p.auth_user_id is not null
    loop
      v_key := p_kode_event || ':' || p_sumber_tabel || ':' || p_sumber_id::text || ':' || v_user.pengguna_id::text;
      insert into public.notifikasi (
        desa_id, auth_user_id, pengguna_id, judul, pesan, kategori,
        tautan, data, kode_event, sumber_tabel, sumber_id, kunci_deduplikasi
      ) values (
        p_desa_id, v_user.auth_user_id, v_user.pengguna_id,
        v_judul, v_pesan, v_config.kategori, p_tautan, v_data,
        p_kode_event, p_sumber_tabel, p_sumber_id, v_key
      )
      on conflict (kunci_deduplikasi) where kunci_deduplikasi is not null do nothing;
    end loop;
  else
    for v_user in
      select distinct p.id as pengguna_id, p.auth_user_id
      from public.pengguna p
      join public.pengguna_peran up
        on up.pengguna_id = p.id
       and up.desa_id = p.desa_id
       and up.aktif = true
       and up.berlaku_mulai <= pg_catalog.now()
       and (up.berlaku_sampai is null or up.berlaku_sampai > pg_catalog.now())
      join public.peran r
        on r.id = up.peran_id
       and r.aktif = true
      where p.desa_id = p_desa_id
        and p.status_akun = 'aktif'
        and p.auth_user_id is not null
        and r.kode_peran = any(v_config.target_role_codes)
    loop
      v_key := p_kode_event || ':' || p_sumber_tabel || ':' || p_sumber_id::text || ':' || v_user.pengguna_id::text;
      insert into public.notifikasi (
        desa_id, auth_user_id, pengguna_id, judul, pesan, kategori,
        tautan, data, kode_event, sumber_tabel, sumber_id, kunci_deduplikasi
      ) values (
        p_desa_id, v_user.auth_user_id, v_user.pengguna_id,
        v_judul, v_pesan, v_config.kategori, p_tautan, v_data,
        p_kode_event, p_sumber_tabel, p_sumber_id, v_key
      )
      on conflict (kunci_deduplikasi) where kunci_deduplikasi is not null do nothing;
    end loop;
  end if;
end;
$function$;

revoke all on function private.emit_village_notification(uuid,text,text,uuid,jsonb,text,uuid)
  from public, anon, authenticated;

-- One trigger dispatcher covers the existing operational tables.
create or replace function private.notification_activity_dispatcher()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_service text;
  v_target uuid;
  v_title text;
  v_code text;
  v_status text;
  v_subject text;
  v_category text;
begin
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

    if tg_op = 'INSERT' then
      perform private.emit_village_notification(
        new.desa_id, 'surat_diajukan_pemeriksaan', tg_table_name, new.id,
        pg_catalog.jsonb_build_object(
          'nomor_surat', coalesce(v_code, ''),
          'perihal', coalesce(v_subject, 'Naskah surat')
        ),
        '/perangkat/penandatanganan?surat=' || new.surat_terbit_id::text
      );
    elsif new.status is distinct from old.status then
      if new.status = 'siap_ditandatangani' then
        perform private.emit_village_notification(
          new.desa_id, 'surat_siap_ditandatangani', tg_table_name, new.id,
          pg_catalog.jsonb_build_object(
            'nomor_surat', coalesce(v_code, ''),
            'perihal', coalesce(v_subject, 'Naskah surat')
          ),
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
          ),
          '/perangkat/penandatanganan?surat=' || new.surat_terbit_id::text,
          new.diajukan_oleh
        );
      elsif new.status in ('ditandatangani_fisik','ditandatangani_elektronik') then
        perform private.emit_village_notification(
          new.desa_id, 'surat_selesai_ditandatangani', tg_table_name, new.id,
          pg_catalog.jsonb_build_object(
            'nomor_surat', coalesce(v_code, ''),
            'perihal', coalesce(v_subject, 'Naskah surat')
          ),
          '/perangkat/penandatanganan?surat=' || new.surat_terbit_id::text,
          new.diajukan_oleh
        );
      end if;
    end if;

  elsif tg_table_name = 'disposisi_surat' then
    if tg_op = 'INSERT' then
      perform private.emit_village_notification(
        new.desa_id, 'disposisi_baru', tg_table_name, new.id,
        pg_catalog.jsonb_build_object(
          'instruksi', new.instruksi,
          'batas_waktu', coalesce(new.batas_waktu::text, '')
        ),
        '/perangkat/surat-arsip',
        new.kepada_pengguna_id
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

revoke all on function private.notification_activity_dispatcher()
  from public, anon, authenticated;

drop trigger if exists trg_notify_permohonan_insert
  on public.permohonan_layanan;
create trigger trg_notify_permohonan_insert
  after insert on public.permohonan_layanan
  for each row execute function private.notification_activity_dispatcher();

drop trigger if exists trg_notify_permohonan_status
  on public.permohonan_layanan;
create trigger trg_notify_permohonan_status
  after update of status_permohonan on public.permohonan_layanan
  for each row execute function private.notification_activity_dispatcher();

drop trigger if exists trg_notify_pengaitan_insert
  on public.pengaitan_akun_penduduk;
create trigger trg_notify_pengaitan_insert
  after insert on public.pengaitan_akun_penduduk
  for each row execute function private.notification_activity_dispatcher();

drop trigger if exists trg_notify_pengaitan_update
  on public.pengaitan_akun_penduduk;
create trigger trg_notify_pengaitan_update
  after update of status_verifikasi on public.pengaitan_akun_penduduk
  for each row execute function private.notification_activity_dispatcher();

drop trigger if exists trg_notify_pengaduan_insert
  on public.pengaduan_masyarakat;
create trigger trg_notify_pengaduan_insert
  after insert on public.pengaduan_masyarakat
  for each row execute function private.notification_activity_dispatcher();

drop trigger if exists trg_notify_pengaduan_update
  on public.pengaduan_masyarakat;
create trigger trg_notify_pengaduan_update
  after update of status_pengaduan on public.pengaduan_masyarakat
  for each row execute function private.notification_activity_dispatcher();

drop trigger if exists trg_notify_signing_insert
  on public.alur_penandatanganan_surat;
create trigger trg_notify_signing_insert
  after insert on public.alur_penandatanganan_surat
  for each row execute function private.notification_activity_dispatcher();

drop trigger if exists trg_notify_signing_update
  on public.alur_penandatanganan_surat;
create trigger trg_notify_signing_update
  after update of status on public.alur_penandatanganan_surat
  for each row execute function private.notification_activity_dispatcher();

drop trigger if exists trg_notify_disposisi_insert
  on public.disposisi_surat;
create trigger trg_notify_disposisi_insert
  after insert on public.disposisi_surat
  for each row execute function private.notification_activity_dispatcher();

drop trigger if exists trg_notify_surat_masuk_insert
  on public.surat_masuk;
create trigger trg_notify_surat_masuk_insert
  after insert on public.surat_masuk
  for each row execute function private.notification_activity_dispatcher();

drop trigger if exists trg_notify_surat_keluar_insert
  on public.surat_keluar;
create trigger trg_notify_surat_keluar_insert
  after insert on public.surat_keluar
  for each row execute function private.notification_activity_dispatcher();

drop trigger if exists trg_notify_pengguna_insert
  on public.pengguna;
create trigger trg_notify_pengguna_insert
  after insert on public.pengguna
  for each row execute function private.notification_activity_dispatcher();

-- Publish only the tables the dashboard needs to watch.
do $publication$
declare
  v_table text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach v_table in array array[
      'notifikasi',
      'permohonan_layanan',
      'alur_penandatanganan_surat',
      'pengaitan_akun_penduduk',
      'pengaduan_masyarakat',
      'disposisi_surat',
      'surat_masuk',
      'surat_keluar'
    ] loop
      if not exists (
        select 1 from pg_publication_tables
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
$publication$;
