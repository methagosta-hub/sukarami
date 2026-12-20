-- Read-only public QR verification. Does not expose recipient identity, notes or private PDF paths.
create or replace function public.verifikasi_surat_qr(p_surat_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
set row_security = off
as $function$
declare
  v_letter public.surat_terbit%rowtype;
  v_template_name text;
  v_status text;
  v_status_updated_at timestamptz;
  v_history jsonb;
begin
  select *
    into v_letter
    from public.surat_terbit
   where id = p_surat_id;

  if not found then
    return null;
  end if;

  select nama_templat
    into v_template_name
    from public.templat_surat
   where id = v_letter.templat_surat_id
     and desa_id = v_letter.desa_id;

  select f.status,
         coalesce(f.diperbarui_pada, f.diajukan_pada, f.dibuat_pada)
    into v_status, v_status_updated_at
    from public.alur_penandatanganan_surat f
   where f.desa_id = v_letter.desa_id
     and f.surat_terbit_id = v_letter.id
   order by f.dibuat_pada desc
   limit 1;

  if v_status is null then
    v_status := case
      when v_letter.status_tanda_tangan = 'ditandatangani' then 'ditandatangani_fisik'
      else 'belum_diajukan'
    end;
    v_status_updated_at := v_letter.dibuat_pada;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'action', e.tindakan,
        'status', e.status_baru,
        'at', e.dilakukan_pada
      )
      order by e.dilakukan_pada asc
    ),
    '[]'::jsonb
  )
    into v_history
    from (
      select h.tindakan, h.status_baru, h.dilakukan_pada
        from public.riwayat_penandatanganan_surat h
       where h.desa_id = v_letter.desa_id
         and h.surat_terbit_id = v_letter.id
       order by h.dilakukan_pada desc
       limit 30
    ) e;

  return jsonb_build_object(
    'nomor_surat', v_letter.nomor_surat,
    'tanggal_surat', v_letter.tanggal_surat,
    'perihal', v_letter.perihal,
    'nama_templat', coalesce(v_template_name, 'Surat Desa'),
    'status', v_status,
    'status_diperbarui_pada', v_status_updated_at,
    'dibuat_pada', v_letter.dibuat_pada,
    'riwayat', v_history
  );
end;
$function$;

revoke all on function public.verifikasi_surat_qr(uuid) from public;
grant execute on function public.verifikasi_surat_qr(uuid) to anon, authenticated;

comment on function public.verifikasi_surat_qr(uuid) is
  'Returns only public-safe document identity and signing workflow status for printed QR verification. Never returns recipient identity, internal notes, storage paths or PDF content.';
