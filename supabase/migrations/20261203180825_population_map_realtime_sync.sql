-- Sinkronisasi langsung Peta Kependudukan dengan perubahan data penduduk,
-- Master KK, tautan rumah, dan metadata polygon.
-- Tidak mengubah tabel, kolom, ataupun kebijakan RLS.
do $migration$
declare
  v_table text;
  v_tables text[] := array[
    'penduduk',
    'kartu_keluarga',
    'anggota_keluarga',
    'bangunan_rumah',
    'bangunan_rumah_kartu_keluarga'
  ];
begin
  if not exists (
    select 1
    from pg_publication
    where pubname = 'supabase_realtime'
  ) then
    raise exception 'Publication supabase_realtime tidak ditemukan.';
  end if;

  foreach v_table in array v_tables loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = v_table
    ) then
      execute format(
        'alter publication supabase_realtime add table public.%I',
        v_table
      );
    end if;
  end loop;
end;
$migration$;
