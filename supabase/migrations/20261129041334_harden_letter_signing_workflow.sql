-- Harden the official letter signing lifecycle.
-- Only the validated RPCs below may create/change workflow rows or append audit events.
-- RLS remains enabled and continues to enforce village/role isolation.

create or replace function private.guard_alur_penandatanganan_write()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if current_setting('app.penandatanganan_workflow', true) is distinct from 'on' then
    raise exception 'Alur dan riwayat penandatanganan hanya dapat diubah melalui prosedur resmi.';
  end if;

  if tg_op = 'INSERT' then
    if new.status is distinct from 'diajukan'
       or new.diperiksa_oleh is not null
       or new.diperiksa_pada is not null
       or new.catatan_pemeriksaan is not null
       or new.metode_tanda_tangan is not null
       or new.ditandatangani_oleh is not null
       or new.ditandatangani_pada is not null
       or new.file_ttd_path is not null
       or new.hash_file_ttd is not null
       or coalesce(new.naskah_hash, '') !~ '^[0-9a-fA-F]{64}$' then
      raise exception 'Data awal alur penandatanganan tidak valid.';
    end if;
    return new;
  end if;

  if new.id is distinct from old.id
     or new.desa_id is distinct from old.desa_id
     or new.surat_terbit_id is distinct from old.surat_terbit_id
     or new.pejabat_penandatangan_id is distinct from old.pejabat_penandatangan_id
     or new.diajukan_oleh is distinct from old.diajukan_oleh
     or new.diajukan_pada is distinct from old.diajukan_pada
     or new.catatan_pengajuan is distinct from old.catatan_pengajuan
     or new.naskah_path is distinct from old.naskah_path
     or new.naskah_hash is distinct from old.naskah_hash
     or new.dibuat_pada is distinct from old.dibuat_pada then
    raise exception 'Identitas, pejabat tujuan, dan snapshot naskah tidak dapat diubah.';
  end if;

  if old.status = 'diajukan' then
    if not (new.status = any(array['siap_ditandatangani', 'perlu_perbaikan', 'ditolak']::text[]))
       or new.diperiksa_oleh is null
       or new.diperiksa_pada is null
       or new.metode_tanda_tangan is distinct from old.metode_tanda_tangan
       or new.ditandatangani_oleh is distinct from old.ditandatangani_oleh
       or new.ditandatangani_pada is distinct from old.ditandatangani_pada
       or new.file_ttd_path is distinct from old.file_ttd_path
       or new.hash_file_ttd is distinct from old.hash_file_ttd
       or new.provider_tte is distinct from old.provider_tte
       or new.referensi_tte is distinct from old.referensi_tte
       or new.metadata_tte is distinct from old.metadata_tte then
      raise exception 'Perubahan status pemeriksaan tidak sesuai alur.';
    end if;
  elsif old.status = 'siap_ditandatangani' then
    if new.status is distinct from 'ditandatangani_fisik'
       or new.metode_tanda_tangan is distinct from 'fisik'
       or new.ditandatangani_oleh is null
       or new.ditandatangani_pada is null
       or new.file_ttd_path is null
       or coalesce(new.hash_file_ttd, '') !~ '^[0-9a-fA-F]{64}$'
       or new.diperiksa_oleh is distinct from old.diperiksa_oleh
       or new.diperiksa_pada is distinct from old.diperiksa_pada
       or new.catatan_pemeriksaan is distinct from old.catatan_pemeriksaan
       or new.provider_tte is distinct from old.provider_tte
       or new.referensi_tte is distinct from old.referensi_tte
       or new.metadata_tte is distinct from old.metadata_tte then
      raise exception 'Data tanda tangan fisik tidak sesuai alur.';
    end if;
  else
    raise exception 'Alur dengan status akhir tidak dapat diubah.';
  end if;

  return new;
end;
$function$;

drop trigger if exists trg_guard_alur_penandatanganan_write on public.alur_penandatanganan_surat;
create trigger trg_guard_alur_penandatanganan_write
before insert or update on public.alur_penandatanganan_surat
for each row execute function private.guard_alur_penandatanganan_write();

create or replace function private.guard_riwayat_penandatanganan_insert()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if current_setting('app.penandatanganan_workflow', true) is distinct from 'on' then
    raise exception 'Riwayat penandatanganan hanya dapat ditulis oleh prosedur resmi.';
  end if;
  return new;
end;
$function$;

