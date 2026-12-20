-- QR directly opens a dedicated public PDF copy.
-- The primary village archive remains in the private arsip-surat-private bucket.
alter table public.surat_terbit
  add column if not exists qr_file_path text;

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'surat-pdf-qr',
  'surat-pdf-qr',
  true,
  15728640,
  array['application/pdf']::text[]
)
on conflict (id) do update
set
  name = excluded.name,
  public = true,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists surat_pdf_qr_insert_village_admin on storage.objects;

create policy surat_pdf_qr_insert_village_admin
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'surat-pdf-qr'
  and storage.extension(name) = 'pdf'
  and (storage.foldername(name))[2] ~ '^[0-9]{4}$'
  and exists (
    select 1
    from public.pengguna u
    where u.auth_user_id = (select auth.uid())
      and u.status_akun = 'aktif'
      and u.desa_id::text = (storage.foldername(objects.name))[1]
      and private.has_active_village_role(
        u.desa_id,
        array[
          'administrator_platform',
          'kepala_desa',
          'sekretaris_desa',
          'kasi_pemerintahan',
          'operator_desa',
          'petugas_pelayanan'
        ]::text[]
      )
  )
);

comment on column public.surat_terbit.qr_file_path is
  'Storage path of the public QR-share PDF copy. The original archive remains in private file_path.';
