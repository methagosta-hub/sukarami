-- Secure the staff-operated service-request lifecycle.
-- Status transitions and their audit rows are committed atomically through RPCs.

create or replace function private.guard_permohonan_layanan_status_update()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if new.status_permohonan is distinct from old.status_permohonan
     and current_setting('app.permohonan_status_workflow', true) is distinct from 'on' then
    raise exception 'Status permohonan hanya dapat diubah melalui alur pelayanan resmi.';
  end if;
  return new;
end;
$function$;

drop trigger if exists trg_guard_permohonan_layanan_status_update on public.permohonan_layanan;
create trigger trg_guard_permohonan_layanan_status_update
before update of status_permohonan on public.permohonan_layanan
for each row execute function private.guard_permohonan_layanan_status_update();

create or replace function private.guard_riwayat_status_permohonan_insert()
returns trigger
language plpgsql
set search_path = ''
as $function$
declare
  v_actor_id uuid;
  v_desa_id uuid;
begin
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

  -- The only direct history insert is the first "diajukan" event created
  -- together with a new request by the same authenticated staff member.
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
$function$;

drop trigger if exists trg_guard_riwayat_status_permohonan_insert on public.riwayat_status_permohonan;
create trigger trg_guard_riwayat_status_permohonan_insert
before insert on public.riwayat_status_permohonan
for each row execute function private.guard_riwayat_status_permohonan_insert();

create or replace function private.guard_tindakan_persetujuan_insert()
returns trigger
language plpgsql
set search_path = ''
as $function$
declare
  v_actor_id uuid;
  v_desa_id uuid;
begin
  select u.id, u.desa_id into v_actor_id, v_desa_id
  from public.pengguna u
  where u.auth_user_id = (select auth.uid())
    and u.status_akun = 'aktif'
  limit 1;

  if v_actor_id is null
     or new.desa_id is distinct from v_desa_id
     or new.petugas_id is distinct from v_actor_id
     or not exists (
       select 1 from public.permohonan_layanan req
       where req.id = new.permohonan_id
         and req.desa_id = v_desa_id
     ) then
    raise exception 'Identitas petugas atau permohonan pada catatan tindakan tidak valid.';
  end if;

  if new.tindakan in ('disetujui','ditolak','dikembalikan','diteruskan')
     and current_setting('app.permohonan_status_workflow', true) is distinct from 'on' then
    raise exception 'Tindakan persetujuan penting hanya dapat dicatat melalui alur pelayanan resmi.';
  end if;

  return new;
end;
$function$;

drop trigger if exists trg_guard_tindakan_persetujuan_insert on public.tindakan_persetujuan;
create trigger trg_guard_tindakan_persetujuan_insert
before insert on public.tindakan_persetujuan
for each row execute function private.guard_tindakan_persetujuan_insert();