drop trigger if exists trg_guard_riwayat_penandatanganan_insert on public.riwayat_penandatanganan_surat;
create trigger trg_guard_riwayat_penandatanganan_insert
before insert on public.riwayat_penandatanganan_surat
for each row execute function private.guard_riwayat_penandatanganan_insert();

create or replace function private.guard_surat_terbit_signature_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if current_setting('app.penandatanganan_workflow', true) is distinct from 'on'
     and (
       new.status_tanda_tangan is distinct from old.status_tanda_tangan
       or new.ditandatangani_oleh is distinct from old.ditandatangani_oleh
       or new.ditandatangani_pada is distinct from old.ditandatangani_pada
       or new.file_path is distinct from old.file_path
       or new.hash_dokumen is distinct from old.hash_dokumen
     ) then
    raise exception 'Status, metadata tanda tangan, dan versi PDF hanya dapat diubah melalui prosedur resmi.';
  end if;
  return new;
end;
$function$;

create or replace function public.ajukan_penandatanganan_surat(
  p_surat_terbit_id uuid,
  p_pejabat_penandatangan_id uuid,
  p_catatan text default null
)
returns uuid
language plpgsql
set search_path = ''
as $function$
declare
  v_actor_id uuid;
  v_desa_id uuid;
  v_letter public.surat_terbit%rowtype;
  v_flow_id uuid;
begin
  select u.id, u.desa_id into v_actor_id, v_desa_id
  from public.pengguna u
  where u.auth_user_id = (select auth.uid())
    and u.status_akun = 'aktif'
  limit 1;

  if v_actor_id is null then
    raise exception 'Profil pengguna aktif tidak ditemukan.';
  end if;

  if not private.has_active_village_role(
    v_desa_id,
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan']::text[]
  ) then
    raise exception 'Peran Anda tidak diizinkan mengajukan surat untuk penandatanganan.';
  end if;

  if not private.user_has_active_village_role(
    v_desa_id, p_pejabat_penandatangan_id,
    array['kepala_desa','sekretaris_desa']::text[]
  ) then
    raise exception 'Pejabat penandatangan tidak aktif atau tidak memiliki jabatan penandatangan yang sah pada desa ini.';
  end if;

  select * into v_letter
  from public.surat_terbit letter
  where letter.id = p_surat_terbit_id
    and letter.desa_id = v_desa_id
  for update;

  if not found then
    raise exception 'Surat tidak ditemukan pada desa ini.';
  end if;

  if v_letter.status_tanda_tangan <> 'belum_ditandatangani'
     or coalesce(v_letter.file_path,'') = ''
     or coalesce(v_letter.hash_dokumen,'') !~ '^[0-9a-fA-F]{64}$' then
    raise exception 'Surat belum memiliki PDF final dan hash dokumen yang valid, atau sudah ditandatangani/dibatalkan.';
  end if;

  perform set_config('app.penandatanganan_workflow','on',true);

  insert into public.alur_penandatanganan_surat (
    desa_id, surat_terbit_id, status, pejabat_penandatangan_id,
    diajukan_oleh, catatan_pengajuan, naskah_path, naskah_hash
  ) values (
    v_desa_id, p_surat_terbit_id, 'diajukan', p_pejabat_penandatangan_id,
    v_actor_id, nullif(trim(coalesce(p_catatan,'')), ''),
    v_letter.file_path, lower(v_letter.hash_dokumen)
  ) returning id into v_flow_id;

  insert into public.riwayat_penandatanganan_surat (
    desa_id, alur_penandatanganan_id, surat_terbit_id, tindakan,
    status_sebelumnya, status_baru, dilakukan_oleh, catatan, detail
  ) values (
    v_desa_id, v_flow_id, p_surat_terbit_id, 'diajukan',
    null, 'diajukan', v_actor_id,
    coalesce(nullif(trim(coalesce(p_catatan,'')), ''), 'Surat diajukan untuk pemeriksaan penandatanganan.'),
    jsonb_build_object('naskah_hash', lower(v_letter.hash_dokumen))
  );

  perform set_config('app.penandatanganan_workflow','off',true);
  return v_flow_id;
end;
$function$;

create or replace function public.tinjau_penandatanganan_surat(
  p_alur_id uuid,
  p_keputusan text,
  p_catatan text default null
)
returns uuid
language plpgsql
set search_path = ''
as $function$
declare
  v_actor_id uuid;
  v_desa_id uuid;
  v_flow public.alur_penandatanganan_surat%rowtype;
