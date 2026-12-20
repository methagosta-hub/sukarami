-- Draft surat muncul sebagai kelompok tersendiri, memberi notifikasi, dan
-- menyimpan jejak setiap penyuntingan sebelum masuk ke alur penandatanganan.

insert into public.konfigurasi_notifikasi (
  desa_id, kode_event, nama_event, deskripsi, kategori, prioritas,
  target_role_codes, template_judul, template_pesan, template_suara
)
select
  d.id,
  'draft_surat_baru',
  'Draft surat baru tersedia',
  'PDF surat konsep telah dibuat dan menunggu pemeriksaan petugas.',
  'persuratan',
  'penting',
  array[
    'administrator_platform',
    'sekretaris_desa',
    'kasi_pemerintahan',
    'operator_desa',
    'petugas_pelayanan'
  ]::text[],
  'Draft surat perlu diperiksa',
  'Draft {{perihal}} nomor {{nomor_surat}} untuk {{tujuan}} sudah tersedia. Silakan periksa dan teruskan bila sudah benar.',
  'Ada draft surat baru. {{perihal}}. Silakan periksa pada daftar Draft Surat.'
from public.desa d
on conflict (desa_id, kode_event) do nothing;

-- Notifikasi untuk register konsep diarahkan langsung ke tab Draft Surat.
create or replace function private.notify_letter_register_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.status = 'konsep' and new.surat_terbit_id is not null then
    perform private.emit_village_notification(
      new.desa_id,
      'draft_surat_baru',
      'surat_keluar',
      new.id,
      pg_catalog.jsonb_build_object(
        'nomor_surat', coalesce(new.nomor_surat, ''),
        'perihal', coalesce(new.perihal, 'Surat'),
        'tujuan', coalesce(new.tujuan, 'Penerima belum tercatat')
      ),
      '/perangkat/surat-arsip?tab=draft-surat'
    );
  else
    perform private.emit_village_notification(
      new.desa_id,
      'surat_keluar_baru',
      'surat_keluar',
      new.id,
      pg_catalog.jsonb_build_object(
        'perihal', new.perihal,
        'nomor_surat', coalesce(new.nomor_surat, '')
      ),
      '/perangkat/surat-arsip?tab=surat-keluar'
    );
  end if;
  return new;
end;
$function$;

revoke all on function private.notify_letter_register_insert()
  from public, anon, authenticated;

drop trigger if exists trg_notify_surat_keluar_insert on public.surat_keluar;
create trigger trg_notify_surat_keluar_insert
after insert on public.surat_keluar
for each row execute function private.notify_letter_register_insert();

-- Status register mengikuti alur pemeriksaan, revisi, penandatanganan, dan terbit.
create or replace function private.sync_surat_keluar_from_signing_flow()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_status text;
begin
  v_status := case new.status
    when 'diajukan' then 'diajukan'
    when 'siap_ditandatangani' then 'siap_ditandatangani'
    when 'perlu_perbaikan' then 'konsep'
    when 'ditandatangani_fisik' then 'diterbitkan'
    when 'ditandatangani_elektronik' then 'diterbitkan'
    when 'ditolak' then 'dibatalkan'
    when 'dibatalkan' then 'dibatalkan'
    else null
  end;

  if v_status is not null then
    update public.surat_keluar
    set status = v_status,
        diperbarui_pada = pg_catalog.statement_timestamp()
    where desa_id = new.desa_id
      and surat_terbit_id = new.surat_terbit_id
      and status is distinct from v_status;
  end if;
  return new;
end;
$function$;

revoke all on function private.sync_surat_keluar_from_signing_flow()
  from public, anon, authenticated;

drop trigger if exists trg_sync_surat_keluar_signing_insert
  on public.alur_penandatanganan_surat;
create trigger trg_sync_surat_keluar_signing_insert
after insert on public.alur_penandatanganan_surat
for each row execute function private.sync_surat_keluar_from_signing_flow();

drop trigger if exists trg_sync_surat_keluar_signing_update
  on public.alur_penandatanganan_surat;
