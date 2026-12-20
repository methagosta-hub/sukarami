-- Keep road junction topology for snapping and analysis without drawing
-- a circular marker on connected road junctions. Road centerline caps default
-- to flat so a newly connected road does not show a round endpoint dot.

alter table public.peta_layer
  alter column ujung_garis set default 'datar';

alter table public.peta_elemen
  alter column ujung_garis set default 'datar';

update public.peta_layer
set ujung_garis = 'datar'
where jenis_fitur = 'jalan'
  and ujung_garis is distinct from 'datar';

update public.peta_elemen
set ujung_garis = 'datar'
where jenis_fitur = 'jalan'
  and ujung_garis is distinct from 'datar';