begin
  select u.id, u.desa_id into v_actor_id, v_desa_id
  from public.pengguna u
  where u.auth_user_id = (select auth.uid())
    and u.status_akun = 'aktif'
  limit 1;

  if v_actor_id is null or not private.has_active_village_role(
    v_desa_id,
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan']::text[]
  ) then
    raise exception 'Hanya pejabat pemeriksa yang berwenang dapat memeriksa surat.';
  end if;

  if p_keputusan not in ('siap_ditandatangani','perlu_perbaikan','ditolak') then
    raise exception 'Keputusan pemeriksaan tidak dikenal.';
  end if;

  if p_keputusan in ('perlu_perbaikan','ditolak')
     and nullif(trim(coalesce(p_catatan,'')), '') is null then
    raise exception 'Catatan wajib diisi untuk pengembalian atau penolakan.';
  end if;

  select * into v_flow
  from public.alur_penandatanganan_surat f
  where f.id = p_alur_id and f.desa_id = v_desa_id
  for update;

  if not found or v_flow.status <> 'diajukan' then
    raise exception 'Surat tidak ditemukan atau bukan dalam antrean pemeriksaan.';
  end if;

  if p_keputusan = 'siap_ditandatangani'
     and not private.user_has_active_village_role(
       v_desa_id, v_flow.pejabat_penandatangan_id,
       array['kepala_desa','sekretaris_desa']::text[]
     ) then
    raise exception 'Penugasan pejabat penandatangan sudah tidak aktif. Ajukan kembali kepada pejabat yang aktif.';
  end if;

  perform set_config('app.penandatanganan_workflow','on',true);

  update public.alur_penandatanganan_surat
  set status = p_keputusan,
      diperiksa_oleh = v_actor_id,
      diperiksa_pada = statement_timestamp(),
      catatan_pemeriksaan = nullif(trim(coalesce(p_catatan,'')), ''),
      diperbarui_pada = statement_timestamp()
  where id = p_alur_id and desa_id = v_desa_id;

  insert into public.riwayat_penandatanganan_surat (
    desa_id, alur_penandatanganan_id, surat_terbit_id, tindakan,
    status_sebelumnya, status_baru, dilakukan_oleh, catatan
  ) values (
    v_desa_id, p_alur_id, v_flow.surat_terbit_id, p_keputusan,
    v_flow.status, p_keputusan, v_actor_id,
    nullif(trim(coalesce(p_catatan,'')), '')
  );

  perform set_config('app.penandatanganan_workflow','off',true);
  return p_alur_id;
end;
$function$;

create or replace function public.tandai_penandatanganan_fisik(
  p_alur_id uuid,
  p_file_ttd_path text,
  p_hash_file_ttd text
)
returns uuid
language plpgsql
set search_path = ''
as $function$
declare
  v_actor_id uuid;
  v_desa_id uuid;
  v_flow public.alur_penandatanganan_surat%rowtype;
  v_letter public.surat_terbit%rowtype;
