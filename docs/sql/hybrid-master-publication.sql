-- Phase I candidate; validate on isolated database before applying.
create or replace function public.publish_hybrid_master(p_desa_id uuid,p_master_id uuid,p_version_id uuid)
returns jsonb language plpgsql security invoker set search_path='' set timezone='Asia/Jakarta' as $$
declare m public.templat_surat%rowtype; v public.versi_templat_surat%rowtype;
begin
 if auth.uid() is null or not private.has_active_village_role(p_desa_id,array['administrator_platform','sekretaris_desa','kasi_pemerintahan']) then
 raise exception 'Akses ditolak'; end if;
 select * into strict m from public.templat_surat where id=p_master_id and desa_id=p_desa_id for update;
 if m.diarsipkan_pada is not null then raise exception 'Master diarsipkan'; end if;
 select * into strict v from public.versi_templat_surat where id=p_version_id and templat_surat_id=m.id and desa_id=m.desa_id for update;
 if v.diterbitkan or v.konfigurasi_tampilan->>'schemaVersion' is distinct from '2' then raise exception 'Versi bukan draf Hybrid'; end if;
 if exists(select 1 from public.versi_templat_surat where templat_surat_id=m.id and nomor_versi>v.nomor_versi) then raise exception 'Versi bukan yang terbaru'; end if;
 if not exists(select 1 from public.klasifikasi_surat where kode=m.kode_klasifikasi and aktif) then raise exception 'Klasifikasi tidak aktif'; end if;
 update public.versi_templat_surat set diterbitkan=true,berlaku_mulai=current_date where id=v.id and not diterbitkan;
 if not found then raise exception 'Publikasi gagal'; end if;
 if not m.aktif then
 update public.templat_surat set aktif=true where id=m.id and desa_id=m.desa_id;
 if not found then raise exception 'Aktivasi gagal'; end if;
 end if;
 return pg_catalog.jsonb_build_object('master_id',m.id,'version_id',v.id);
end;
$$;
revoke all on function public.publish_hybrid_master(uuid,uuid,uuid) from public,anon,authenticated,service_role;
-- Grant authenticated only after isolated integration and renderer tests pass.
