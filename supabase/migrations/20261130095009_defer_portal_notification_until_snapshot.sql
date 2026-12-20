-- Ensure the portal has finished writing data_pemohon_portal before
-- the first notification is composed. This matters for non-village applicants
-- whose pemohon_penduduk_id is intentionally NULL.
drop trigger if exists trg_notify_permohonan_insert
  on public.permohonan_layanan;

create constraint trigger trg_notify_permohonan_insert
  after insert on public.permohonan_layanan
  deferrable initially deferred
  for each row
  execute function private.notification_activity_dispatcher();