begin
  select u.id, u.desa_id into v_actor_id, v_desa_id
  from public.pengguna u
  where u.auth_user_id = (select auth.uid())
    and u.status_akun = 'aktif'
  limit 1;

  if v_actor_id is null or not private.has_active_village_role(
    v_desa_id, array['kepala_desa','sekretaris_desa']::text[]
  ) then
    raise exception 'Hanya pejabat penandatangan yang aktif dapat menyelesaikan tanda tangan fisik.';
  end if;

  if p_hash_file_ttd is null or p_hash_file_ttd !~ '^[0-9a-fA-F]{64}$' then
    raise exception 'Hash berkas tanda tangan tidak valid.';
  end if;

  if split_part(coalesce(p_file_ttd_path,''),'/',1) <> v_desa_id::text
     or split_part(coalesce(p_file_ttd_path,''),'/',2) !~ '^[0-9]{4}$'
     or lower(storage.extension(coalesce(p_file_ttd_path,''))) <> 'pdf' then
    raise exception 'Lokasi bukti tanda tangan tidak sesuai struktur penyimpanan desa.';
  end if;

  select * into v_flow
  from public.alur_penandatanganan_surat f
  where f.id = p_alur_id
    and f.desa_id = v_desa_id
    and f.pejabat_penandatangan_id = v_actor_id
  for update;

  if not found or v_flow.status <> 'siap_ditandatangani' then
    raise exception 'Surat belum disetujui untuk ditandatangani atau bukan ditugaskan kepada akun Anda.';
  end if;

  select * into v_letter
  from public.surat_terbit letter
  where letter.id = v_flow.surat_terbit_id
    and letter.desa_id = v_desa_id
  for update;

  if not found
     or v_letter.file_path <> v_flow.naskah_path
     or lower(v_letter.hash_dokumen) <> lower(v_flow.naskah_hash) then
    raise exception 'Naskah asli berubah setelah diajukan. Buat surat final yang baru dan ajukan ulang.';
  end if;

  if not exists (
    select 1 from storage.objects object_row
    where object_row.bucket_id = 'arsip-surat-private'
      and object_row.name = p_file_ttd_path
  ) then
    raise exception 'PDF hasil tanda tangan belum ditemukan di arsip privat.';
  end if;

  perform set_config('app.penandatanganan_workflow','on',true);

  update public.alur_penandatanganan_surat
  set status = 'ditandatangani_fisik',
      metode_tanda_tangan = 'fisik',
      ditandatangani_oleh = v_actor_id,
      ditandatangani_pada = statement_timestamp(),
      file_ttd_path = p_file_ttd_path,
      hash_file_ttd = lower(p_hash_file_ttd),
      diperbarui_pada = statement_timestamp()
  where id = p_alur_id and desa_id = v_desa_id;

  update public.surat_terbit
  set status_tanda_tangan = 'ditandatangani',
      ditandatangani_oleh = v_actor_id,
      ditandatangani_pada = statement_timestamp()
  where id = v_flow.surat_terbit_id and desa_id = v_desa_id;

  insert into public.riwayat_penandatanganan_surat (
    desa_id, alur_penandatanganan_id, surat_terbit_id, tindakan,
    status_sebelumnya, status_baru, dilakukan_oleh, catatan, detail
  ) values (
    v_desa_id, p_alur_id, v_flow.surat_terbit_id, 'ditandatangani_fisik',
    v_flow.status, 'ditandatangani_fisik', v_actor_id,
    'Pejabat penandatangan mengonfirmasi tanda tangan fisik dan mengunggah PDF hasil pemindaian.',
    jsonb_build_object('file_ttd_path',p_file_ttd_path,'hash_file_ttd',lower(p_hash_file_ttd))
  );

  perform set_config('app.penandatanganan_workflow','off',true);
  return p_alur_id;
end;
$function$;

create or replace function public.catat_revisi_naskah_surat(
  p_surat_terbit_id uuid,
  p_file_path text,
  p_hash_dokumen text,
  p_ukuran_byte bigint,
  p_catatan text default null
)
returns uuid
language plpgsql
set search_path = ''
as $function$
declare
  v_actor_id uuid;
  v_desa_id uuid;
  v_letter public.surat_terbit%rowtype;
  v_flow public.alur_penandatanganan_surat%rowtype;
  v_note text;
