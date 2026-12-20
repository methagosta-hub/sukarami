-- Jaga node topologi tetap konsisten saat ruas ditambah, diedit, atau dihapus.
-- Pemanggilan dilakukan otomatis oleh trigger peta_jalan_koneksi.

create or replace function public.refresh_peta_jalan_node(p_node_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_jumlah integer;
begin
  if p_node_id is null then
    return;
  end if;

  select count(distinct ruas_id)::integer
    into v_jumlah
  from public.peta_jalan_koneksi
  where node_id = p_node_id;

  if coalesce(v_jumlah, 0) = 0 then
    delete from public.peta_jalan_node
    where id = p_node_id;
    return;
  end if;

  update public.peta_jalan_node
  set
    jumlah_ruas = v_jumlah,
    jenis_node = case when v_jumlah >= 2 then 'simpang' else 'ujung' end,
    diperbarui_pada = now()
  where id = p_node_id;
end;
$$;

revoke all on function public.refresh_peta_jalan_node(uuid) from public;

create or replace function public.handle_peta_jalan_koneksi_node_refresh()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.refresh_peta_jalan_node(old.node_id);
    return old;
  elsif tg_op = 'UPDATE' then
    if old.node_id is distinct from new.node_id then
      perform public.refresh_peta_jalan_node(old.node_id);
    end if;
    perform public.refresh_peta_jalan_node(new.node_id);
    return new;
  else
    perform public.refresh_peta_jalan_node(new.node_id);
    return new;
  end if;
end;
$$;

revoke all on function public.handle_peta_jalan_koneksi_node_refresh() from public;

drop trigger if exists peta_jalan_koneksi_refresh_node
  on public.peta_jalan_koneksi;

create trigger peta_jalan_koneksi_refresh_node
after insert or update or delete on public.peta_jalan_koneksi
for each row
execute function public.handle_peta_jalan_koneksi_node_refresh();

-- Repair existing counts and remove orphan nodes once during migration.
update public.peta_jalan_node n
set
  jumlah_ruas = counts.total_ruas,
  jenis_node = case when counts.total_ruas >= 2 then 'simpang' else 'ujung' end,
  diperbarui_pada = now()
from (
  select node_id, count(distinct ruas_id)::integer as total_ruas
  from public.peta_jalan_koneksi
  group by node_id
) counts
where n.id = counts.node_id;

delete from public.peta_jalan_node n
where not exists (
  select 1
  from public.peta_jalan_koneksi c
  where c.node_id = n.id
);

comment on function public.refresh_peta_jalan_node(uuid) is
  'Menghitung ulang jumlah ruas pada node dan menghapus node tanpa koneksi.';
comment on trigger peta_jalan_koneksi_refresh_node on public.peta_jalan_koneksi is
  'Menjaga jumlah ruas, status simpang, dan node yatim tetap sinkron setelah koneksi berubah.';
