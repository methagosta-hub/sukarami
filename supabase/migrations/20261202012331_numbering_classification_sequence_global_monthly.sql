-- Nomor surat: kode klasifikasi / urutan bulanan desa / kode desa tetap / bulan Romawi / tahun.
-- Nomor baru hanya dikonsumsi ketika row surat_terbit berhasil di-insert atau draft resmi berhasil di-update.
-- Trigger dan perubahan row berjalan dalam transaksi yang sama.

create table if not exists private.urutan_nomor_surat_bulanan (
  desa_id uuid not null references public.desa(id) on delete cascade,
  tahun smallint not null check (tahun between 1900 and 9999),
  bulan smallint not null check (bulan between 1 and 12),
  nomor_terakhir bigint not null default 0 check (nomor_terakhir >= 0),
  diperbarui_pada timestamptz not null default now(),
  constraint urutan_nomor_surat_bulanan_pkey primary key (desa_id, tahun, bulan)
);

alter table private.urutan_nomor_surat_bulanan enable row level security;
revoke all on table private.urutan_nomor_surat_bulanan from public, anon, authenticated;

-- Migrasi awal: jangan mengulang nomor yang pernah dipakai sistem lama.
-- Sistem lama memakai urutan di segmen pertama; format baru memakai segmen kedua.
with sumber as (
  select n.desa_id, n.tahun, n.bulan, max(n.nomor_terakhir)::bigint as nomor_terakhir
  from public.nomor_urut_surat n
  group by n.desa_id, n.tahun, n.bulan

  union all

  select
    s.desa_id,
    extract(year from s.tanggal_surat)::smallint as tahun,
    extract(month from s.tanggal_surat)::smallint as bulan,
    max(
      case
        when s.nomor_surat ~ '^[^/]+/[0-9]+/01[.]2005/[IVX]+/[0-9]{4}$'
          then split_part(s.nomor_surat, '/', 2)::bigint
        when s.nomor_surat ~ '^[0-9]+/[^/]+/'
          then split_part(s.nomor_surat, '/', 1)::bigint
        else null
      end
    ) as nomor_terakhir
  from public.surat_terbit s
  where s.nomor_surat !~ '^DRAFT-'
  group by s.desa_id, extract(year from s.tanggal_surat), extract(month from s.tanggal_surat)
),
gabungan as (
  select desa_id, tahun, bulan, max(nomor_terakhir) as nomor_terakhir
  from sumber
  where nomor_terakhir is not null
  group by desa_id, tahun, bulan
)
insert into private.urutan_nomor_surat_bulanan (desa_id, tahun, bulan, nomor_terakhir)
select desa_id, tahun, bulan, nomor_terakhir
from gabungan
on conflict (desa_id, tahun, bulan) do update
set nomor_terakhir = greatest(
      private.urutan_nomor_surat_bulanan.nomor_terakhir,
      excluded.nomor_terakhir
    ),
    diperbarui_pada = statement_timestamp();

create or replace function private.consume_monthly_letter_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_kode_klasifikasi text;
  v_tahun smallint;
  v_bulan smallint;
  v_bulan_romawi text;
  v_nomor_terakhir bigint;
  v_nomor_berikutnya bigint;
  v_nomor_yang_diharapkan text;
begin
  if tg_op = 'UPDATE' then
    -- Nomor resmi tidak boleh diganti atau dipindahkan ke tanggal/template/desa lain.
    if old.nomor_surat !~ '^DRAFT-' then
      if new.nomor_surat is distinct from old.nomor_surat
        or new.tanggal_surat is distinct from old.tanggal_surat
        or new.templat_surat_id is distinct from old.templat_surat_id
        or new.desa_id is distinct from old.desa_id then
        raise exception 'Nomor resmi, tanggal, template, dan desa pada surat yang sudah bernomor tidak boleh diubah.';
      end if;
      return new;
    end if;

    -- Penyimpanan PDF kerja yang masih memakai nomor DRAFT tidak memakai nomor urut.
    if new.nomor_surat ~ '^DRAFT-' then
      return new;
    end if;
  elsif new.nomor_surat ~ '^DRAFT-' then
    return new;
  end if;

  if new.tanggal_surat is null or new.templat_surat_id is null then
    raise exception 'Tanggal surat dan Master Template wajib tersedia sebelum nomor resmi dibuat.';
  end if;

  select t.kode_klasifikasi
    into v_kode_klasifikasi
  from public.templat_surat t
  join public.klasifikasi_surat k
    on k.kode = t.kode_klasifikasi
   and k.aktif = true
   and k.penanda_placeholder = false
   and k.tingkat >= 2
  where t.id = new.templat_surat_id
    and t.desa_id = new.desa_id
    and t.aktif = true
    and t.diarsipkan_pada is null;

  if not found or nullif(trim(v_kode_klasifikasi), '') is null then
    raise exception 'Kode klasifikasi template tidak aktif atau tidak lagi tersedia pada Master Klasifikasi Surat.';
  end if;

  v_tahun := extract(year from new.tanggal_surat)::smallint;
  v_bulan := extract(month from new.tanggal_surat)::smallint;
  v_bulan_romawi := (array['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'])[v_bulan];

  insert into private.urutan_nomor_surat_bulanan (
    desa_id, tahun, bulan, nomor_terakhir, diperbarui_pada
  )
  values (new.desa_id, v_tahun, v_bulan, 0, statement_timestamp())
  on conflict (desa_id, tahun, bulan) do nothing;

  select n.nomor_terakhir
    into v_nomor_terakhir
  from private.urutan_nomor_surat_bulanan n
  where n.desa_id = new.desa_id
    and n.tahun = v_tahun
    and n.bulan = v_bulan
  for update;

  v_nomor_berikutnya := v_nomor_terakhir + 1;
  v_nomor_yang_diharapkan :=
    v_kode_klasifikasi || '/' ||
    case when length(v_nomor_berikutnya::text) < 3
      then lpad(v_nomor_berikutnya::text, 3, '0')
      else v_nomor_berikutnya::text
    end || '/' ||
    '01.2005' || '/' ||
    v_bulan_romawi || '/' ||
    v_tahun::text;

  if new.nomor_surat is distinct from v_nomor_yang_diharapkan then
    raise exception
      'Nomor surat berubah karena nomor urut bulanan telah dipakai surat lain. Nomor yang tersedia sekarang: % . Ulangi proses ekspor PDF.',
      v_nomor_yang_diharapkan
      using errcode = '23505';
  end if;

  update private.urutan_nomor_surat_bulanan
  set nomor_terakhir = v_nomor_berikutnya,
      diperbarui_pada = statement_timestamp()
  where desa_id = new.desa_id
    and tahun = v_tahun
    and bulan = v_bulan;

  return new;
