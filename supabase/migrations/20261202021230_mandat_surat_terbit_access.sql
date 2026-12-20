-- Surat terbit hanya dapat dibaca oleh perangkat penerima mandat
-- ketika surat tersebut benar-benar sedang ditugaskan kepadanya.
drop policy if exists surat_terbit_select_mandat_penandatangan
on public.surat_terbit;
create policy surat_terbit_select_mandat_penandatangan
on public.surat_terbit
for select to authenticated
using (
  exists (
    select 1
    from public.alur_penandatanganan_surat f
    where f.surat_terbit_id = surat_terbit.id
      and f.desa_id = surat_terbit.desa_id
      and f.pejabat_penandatangan_id = (
        select u.id from public.pengguna u
        where u.auth_user_id = (select auth.uid())
          and u.desa_id = surat_terbit.desa_id
          and u.status_akun = 'aktif'
        limit 1
      )
      and f.mandat_penandatangan_id is not null
      and f.status in ('siap_ditandatangani','ditandatangani_fisik')
      and f.naskah_path = surat_terbit.file_path
      and lower(f.naskah_hash) = lower(surat_terbit.hash_dokumen)
      and private.mandat_penandatangan_valid(
        f.mandat_penandatangan_id,
        f.desa_id,
        f.pejabat_penandatangan_id,
        f.pejabat_yang_diatasnamakan_id,
        surat_terbit.templat_surat_id
      )
  )
);

drop policy if exists surat_terbit_update_mandat_penandatangan
on public.surat_terbit;
create policy surat_terbit_update_mandat_penandatangan
on public.surat_terbit
for update to authenticated
using (
  surat_terbit.status_tanda_tangan = 'belum_ditandatangani'
  and exists (
    select 1
    from public.alur_penandatanganan_surat f
    where f.surat_terbit_id = surat_terbit.id
      and f.desa_id = surat_terbit.desa_id
      and f.pejabat_penandatangan_id = (
        select u.id from public.pengguna u
        where u.auth_user_id = (select auth.uid())
          and u.desa_id = surat_terbit.desa_id
          and u.status_akun = 'aktif'
        limit 1
      )
      and f.mandat_penandatangan_id is not null
      and f.status = 'ditandatangani_fisik'
      and f.naskah_path = surat_terbit.file_path
      and lower(f.naskah_hash) = lower(surat_terbit.hash_dokumen)
      and private.mandat_penandatangan_valid(
        f.mandat_penandatangan_id,
        f.desa_id,
        f.pejabat_penandatangan_id,
        f.pejabat_yang_diatasnamakan_id,
        surat_terbit.templat_surat_id
      )
  )
)
with check (
  surat_terbit.status_tanda_tangan = 'ditandatangani'
  and surat_terbit.ditandatangani_oleh = (
    select u.id from public.pengguna u
    where u.auth_user_id = (select auth.uid())
      and u.desa_id = surat_terbit.desa_id
      and u.status_akun = 'aktif'
    limit 1
  )
  and surat_terbit.ditandatangani_pada is not null
  and exists (
    select 1
    from public.alur_penandatanganan_surat f
    where f.surat_terbit_id = surat_terbit.id
      and f.desa_id = surat_terbit.desa_id
      and f.pejabat_penandatangan_id = surat_terbit.ditandatangani_oleh
      and f.mandat_penandatangan_id is not null
      and f.status = 'ditandatangani_fisik'
      and f.file_ttd_path is not null
      and f.hash_file_ttd is not null
      and f.ditandatangani_pada is not null
      and private.mandat_penandatangan_valid(
        f.mandat_penandatangan_id,
        f.desa_id,
        f.pejabat_penandatangan_id,
        f.pejabat_yang_diatasnamakan_id,
        surat_terbit.templat_surat_id
      )
  )
);
