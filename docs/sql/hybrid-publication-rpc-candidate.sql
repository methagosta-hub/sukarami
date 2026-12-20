-- Candidate only. Not a migration; do not apply to production.
-- One RPC invocation is one PostgreSQL transaction. Exceptions propagate.
create or replace function public.publish_hybrid_template_candidate(
 p_desa_id uuid, p_master_id uuid, p_version_id uuid,
 p_effective_date date, p_target text,
 p_service_code text default null, p_service_name text default null
) returns jsonb
language plpgsql security invoker
set search_path = ''
set timezone = 'Asia/Jakarta'
as $$
declare
 m public.templat_surat%rowtype;
 v public.versi_templat_surat%rowtype;
 sid uuid;
begin
 if auth.uid() is null then raise exception 'Sesi diperlukan'; end if;
 if p_target is null or p_target not in ('master','new-service') then
   raise exception 'Target belum didukung; existing memerlukan pengujian konflik';
 end if;
 if p_effective_date is null or p_effective_date <> current_date then
   raise exception 'Kandidat hanya mendukung tanggal berlaku hari ini';
 end if;
 select * into strict m from public.templat_surat
 where id=p_master_id and desa_id=p_desa_id for update;
 if m.aktif or m.diarsipkan_pada is not null or m.jenis_layanan_id is not null then
   raise exception 'Master harus berupa draf baru yang belum terhubung';
 end if;
 if exists(select 1 from public.layanan_template_surat where templat_surat_id=m.id and desa_id=m.desa_id) then
   raise exception 'Master sudah memiliki relasi pelayanan';
 end if;
 select * into strict v from public.versi_templat_surat
 where id=p_version_id and templat_surat_id=m.id and desa_id=m.desa_id for update;
 if v.diterbitkan or v.konfigurasi_tampilan->>'schemaVersion' is distinct from '2' then
   raise exception 'Versi bukan draf Hybrid';
 end if;
 if exists(select 1 from public.versi_templat_surat where templat_surat_id=m.id and desa_id=m.desa_id and (diterbitkan or nomor_versi>v.nomor_versi)) then
   raise exception 'Versi bukan draf terbaru atau master pernah diterbitkan';
 end if;
 if not exists(select 1 from public.klasifikasi_surat where kode=m.kode_klasifikasi and aktif) then
   raise exception 'Klasifikasi tidak aktif';
 end if;
 update public.versi_templat_surat set diterbitkan=true,berlaku_mulai=p_effective_date
 where id=v.id and desa_id=m.desa_id and not diterbitkan;
 if not found then raise exception 'Versi gagal diterbitkan'; end if;
 update public.templat_surat set aktif=true where id=m.id and desa_id=m.desa_id and not aktif;
 if not found then raise exception 'Master gagal diaktifkan'; end if;
 if p_target='new-service' then
   if nullif(pg_catalog.btrim(p_service_code),'') is null or nullif(pg_catalog.btrim(p_service_name),'') is null then
     raise exception 'Kode dan nama pelayanan diperlukan';
   end if;
   insert into public.jenis_layanan(desa_id,kode_layanan,nama_layanan,aktif,tampil_di_masyarakat)
   values(m.desa_id,p_service_code,p_service_name,false,false) returning id into sid;
   insert into public.versi_jenis_layanan(desa_id,jenis_layanan_id,nomor_versi,berlaku_mulai,diterbitkan,dibuat_oleh)
   values(m.desa_id,sid,1,p_effective_date,false,auth.uid());
   perform public.simpan_layanan_template_surat(sid,pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('templat_surat_id',m.id,'urutan',10,'wajib',true)));
 end if;
 return pg_catalog.jsonb_build_object('master_id',m.id,'version_id',v.id,'service_id',sid,'portal_active',false);
end;
$$;
-- Candidate remains inaccessible through Data API until explicit reviewed grant.
revoke all on function public.publish_hybrid_template_candidate(uuid,uuid,uuid,date,text,text,text) from public,anon,authenticated;
