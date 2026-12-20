-- CMS hanya dapat dikelola oleh akun aktif dengan peran Administrator Platform.
-- Menggunakan sesi Supabase Auth yang sudah dipakai Dashboard Perangkat Desa.
create or replace function public.cms_admin_can_manage_content()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.pengguna as actor
    where actor.auth_user_id = (select auth.uid())
      and actor.status_akun = 'aktif'
      and private.has_active_village_role(
        actor.desa_id,
        array['administrator_platform']::text[]
      )
  );
$function$;

comment on function public.cms_admin_can_manage_content() is
  'Memeriksa sesi Supabase Auth untuk akses pengelolaan CMS oleh Administrator Platform aktif.';

revoke all on function public.cms_admin_can_manage_content() from public;
revoke all on function public.cms_admin_can_manage_content() from anon;
grant execute on function public.cms_admin_can_manage_content() to authenticated;
