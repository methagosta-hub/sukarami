-- Gaya dan nilai kapasitas bawaan yang dapat diatur sendiri untuk setiap blok rumah.
alter table public.bangunan_blok
  add column if not exists warna_garis text,
  add column if not exists warna_area text,
  add column if not exists ketebalan_garis numeric,
  add column if not exists opasitas_area numeric,
  add column if not exists kapasitas_default numeric,
  add column if not exists kapasitas_satuan_default text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'bangunan_blok_ketebalan_garis_check') then
    alter table public.bangunan_blok
      add constraint bangunan_blok_ketebalan_garis_check
      check (ketebalan_garis is null or ketebalan_garis between 0.5 and 10);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'bangunan_blok_opasitas_area_check') then
    alter table public.bangunan_blok
      add constraint bangunan_blok_opasitas_area_check
      check (opasitas_area is null or opasitas_area between 0 and 1);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'bangunan_blok_kapasitas_default_check') then
    alter table public.bangunan_blok
      add constraint bangunan_blok_kapasitas_default_check
      check (kapasitas_default is null or kapasitas_default >= 0);
  end if;
end
$$;
