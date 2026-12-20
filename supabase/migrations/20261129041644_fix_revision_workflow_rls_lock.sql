-- The letter row lock serializes revision and resubmission. Do not FOR UPDATE
-- the returned workflow row: the reviewer UPDATE RLS policy intentionally
-- excludes status=perlu_perbaikan, so SELECT FOR UPDATE cannot see that row.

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

  -- Lock the letter; ajukan_penandatanganan_surat uses the same lock.
  -- This prevents a new submission from racing the revision while leaving
  -- returned workflow rows readable under the dedicated SELECT RLS policy.
  select * into v_letter
  from public.surat_terbit s
  where s.id = p_surat_terbit_id and s.desa_id = v_desa_id
  for update;

  if not found or v_letter.status_tanda_tangan <> 'belum_ditandatangani'
     or coalesce(v_letter.file_path,'') = ''
     or coalesce(v_letter.hash_dokumen,'') !~ '^[0-9a-fA-F]{64}$' then
    raise exception 'Surat tidak ditemukan, telah ditandatangani, atau naskah asal tidak valid.';
  end if;

  -- No FOR UPDATE here. RLS deliberately limits UPDATE on workflow rows
  -- to the reviewer while status=diajukan and signer while status=siap...
  select * into v_flow
  from public.alur_penandatanganan_surat f
  where f.desa_id = v_desa_id and f.surat_terbit_id = p_surat_terbit_id
  order by f.dibuat_pada desc
  limit 1;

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
