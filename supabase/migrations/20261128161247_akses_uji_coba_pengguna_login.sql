
do $blok$
declare
  rec record;
  nama_kebijakan text := 'akses_uji_coba_pengguna_login';
begin
  for rec in
    select tablename
    from pg_tables
    where schemaname = 'public'
  loop
    execute format('alter table public.%I enable row level security', rec.tablename);

    execute format('drop policy if exists %I on public.%I', nama_kebijakan, rec.tablename);

    execute format(
      'create policy %I on public.%I for all to authenticated using (true) with check (true)',
      nama_kebijakan, rec.tablename
    );
  end loop;
end;
$blok$;

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select, update on all sequences in schema public to authenticated;

-- Jangan izinkan akses tabel aplikasi melalui kunci anon selama tahap uji coba.
revoke all privileges on all tables in schema public from anon;
revoke all privileges on all sequences in schema public from anon;

-- Terapkan pola akses uji coba yang sama untuk tabel baru yang kelak dibuat oleh role migrasi ini.
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public
  revoke all on tables from anon;
alter default privileges in schema public
  grant usage, select, update on sequences to authenticated;
alter default privileges in schema public
  revoke all on sequences from anon;
