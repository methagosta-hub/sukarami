begin;

-- Register surat keluar memakai siklus status administrasi surat,
-- sedangkan alur penandatanganan memakai status proses yang lebih rinci.
-- Jangan menulis status internal workflow langsung ke surat_keluar.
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
    when 'diajukan' then 'menunggu_persetujuan'
    when 'siap_ditandatangani' then 'disetujui'
    when 'perlu_perbaikan' then 'konsep'
    when 'ditandatangani_fisik' then 'terkirim'
    when 'ditandatangani_elektronik' then 'terkirim'
    -- Kondisi final yang tidak dikirim tetap ditutup pada register.
    -- Detail penolakan/pembatalan tetap tersedia pada tabel alur dan riwayat.
    when 'ditolak' then 'diarsipkan'
    when 'dibatalkan' then 'diarsipkan'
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

-- Sinkronkan register yang sudah memiliki alur penandatanganan.
-- Ambil status dari alur terbaru saja, tanpa mengubah surat yang tidak
-- pernah masuk proses penandatanganan.
with latest_flow as (
  select distinct on (a.desa_id, a.surat_terbit_id)
    a.desa_id,
    a.surat_terbit_id,
    a.status
  from public.alur_penandatanganan_surat a
  order by a.desa_id, a.surat_terbit_id, a.dibuat_pada desc, a.id desc
),
mapped as (
  select
    desa_id,
    surat_terbit_id,
    case status
      when 'diajukan' then 'menunggu_persetujuan'
      when 'siap_ditandatangani' then 'disetujui'
      when 'perlu_perbaikan' then 'konsep'
      when 'ditandatangani_fisik' then 'terkirim'
      when 'ditandatangani_elektronik' then 'terkirim'
      when 'ditolak' then 'diarsipkan'
      when 'dibatalkan' then 'diarsipkan'
      else null
    end as register_status
  from latest_flow
)
update public.surat_keluar sk
set status = m.register_status,
    diperbarui_pada = pg_catalog.statement_timestamp()
from mapped m
where sk.desa_id = m.desa_id
  and sk.surat_terbit_id = m.surat_terbit_id
  and m.register_status is not null
  and sk.status is distinct from m.register_status;

commit;