begin
  select u.id, u.desa_id into v_actor_id, v_desa_id
  from public.pengguna u
  where u.auth_user_id = (select auth.uid())
    and u.status_akun = 'aktif'
  limit 1;

  if v_actor_id is null or not private.has_active_village_role(
    v_desa_id,
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan']::text[]
  ) then
    raise exception 'Akun tidak memiliki kewenangan untuk mengunggah revisi surat.';
  end if;

  if p_hash_dokumen is null or p_hash_dokumen !~ '^[0-9a-fA-F]{64}$'
     or p_ukuran_byte is null or p_ukuran_byte < 1 or p_ukuran_byte > 15728640 then
    raise exception 'Hash atau ukuran PDF revisi tidak valid.';
  end if;

  if split_part(coalesce(p_file_path,''),'/',1) <> v_desa_id::text
     or split_part(coalesce(p_file_path,''),'/',2) !~ '^[0-9]{4}$'
     or lower(storage.extension(coalesce(p_file_path,''))) <> 'pdf' then
    raise exception 'Lokasi PDF revisi tidak sesuai struktur penyimpanan desa.';
  end if;

  select * into v_letter
  from public.surat_terbit s
  where s.id = p_surat_terbit_id and s.desa_id = v_desa_id
  for update;

  if not found or v_letter.status_tanda_tangan <> 'belum_ditandatangani'
     or coalesce(v_letter.file_path,'') = ''
     or coalesce(v_letter.hash_dokumen,'') !~ '^[0-9a-fA-F]{64}$' then
    raise exception 'Surat tidak ditemukan, telah ditandatangani, atau naskah asal tidak valid.';
  end if;

  select * into v_flow
  from public.alur_penandatanganan_surat f
  where f.desa_id = v_desa_id and f.surat_terbit_id = p_surat_terbit_id
  order by f.dibuat_pada desc
  limit 1
  for update;

  if not found or v_flow.status <> 'perlu_perbaikan' then
    raise exception 'Revisi hanya dapat dilakukan setelah pemeriksa mengembalikan surat.';
  end if;

  if v_letter.file_path <> v_flow.naskah_path
     or lower(v_letter.hash_dokumen) <> lower(v_flow.naskah_hash) then
    raise exception 'Naskah surat telah berubah. Muat ulang antrean sebelum mengunggah revisi.';
  end if;

  if p_file_path = v_letter.file_path then
    raise exception 'PDF revisi harus disimpan sebagai berkas baru.';
  end if;

  if not exists (
    select 1 from storage.objects object_row
    where object_row.bucket_id = 'arsip-surat-private'
      and object_row.name = p_file_path
  ) then
    raise exception 'PDF revisi belum ditemukan di arsip privat.';
  end if;

  v_note := nullif(left(trim(coalesce(p_catatan,'')),1000), '');

  perform set_config('app.penandatanganan_workflow','on',true);

  update public.surat_terbit
  set file_path = p_file_path,
      hash_dokumen = lower(p_hash_dokumen)
  where id = p_surat_terbit_id
    and desa_id = v_desa_id
    and file_path = v_letter.file_path
    and hash_dokumen = v_letter.hash_dokumen;

  if not found then
    raise exception 'Arsip surat berubah saat revisi diproses. Muat ulang halaman.';
  end if;

  update public.surat_keluar
  set file_path = p_file_path
  where desa_id = v_desa_id and surat_terbit_id = p_surat_terbit_id;

  insert into public.riwayat_penandatanganan_surat (
    desa_id, alur_penandatanganan_id, surat_terbit_id, tindakan,
    status_sebelumnya, status_baru, dilakukan_oleh, catatan, detail
  ) values (
    v_desa_id, v_flow.id, p_surat_terbit_id, 'revisi_naskah',
    'perlu_perbaikan', 'perlu_perbaikan', v_actor_id,
    coalesce(v_note,'Petugas mengunggah naskah revisi untuk pengajuan ulang.'),
    jsonb_build_object(
      'revisi_dari_alur_id', v_flow.id,
      'previous_naskah_path', v_letter.file_path,
      'previous_naskah_hash', lower(v_letter.hash_dokumen),
      'new_naskah_path', p_file_path,
      'new_naskah_hash', lower(p_hash_dokumen),
      'ukuran_byte', p_ukuran_byte
    )
  );

  perform set_config('app.penandatanganan_workflow','off',true);
  return p_surat_terbit_id;
end;
$function$;

-- Remove broad table-level write access. Keep only the columns used by the
-- secured workflow RPCs and the revision synchronizer.
revoke update, delete on table public.surat_terbit from authenticated;
grant update (file_path, hash_dokumen, status_tanda_tangan, ditandatangani_oleh, ditandatangani_pada)
  on table public.surat_terbit to authenticated;

revoke update on table public.alur_penandatanganan_surat from authenticated;
grant update (
  status, diperiksa_oleh, diperiksa_pada, catatan_pemeriksaan,
  metode_tanda_tangan, ditandatangani_oleh, ditandatangani_pada,
  file_ttd_path, hash_file_ttd, diperbarui_pada
) on table public.alur_penandatanganan_surat to authenticated;

revoke update, delete on table public.riwayat_penandatanganan_surat from authenticated;

revoke update on table public.surat_keluar from authenticated;
grant update (file_path) on table public.surat_keluar to authenticated;

-- Explicitly limit the RPC surface to signed-in application users.
revoke all on function public.ajukan_penandatanganan_surat(uuid, uuid, text) from public, anon;
revoke all on function public.tinjau_penandatanganan_surat(uuid, text, text) from public, anon;
revoke all on function public.tandai_penandatanganan_fisik(uuid, text, text) from public, anon;
revoke all on function public.catat_revisi_naskah_surat(uuid, text, text, bigint, text) from public, anon;
revoke all on function public.daftar_pejabat_penandatangan(uuid) from public, anon;

grant execute on function public.ajukan_penandatanganan_surat(uuid, uuid, text) to authenticated;
grant execute on function public.tinjau_penandatanganan_surat(uuid, text, text) to authenticated;
grant execute on function public.tandai_penandatanganan_fisik(uuid, text, text) to authenticated;
grant execute on function public.catat_revisi_naskah_surat(uuid, text, text, bigint, text) to authenticated;
grant execute on function public.daftar_pejabat_penandatangan(uuid) to authenticated;