create or replace function public.ubah_status_permohonan_layanan(
  p_permohonan_id uuid,
  p_status_baru text,
  p_catatan text default null
)
returns uuid
language plpgsql
set search_path = ''
as $function$
declare
  v_actor_id uuid;
  v_desa_id uuid;
  v_request public.permohonan_layanan%rowtype;
  v_allowed boolean := false;
  v_required_count integer := 0;
  v_complete_count integer := 0;
  v_action text;
  v_note text;
  v_event_time timestamptz := clock_timestamp();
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
    raise exception 'Akun Anda tidak memiliki kewenangan memproses permohonan layanan.';
  end if;

  select * into v_request
  from public.permohonan_layanan req
  where req.id = p_permohonan_id
    and req.desa_id = v_desa_id
  for update;

  if not found then
    raise exception 'Permohonan tidak ditemukan pada desa ini.';
  end if;

  if p_status_baru is null then
    raise exception 'Status tujuan wajib dipilih.';
  end if;

  if v_request.status_permohonan = 'diajukan' then
    v_allowed := p_status_baru = any(array['verifikasi_rt_rw','verifikasi_desa','perlu_perbaikan','ditolak','dibatalkan']::text[]);
  elsif v_request.status_permohonan = 'verifikasi_rt_rw' then
    v_allowed := p_status_baru = any(array['verifikasi_desa','perlu_perbaikan','ditolak','dibatalkan']::text[]);
  elsif v_request.status_permohonan = 'verifikasi_desa' then
    v_allowed := p_status_baru = any(array['perlu_perbaikan','menunggu_persetujuan','disetujui','ditolak','dibatalkan']::text[]);
  elsif v_request.status_permohonan = 'perlu_perbaikan' then
    v_allowed := p_status_baru = any(array['diajukan','verifikasi_desa','ditolak','dibatalkan']::text[]);
  elsif v_request.status_permohonan = 'menunggu_persetujuan' then
    v_allowed := p_status_baru = any(array['disetujui','perlu_perbaikan','ditolak']::text[]);
  elsif v_request.status_permohonan = 'disetujui' then
    v_allowed := p_status_baru = any(array['pembuatan_dokumen','dibatalkan']::text[]);
  elsif v_request.status_permohonan = 'pembuatan_dokumen' then
    v_allowed := p_status_baru = any(array['ditandatangani','perlu_perbaikan','dibatalkan']::text[]);
  elsif v_request.status_permohonan = 'ditandatangani' then
    v_allowed := p_status_baru = any(array['diterbitkan','ditolak']::text[]);
  elsif v_request.status_permohonan = 'diterbitkan' then
    v_allowed := p_status_baru = 'selesai';
  end if;

  if not v_allowed then
    raise exception 'Perubahan status dari % ke % tidak diizinkan.', v_request.status_permohonan, p_status_baru;
  end if;

  v_note := nullif(left(trim(coalesce(p_catatan,'')),2000), '');
  if p_status_baru in ('perlu_perbaikan','ditolak','diterbitkan','selesai') and v_note is null then
    raise exception 'Catatan wajib diisi untuk status tujuan ini.';
  end if;

  if p_status_baru = 'disetujui' then
    select count(*) into v_required_count
    from public.persyaratan_layanan req
    where req.desa_id = v_desa_id
      and req.jenis_layanan_id = v_request.jenis_layanan_id
      and req.aktif = true
      and req.wajib = true;

    if v_required_count = 0 then
      raise exception 'Belum ada persyaratan wajib aktif untuk layanan ini. Lengkapi konfigurasi persyaratan sebelum menyetujui.';
    end if;

    select count(*) into v_complete_count
    from public.persyaratan_layanan req
    where req.desa_id = v_desa_id
      and req.jenis_layanan_id = v_request.jenis_layanan_id
      and req.aktif = true
      and req.wajib = true
      and exists (
        select 1
        from public.jawaban_formulir_permohonan answer
        cross join lateral jsonb_array_elements(
          case when jsonb_typeof(answer.nilai_jawaban) = 'array'
            then answer.nilai_jawaban else '[]'::jsonb end
        ) item
        where answer.desa_id = v_desa_id
          and answer.permohonan_id = v_request.id
          and answer.nama_kolom = 'pemeriksaan_persyaratan'
          and item->>'persyaratanId' = req.id::text
          and item->>'status' = 'lengkap'
      );

    if v_complete_count <> v_required_count then
      raise exception 'Persyaratan wajib belum seluruhnya dinyatakan lengkap (% dari %).', v_complete_count, v_required_count;
    end if;
  end if;

  if p_status_baru = 'ditandatangani'
     and not exists (
       select 1 from public.surat_terbit s
       where s.desa_id = v_desa_id
         and s.permohonan_id = v_request.id
         and s.status_tanda_tangan = 'ditandatangani'
     ) then
    raise exception 'Permohonan belum memiliki surat pengantar yang telah ditandatangani.';
  end if;

  if p_status_baru = 'diterbitkan'
     and not exists (
       select 1 from public.tindakan_persetujuan a
       where a.desa_id = v_desa_id
         and a.permohonan_id = v_request.id
         and a.tindakan = 'diteruskan'
     ) then
    raise exception 'Bukti penerusan berkas ke Disdukcapil belum dicatat.';
  end if;

  v_action := case
    when p_status_baru = 'disetujui' then 'disetujui'
    when p_status_baru = 'ditolak' then 'ditolak'
    when p_status_baru = 'perlu_perbaikan' then 'dikembalikan'
    else 'catatan'
  end;
  if v_note is null then
    v_note := 'Status permohonan berubah menjadi ' || p_status_baru || '.';
  end if;

  perform set_config('app.permohonan_status_workflow','on',true);

  update public.permohonan_layanan
  set status_permohonan = p_status_baru,
      diperbarui_pada = v_event_time,
      tanggal_selesai = case when p_status_baru = 'selesai' then v_event_time else tanggal_selesai end
  where id = p_permohonan_id
    and desa_id = v_desa_id
    and status_permohonan = v_request.status_permohonan;

  if not found then
    raise exception 'Status permohonan berubah sebelum transaksi selesai. Segarkan halaman.';
  end if;

  insert into public.riwayat_status_permohonan (
    desa_id, permohonan_id, status_sebelumnya, status_baru, catatan, diubah_oleh, diubah_pada
  ) values (
    v_desa_id, p_permohonan_id, v_request.status_permohonan, p_status_baru, v_note, (select auth.uid()), v_event_time
  );

  insert into public.tindakan_persetujuan (
    desa_id, permohonan_id, petugas_id, tindakan, catatan, dilakukan_pada
  ) values (
    v_desa_id, p_permohonan_id, v_actor_id, v_action, v_note, v_event_time
  );

  perform set_config('app.permohonan_status_workflow','off',true);
  return p_permohonan_id;
