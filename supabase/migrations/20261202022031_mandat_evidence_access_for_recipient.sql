-- Penerima mandat dapat membaca hanya bukti PDF yang melekat pada mandat miliknya.
drop policy if exists arsip_surat_pdf_select_mandat_evidence_recipient
on storage.objects;
create policy arsip_surat_pdf_select_mandat_evidence_recipient
on storage.objects
for select to authenticated
using (
  bucket_id = 'arsip-surat-private'
  and exists (
    select 1
    from public.pengguna actor
    join public.mandat_penandatangan_surat m
      on m.desa_id = actor.desa_id
     and m.penerima_pengguna_id = actor.id
     and m.bukti_path = objects.name
    where actor.auth_user_id = (select auth.uid())
      and actor.status_akun = 'aktif'
      and m.status = 'aktif'
      and m.berlaku_mulai <= current_date
      and (m.berlaku_sampai is null or m.berlaku_sampai >= current_date)
      and (
        (
          m.seluruh_template
          and private.mandat_penandatangan_valid(
            m.id,m.desa_id,m.penerima_pengguna_id,m.pemberi_pengguna_id,null
          )
        )
        or exists (
          select 1
          from unnest(m.templat_surat_ids) as scoped(template_id)
          where private.mandat_penandatangan_valid(
            m.id,m.desa_id,m.penerima_pengguna_id,m.pemberi_pengguna_id,
            scoped.template_id
          )
        )
      )
  )
);
