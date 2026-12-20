-- Read only the currently authenticated perangkat profile.
-- SECURITY DEFINER avoids profile lookup being blocked by unrelated RLS branches,
-- while auth.uid() ensures this RPC can only return the caller's own profile.

create or replace function public.get_current_perangkat_profile()
returns table (
  id uuid,
  nama_lengkap text,
  email_resmi text,
  nomor_telepon text,
  desa_id uuid,
  status_akun text
)
language sql
stable
security definer
set search_path = ''
as $function$
  select
    p.id,
    p.nama_lengkap,
    p.email_resmi,
    p.nomor_telepon,
    p.desa_id,
    p.status_akun
  from public.pengguna p
  where p.auth_user_id = (select auth.uid())
  order by p.dibuat_pada desc
  limit 1;
$function$;

revoke all on function public.get_current_perangkat_profile() from public, anon;
grant execute on function public.get_current_perangkat_profile() to authenticated;

notify pgrst, 'reload schema';
