-- Mengizinkan warga mengunduh hanya surat final yang terkait dengan permohonan miliknya.
-- Bucket arsip-surat-private tetap PRIVATE; klien membuat signed URL setelah RPC memeriksa pemilik.

create or replace function public.portal_path_surat_saya(p_nomor_surat text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_path text;
begin
  if v_user_id is null then
    raise exception 'Silakan masuk untuk membuka surat Anda.';
  end if;

  select s.file_path into v_path
  from public.surat_terbit s
  join public.permohonan_layanan req
    on req.id = s.permohonan_id
   and req.desa_id = s.desa_id
  where s.nomor_surat = nullif(trim(coalesce(p_nomor_surat, '')), '')
    and s.status_tanda_tangan = 'ditandatangani'
    and s.file_path is not null
    and req.status_permohonan in ('ditandatangani','diterbitkan','selesai')
    and (
      req.diajukan_oleh = v_user_id
      or exists (
        select 1
        from public.pengaitan_akun_penduduk a
        where a.auth_user_id = v_user_id
          and a.status_verifikasi = 'disetujui'
          and a.desa_id = req.desa_id
          and a.penduduk_id = req.pemohon_penduduk_id
      )
    )
  order by s.dibuat_pada desc
  limit 1;

  if v_path is null then
    raise exception 'Surat belum tersedia atau tidak terkait dengan akun Anda.';
  end if;

  return v_path;
end;
$$;

drop policy if exists warga_unduh_surat_permohonan_sendiri on storage.objects;
create policy warga_unduh_surat_permohonan_sendiri
on storage.objects
for select
to authenticated
using (
  bucket_id = 'arsip-surat-private'
  and exists (
    select 1
    from public.surat_terbit s
    join public.permohonan_layanan req
      on req.id = s.permohonan_id
     and req.desa_id = s.desa_id
    where s.file_path = storage.objects.name
      and s.status_tanda_tangan = 'ditandatangani'
      and req.status_permohonan in ('ditandatangani','diterbitkan','selesai')
      and (
        req.diajukan_oleh = (select auth.uid())
        or exists (
          select 1
          from public.pengaitan_akun_penduduk a
          where a.auth_user_id = (select auth.uid())
            and a.status_verifikasi = 'disetujui'
            and a.desa_id = req.desa_id
            and a.penduduk_id = req.pemohon_penduduk_id
        )
      )
  )
);

revoke all on function public.portal_path_surat_saya(text) from public;
grant execute on function public.portal_path_surat_saya(text) to authenticated;


-- Versi UPSERT dengan alias target agar tanggapan warga berikutnya menjadi append-only.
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
    and (
      req.diajukan_oleh = v_user_id
      or exists (
        select 1 from public.pengaitan_akun_penduduk a
        where a.auth_user_id = v_user_id
          and a.status_verifikasi = 'disetujui'
          and a.penduduk_id = req.pemohon_penduduk_id
          and a.desa_id = req.desa_id
      )
    )
  for update;

  if not found then
    raise exception 'Permohonan tidak ditemukan pada akun Anda.';
  end if;
  if v_request.status_permohonan <> 'perlu_perbaikan' then
    raise exception 'Tanggapan hanya dapat dikirim ketika permohonan berstatus perlu perbaikan.';
  end if;

  v_payload := jsonb_build_object(
    'pesan', left(trim(p_pesan), 2000),
    'dikirim_pada', v_now
  );

  insert into public.jawaban_formulir_permohonan as existing (
    desa_id, permohonan_id, kolom_formulir_id, nama_kolom,
    nilai_jawaban, dibuat_pada, diperbarui_pada
  ) values (
    v_request.desa_id, v_request.id, null, 'tanggapan_pemohon',
    jsonb_build_array(v_payload), v_now, v_now
  )
  on conflict (permohonan_id, nama_kolom)
  do update set
    nilai_jawaban = coalesce(existing.nilai_jawaban, '[]'::jsonb) || excluded.nilai_jawaban,
    diperbarui_pada = excluded.diperbarui_pada;
end;
$$;

revoke all on function public.portal_kirim_perbaikan(uuid,text) from public;
grant execute on function public.portal_kirim_perbaikan(uuid,text) to authenticated;


-- Helper SECURITY DEFINER agar policy Storage dapat memeriksa kepemilikan surat
-- tanpa bergantung pada SELECT warga ke tabel internal surat_terbit/permohonan_layanan.
create or replace function private.portal_warga_memiliki_surat(p_file_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.surat_terbit s
    join public.permohonan_layanan req
      on req.id = s.permohonan_id
     and req.desa_id = s.desa_id
    where s.file_path = p_file_path
      and s.status_tanda_tangan = 'ditandatangani'
      and req.status_permohonan in ('ditandatangani','diterbitkan','selesai')
      and (
        req.diajukan_oleh = (select auth.uid())
        or exists (
          select 1
          from public.pengaitan_akun_penduduk a
          where a.auth_user_id = (select auth.uid())
            and a.status_verifikasi = 'disetujui'
            and a.desa_id = req.desa_id
            and a.penduduk_id = req.pemohon_penduduk_id
        )
      )
  );
$$;

revoke all on function private.portal_warga_memiliki_surat(text) from public;
grant execute on function private.portal_warga_memiliki_surat(text) to authenticated;

drop policy if exists warga_unduh_surat_permohonan_sendiri on storage.objects;
create policy warga_unduh_surat_permohonan_sendiri
on storage.objects
for select
to authenticated
using (
  bucket_id = 'arsip-surat-private'
  and private.portal_warga_memiliki_surat(name)
);
