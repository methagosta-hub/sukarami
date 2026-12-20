-- Pengelompokan dan visibilitas bangunan rumah berdiri terpisah dari peta_layer.
create table if not exists public.bangunan_blok (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  nama text not null,
  urutan integer not null default 0,
  terlihat boolean not null default true,
  bawaan boolean not null default false,
  dibuat_oleh uuid references public.pengguna(id) on delete set null,
  diperbarui_oleh uuid references public.pengguna(id) on delete set null,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  constraint bangunan_blok_nama_nonempty check (length(trim(nama)) between 1 and 100),
  constraint bangunan_blok_nama_unique unique (desa_id, nama),
  constraint bangunan_blok_id_desa_unique unique (id, desa_id)
);

create unique index if not exists bangunan_blok_one_default_per_desa_idx
  on public.bangunan_blok (desa_id) where bawaan;
create index if not exists bangunan_blok_desa_urutan_idx
  on public.bangunan_blok (desa_id, urutan, nama);

alter table public.bangunan_rumah
  add column if not exists blok_id uuid;

alter table public.bangunan_rumah
  drop constraint if exists bangunan_rumah_blok_desa_fkey;
alter table public.bangunan_rumah
  add constraint bangunan_rumah_blok_desa_fkey
  foreign key (blok_id, desa_id)
  references public.bangunan_blok (id, desa_id)
  on delete restrict;

create index if not exists bangunan_rumah_desa_blok_idx
  on public.bangunan_rumah (desa_id, blok_id);

alter table public.bangunan_blok enable row level security;
grant select, insert, update, delete on public.bangunan_blok to authenticated;

drop policy if exists bangunan_blok_select_petugas_desa on public.bangunan_blok;
create policy bangunan_blok_select_petugas_desa
on public.bangunan_blok for select to authenticated
using (private.has_active_village_role(desa_id, array[
  'administrator_platform','kepala_desa','sekretaris_desa',
  'kasi_pemerintahan','operator_desa','petugas_pelayanan'
]::text[]));

drop policy if exists bangunan_blok_insert_operator on public.bangunan_blok;
create policy bangunan_blok_insert_operator
on public.bangunan_blok for insert to authenticated
with check (private.has_active_village_role(desa_id, array[
  'administrator_platform','kepala_desa','sekretaris_desa',
  'kasi_pemerintahan','operator_desa'
]::text[]));

drop policy if exists bangunan_blok_update_operator on public.bangunan_blok;
create policy bangunan_blok_update_operator
on public.bangunan_blok for update to authenticated
using (private.has_active_village_role(desa_id, array[
  'administrator_platform','kepala_desa','sekretaris_desa',
  'kasi_pemerintahan','operator_desa'
]::text[]))
with check (private.has_active_village_role(desa_id, array[
  'administrator_platform','kepala_desa','sekretaris_desa',
  'kasi_pemerintahan','operator_desa'
]::text[]));

drop policy if exists bangunan_blok_delete_operator on public.bangunan_blok;
create policy bangunan_blok_delete_operator
on public.bangunan_blok for delete to authenticated
using (not bawaan and private.has_active_village_role(desa_id, array[
  'administrator_platform','kepala_desa','sekretaris_desa',
  'kasi_pemerintahan','operator_desa'
]::text[]));

-- Pertahankan nama, urutan, dan visibilitas sub-layer Rumah yang sudah ada,
-- tetapi salin ke pengaturan blok rumah yang berdiri sendiri.
insert into public.bangunan_blok (desa_id, nama, urutan, terlihat, bawaan)
select l.desa_id, coalesce(parent.nama || ' · ', '') || l.nama, l.urutan, l.terlihat, false
from public.peta_layer l
left join public.peta_layer parent on parent.id = l.parent_layer_id and parent.desa_id = l.desa_id
where l.jenis_fitur = 'rumah' and l.parent_layer_id is not null
on conflict (desa_id, nama) do update
set urutan = excluded.urutan, terlihat = excluded.terlihat;

update public.bangunan_rumah b
set blok_id = bb.id
from public.peta_layer l
join public.peta_layer parent on parent.id = l.parent_layer_id and parent.desa_id = l.desa_id
join public.bangunan_blok bb on bb.desa_id = l.desa_id and bb.nama = parent.nama || ' · ' || l.nama
where l.jenis_fitur = 'rumah' and b.desa_id = l.desa_id and b.layer_id = l.id and b.blok_id is null;
-- Rumah lama masuk ke kelompok bawaan "Tanpa blok" agar tetap tampil setelah migrasi.
insert into public.bangunan_blok (desa_id, nama, urutan, terlihat, bawaan)
select d.id, 'Tanpa blok', 0, true, true
from public.desa d
on conflict (desa_id, nama) do nothing;

update public.bangunan_rumah b
set blok_id = bb.id
from public.bangunan_blok bb
where bb.desa_id = b.desa_id
  and bb.bawaan
  and b.blok_id is null;