create trigger trg_sync_surat_keluar_signing_update
after update of status on public.alur_penandatanganan_surat
for each row
when (old.status is distinct from new.status)
execute function private.sync_surat_keluar_from_signing_flow();

create table if not exists public.riwayat_revisi_draft_surat (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  surat_terbit_id uuid not null references public.surat_terbit(id) on delete restrict,
  alur_penandatanganan_id uuid references public.alur_penandatanganan_surat(id) on delete set null,
  dilakukan_oleh uuid references public.pengguna(id) on delete set null,
  catatan text,
  isi_sebelumnya text not null,
  isi_baru text not null,
  file_sebelumnya text,
  file_baru text not null,
  hash_sebelumnya text,
  hash_baru text not null,
  dilakukan_pada timestamptz not null default pg_catalog.now()
);

create index if not exists riwayat_revisi_draft_surat_desa_idx
  on public.riwayat_revisi_draft_surat (desa_id, surat_terbit_id, dilakukan_pada desc);

alter table public.riwayat_revisi_draft_surat enable row level security;
grant select on public.riwayat_revisi_draft_surat to authenticated;
revoke insert, update, delete, truncate on public.riwayat_revisi_draft_surat
  from anon, authenticated;

drop policy if exists riwayat_revisi_draft_surat_baca_internal
  on public.riwayat_revisi_draft_surat;
create policy riwayat_revisi_draft_surat_baca_internal
on public.riwayat_revisi_draft_surat
for select to authenticated
using (
  private.has_active_village_role(
    desa_id,
    array[
      'administrator_platform','kepala_desa','sekretaris_desa',
      'kasi_pemerintahan','operator_desa','petugas_pelayanan'
    ]::text[]
  )
);