end;
$function$;

revoke all on function private.consume_monthly_letter_number() from public, anon, authenticated;

drop trigger if exists trg_consume_monthly_letter_number on public.surat_terbit;
create trigger trg_consume_monthly_letter_number
before insert or update of nomor_surat, tanggal_surat, templat_surat_id, desa_id
on public.surat_terbit
for each row
execute function private.consume_monthly_letter_number();

create or replace function public.pratinjau_nomor_surat(
  p_templat_id uuid,
  p_tanggal_surat date
)
returns text
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor_id uuid;
  v_desa_id uuid;
  v_kode text;
  v_nomor_terakhir bigint;
  v_bulan integer;
  v_tahun smallint;
  v_angka text;
  v_bulan_romawi text;
begin
  select u.id, u.desa_id
    into v_actor_id, v_desa_id
  from public.pengguna u
  where u.auth_user_id = (select auth.uid())
    and u.status_akun = 'aktif'
  limit 1;

  if v_actor_id is null
    or not private.has_active_village_role(
      v_desa_id,
      array[
        'administrator_platform','kepala_desa','sekretaris_desa',
        'kasi_pemerintahan','operator_desa','petugas_pelayanan'
      ]::text[]
    ) then
    raise exception 'Akun tidak memiliki kewenangan melihat nomor surat.';
  end if;

  if p_tanggal_surat is null then
    raise exception 'Tanggal surat wajib dipilih.';
  end if;

  select t.kode_klasifikasi
    into v_kode
  from public.templat_surat t
  join public.klasifikasi_surat k
    on k.kode = t.kode_klasifikasi
   and k.aktif = true
   and k.penanda_placeholder = false
   and k.tingkat >= 2
  where t.id = p_templat_id
    and t.desa_id = v_desa_id
    and t.aktif = true
    and t.diarsipkan_pada is null;

  if not found then
    raise exception 'Template tidak aktif atau kode klasifikasinya tidak tersedia pada Master Klasifikasi Surat.';
  end if;

  v_bulan := extract(month from p_tanggal_surat)::integer;
  v_tahun := extract(year from p_tanggal_surat)::smallint;

  select n.nomor_terakhir
    into v_nomor_terakhir
  from private.urutan_nomor_surat_bulanan n
  where n.desa_id = v_desa_id
    and n.tahun = v_tahun
    and n.bulan = v_bulan;

  v_nomor_terakhir := coalesce(v_nomor_terakhir, 0);
  v_angka := case when length((v_nomor_terakhir + 1)::text) < 3
    then lpad((v_nomor_terakhir + 1)::text, 3, '0')
    else (v_nomor_terakhir + 1)::text
  end;
  v_bulan_romawi := (array['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'])[v_bulan];

  return v_kode || '/' || v_angka || '/01.2005/' || v_bulan_romawi || '/' || v_tahun::text;
end;
$function$;

revoke all on function public.pratinjau_nomor_surat(uuid, date) from public, anon;
grant execute on function public.pratinjau_nomor_surat(uuid, date) to authenticated;

-- Fungsi lama menaikkan nomor sebelum PDF dibuat. Matikan endpoint tersebut;
-- semua alokasi resmi sekarang dijalankan oleh trigger dalam transaksi simpan surat.
revoke all on function public.alokasikan_nomor_surat(uuid, date) from public, anon, authenticated;