end;
$function$;

create or replace function public.teruskan_permohonan_layanan(
  p_permohonan_id uuid,
  p_catatan text default null
)
returns uuid
language plpgsql
set search_path = ''
as $function$
declare
  v_actor_id uuid;
  v_desa_id uuid;
  v_request public.permohonan_layanan%rowtype;
  v_note text;
  v_event_time timestamptz := clock_timestamp();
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
    raise exception 'Akun Anda tidak memiliki kewenangan meneruskan berkas ke Disdukcapil.';
  end if;

  select * into v_request
  from public.permohonan_layanan req
  where req.id = p_permohonan_id and req.desa_id = v_desa_id
  for update;

  if not found or v_request.status_permohonan <> 'ditandatangani' then
    raise exception 'Hanya permohonan dengan surat pengantar bertanda tangan yang dapat diteruskan.';
  end if;

  if not exists (
    select 1 from public.surat_terbit s
    where s.desa_id = v_desa_id
      and s.permohonan_id = p_permohonan_id
      and s.status_tanda_tangan = 'ditandatangani'
  ) then
    raise exception 'Surat pengantar belum tercatat telah ditandatangani.';
  end if;

  if exists (
    select 1 from public.tindakan_persetujuan a
    where a.desa_id = v_desa_id
      and a.permohonan_id = p_permohonan_id
      and a.tindakan = 'diteruskan'
  ) then
    raise exception 'Penerusan berkas untuk permohonan ini sudah pernah dicatat.';
  end if;

  v_note := 'Berkas disampaikan ke Disdukcapil.'
    || case when nullif(trim(coalesce(p_catatan,'')), '') is not null
      then ' ' || left(trim(p_catatan),1000)
      else ' Tidak ada nomor agenda eksternal yang dicatat.' end;

  perform set_config('app.permohonan_status_workflow','on',true);

  insert into public.tindakan_persetujuan (
    desa_id, permohonan_id, petugas_id, tindakan, catatan, dilakukan_pada
  ) values (
    v_desa_id, p_permohonan_id, v_actor_id, 'diteruskan', v_note, v_event_time
  );

  perform set_config('app.permohonan_status_workflow','off',true);
  return p_permohonan_id;
end;
$function$;

-- Direct status edits are disabled. Only the validated RPC may transition a request.
revoke update, delete on table public.permohonan_layanan from authenticated;
grant update (status_permohonan, diperbarui_pada, tanggal_selesai)
  on table public.permohonan_layanan to authenticated;

revoke update, delete on table public.riwayat_status_permohonan from authenticated;
revoke update, delete on table public.tindakan_persetujuan from authenticated;

revoke all on function public.ubah_status_permohonan_layanan(uuid,text,text) from public, anon;
revoke all on function public.teruskan_permohonan_layanan(uuid,text) from public, anon;
grant execute on function public.ubah_status_permohonan_layanan(uuid,text,text) to authenticated;
grant execute on function public.teruskan_permohonan_layanan(uuid,text) to authenticated;