create or replace function public.simpan_revisi_draft_surat(
  p_surat_terbit_id uuid,
  p_file_path text,
  p_qr_file_path text,
  p_hash_dokumen text,
  p_isi_final text,
  p_hash_sebelumnya text,
  p_catatan text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor_id uuid;
  v_desa_id uuid;
  v_letter public.surat_terbit%rowtype;
  v_flow public.alur_penandatanganan_surat%rowtype;
  v_register_status text;
  v_previous_flow_id uuid;
  v_note text;
begin
  select u.id, u.desa_id into v_actor_id, v_desa_id
  from public.pengguna u
  where u.auth_user_id = (select auth.uid())
    and u.status_akun = 'aktif'
  limit 1;

  if v_actor_id is null or not private.has_active_village_role(
    v_desa_id,
    array[
      'administrator_platform','sekretaris_desa','kasi_pemerintahan',
      'operator_desa','petugas_pelayanan'
    ]::text[]
  ) then
    raise exception 'Akun tidak memiliki kewenangan untuk merevisi draft surat.';
  end if;

  if p_isi_final is null or pg_catalog.length(p_isi_final) < 20
     or pg_catalog.length(p_isi_final) > 1000000 then
    raise exception 'Isi surat revisi kosong atau melebihi batas 1 MB.';
  end if;

  if p_hash_dokumen is null or p_hash_dokumen !~ '^[0-9a-fA-F]{64}$'
     or p_hash_sebelumnya is null or p_hash_sebelumnya !~ '^[0-9a-fA-F]{64}$' then
    raise exception 'Hash dokumen baru atau hash dokumen awal tidak valid.';
  end if;

  if split_part(coalesce(p_file_path,''),'/',1) <> v_desa_id::text
     or split_part(coalesce(p_file_path,''),'/',2) !~ '^[0-9]{4}$'
     or lower(storage.extension(coalesce(p_file_path,''))) <> 'pdf'
     or split_part(coalesce(p_qr_file_path,''),'/',1) <> v_desa_id::text
     or split_part(coalesce(p_qr_file_path,''),'/',2) !~ '^[0-9]{4}$'
     or lower(storage.extension(coalesce(p_qr_file_path,''))) <> 'pdf' then
    raise exception 'Lokasi PDF revisi tidak sesuai struktur arsip desa.';
  end if;

  select * into v_letter
  from public.surat_terbit s
  where s.id = p_surat_terbit_id
    and s.desa_id = v_desa_id
  for update;

  if not found
     or v_letter.status_tanda_tangan <> 'belum_ditandatangani'
     or coalesce(v_letter.file_path,'') = ''
     or coalesce(v_letter.hash_dokumen,'') !~ '^[0-9a-fA-F]{64}$' then
    raise exception 'Draft tidak ditemukan, sudah ditandatangani, atau naskah awal tidak valid.';
  end if;

  if lower(v_letter.hash_dokumen) <> lower(p_hash_sebelumnya) then
    raise exception 'Draft telah berubah sejak dibuka. Muat ulang editor sebelum menyimpan revisi.';
  end if;

  select sk.status into v_register_status
  from public.surat_keluar sk
  where sk.desa_id = v_desa_id
    and sk.surat_terbit_id = p_surat_terbit_id
  order by sk.dibuat_pada desc
  limit 1
  for update;

  if not found or v_register_status <> 'konsep' then
    raise exception 'Surat tidak lagi berada pada tahap Draft Surat.';
  end if;

  select * into v_flow
  from public.alur_penandatanganan_surat f
  where f.desa_id = v_desa_id
    and f.surat_terbit_id = p_surat_terbit_id
  order by f.dibuat_pada desc, f.id desc
  limit 1
  for update;

  if found and v_flow.status <> 'perlu_perbaikan' then
    raise exception 'Surat sedang dalam proses pemeriksaan atau penandatanganan dan tidak dapat diedit.';
  end if;
  if found then
    v_previous_flow_id := v_flow.id;
  end if;

  if not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'arsip-surat-private'
      and o.name = p_file_path
  ) then
    raise exception 'PDF revisi belum tersimpan di arsip privat.';
  end if;
  if not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'surat-pdf-qr'
      and o.name = p_qr_file_path
  ) then
    raise exception 'PDF untuk QR verifikasi belum tersimpan.';
  end if;

  v_note := nullif(pg_catalog.left(pg_catalog.trim(coalesce(p_catatan,'')),1000), '');

  insert into public.riwayat_revisi_draft_surat (
    desa_id, surat_terbit_id, alur_penandatanganan_id, dilakukan_oleh,
    catatan, isi_sebelumnya, isi_baru, file_sebelumnya, file_baru,
    hash_sebelumnya, hash_baru
  ) values (
    v_desa_id, p_surat_terbit_id, v_previous_flow_id, v_actor_id,
    v_note, coalesce(v_letter.isi_final,''), p_isi_final,
    v_letter.file_path, p_file_path, lower(v_letter.hash_dokumen), lower(p_hash_dokumen)
  );

  perform pg_catalog.set_config('app.penandatanganan_workflow','on',true);

  update public.surat_terbit
  set isi_final = p_isi_final,
      file_path = p_file_path,
      qr_file_path = p_qr_file_path,
      hash_dokumen = lower(p_hash_dokumen)
  where id = p_surat_terbit_id
    and desa_id = v_desa_id
    and lower(hash_dokumen) = lower(p_hash_sebelumnya);

  if not found then
    raise exception 'Arsip surat berubah saat revisi disimpan. Muat ulang editor.';
  end if;

  update public.surat_keluar
  set file_path = p_file_path,
      status = 'konsep',
      diperbarui_pada = pg_catalog.statement_timestamp()
  where desa_id = v_desa_id
    and surat_terbit_id = p_surat_terbit_id;

  perform pg_catalog.set_config('app.penandatanganan_workflow','off',true);
  return p_surat_terbit_id;
end;
$function$;

revoke all on function public.simpan_revisi_draft_surat(uuid,text,text,text,text,text,text)
  from public, anon;
grant execute on function public.simpan_revisi_draft_surat(uuid,text,text,text,text,text,text)
  to authenticated;