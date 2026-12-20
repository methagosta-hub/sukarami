create or replace function private.nomor_surat_terakhir_legacy(
  p_desa_id uuid,
  p_kode_klasifikasi text,
  p_tanggal date
)
returns bigint
language sql
stable
security definer
set search_path = ''
as $function$
  select coalesce(max(((regexp_match(s.nomor_surat, '^[[:space:]]*([0-9]+)'))[1])::bigint), 0)
  from public.surat_terbit s
  join public.templat_surat t
    on t.id = s.templat_surat_id
   and t.desa_id = s.desa_id
  where s.desa_id = p_desa_id
    and t.kode_klasifikasi = p_kode_klasifikasi
    and s.tanggal_surat >= date_trunc('month', p_tanggal)::date
    and s.tanggal_surat < (date_trunc('month', p_tanggal) + interval '1 month')::date
    and s.nomor_surat ~ '^[[:space:]]*[0-9]+';
$function$;
revoke all on function private.nomor_surat_terakhir_legacy(uuid, text, date) from public, anon, authenticated;