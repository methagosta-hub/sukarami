-- Public homepage summary: expose aggregate demographic numbers only.
-- Personal identifiers and resident-level records are never returned by this RPC.

update public.desa
set luas_wilayah_ha = 11083,
    diperbarui_pada = now()
where slug = 'bandar-jaya';

create or replace function public.get_public_bandar_jaya_statistics()
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public
as $function$
  with desa_ref as (
    select id, luas_wilayah_ha
    from public.desa
    where slug = 'bandar-jaya'
      and aktif = true
    limit 1
  ),
  penduduk_aktif as (
    select p.id, p.desa_id, p.wilayah_id, p.jenis_kelamin,
           p.pekerjaan, p.pendidikan_terakhir, p.rw, p.diperbarui_pada
    from public.penduduk p
    join desa_ref d on d.id = p.desa_id
    where p.status_penduduk = 'aktif'
  ),
  dusun_aktif as (
    select w.id, w.nama_wilayah
    from public.wilayah_administratif w
    join desa_ref d on d.id = w.desa_id
    where w.jenis_wilayah = 'dusun'
      and w.aktif = true
  ),
  rt_aktif as (
    select rt.id, rt.nama_wilayah as nama_rt, dusun.nama_wilayah as nama_dusun
    from public.wilayah_administratif rt
    join desa_ref d on d.id = rt.desa_id
    join dusun_aktif dusun on dusun.id = rt.wilayah_induk_id
    where rt.jenis_wilayah = 'rt'
      and rt.aktif = true
  ),
  distribusi_rt as (
    select
      rt.nama_dusun as dusun,
      rt.nama_rt as rt,
      count(p.id)::int as jumlah_penduduk
    from rt_aktif rt
    left join penduduk_aktif p on p.wilayah_id = rt.id
    group by rt.id, rt.nama_dusun, rt.nama_rt

    union all

    select
      'Wilayah belum terpetakan'::text as dusun,
      'RT belum diisi'::text as rt,
      count(*)::int as jumlah_penduduk
    from penduduk_aktif p
    where not exists (select 1 from rt_aktif rt where rt.id = p.wilayah_id)
    having count(*) > 0
  ),
  distribusi_gender as (
    select coalesce(nullif(btrim(jenis_kelamin), ''), 'Belum diisi') as label,
           count(*)::int as jumlah
    from penduduk_aktif
    group by 1
  ),
  distribusi_pekerjaan as (
    select coalesce(nullif(btrim(pekerjaan), ''), 'Belum diisi') as label,
           count(*)::int as jumlah
    from penduduk_aktif
    group by 1
  ),
  distribusi_pendidikan as (
    select coalesce(nullif(btrim(pendidikan_terakhir), ''), 'Belum diisi') as label,
           count(*)::int as jumlah
    from penduduk_aktif
    group by 1
  )
  select jsonb_build_object(
    'jumlah_penduduk',
      (select count(*)::int from penduduk_aktif),
    'luas_wilayah_ha',
      (select luas_wilayah_ha from desa_ref),
    'jumlah_dusun',
      (select count(*)::int from dusun_aktif),
    'jumlah_rt',
      (select count(*)::int from rt_aktif),
    'jumlah_rw',
      (select count(distinct nullif(btrim(rw), ''))::int from penduduk_aktif),
    'jenis_kelamin',
      coalesce((
        select jsonb_agg(jsonb_build_object('label', label, 'jumlah', jumlah) order by jumlah desc, label)
        from distribusi_gender
      ), '[]'::jsonb),
    'pekerjaan',
      coalesce((
        select jsonb_agg(jsonb_build_object('label', label, 'jumlah', jumlah) order by jumlah desc, label)
        from distribusi_pekerjaan
      ), '[]'::jsonb),
    'pendidikan',
      coalesce((
        select jsonb_agg(jsonb_build_object('label', label, 'jumlah', jumlah) order by jumlah desc, label)
        from distribusi_pendidikan
      ), '[]'::jsonb),
    'penduduk_per_rt',
      coalesce((
        select jsonb_agg(
          jsonb_build_object('dusun', dusun, 'rt', rt, 'jumlah_penduduk', jumlah_penduduk)
          order by dusun, rt
        )
        from distribusi_rt
      ), '[]'::jsonb),
    'diperbarui_pada',
      (select max(diperbarui_pada) from penduduk_aktif)
  );
$function$;

revoke all on function public.get_public_bandar_jaya_statistics() from public;
revoke all on function public.get_public_bandar_jaya_statistics() from anon, authenticated;
grant execute on function public.get_public_bandar_jaya_statistics() to anon, authenticated;
