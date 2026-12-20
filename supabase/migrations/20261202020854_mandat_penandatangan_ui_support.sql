-- Akses kandidat mandat dan ruang daftar penandatangan untuk perangkat penerima mandat.
create or replace function public.daftar_penerima_mandat_penandatangan(
  p_desa_id uuid
)
returns table (
  pengguna_id uuid,
  nama_lengkap text,
  kode_jabatan text,
  nama_jabatan text
)
language sql
stable
security definer
set search_path = ''
as $function$
  select
    u.id,
    u.nama_lengkap,
    coalesce(j.kode_jabatan, 'perangkat_desa'),
    coalesce(j.nama_jabatan, 'Perangkat Desa')
  from public.pengguna actor
  join public.perangkat_desa pd
    on pd.desa_id = actor.desa_id
   and pd.status_kepegawaian = 'aktif'
  join public.pengguna u
    on u.id = pd.pengguna_id
   and u.desa_id = pd.desa_id
   and u.status_akun = 'aktif'
  left join public.jabatan j
    on j.id = pd.jabatan_id
   and j.desa_id = pd.desa_id
   and j.aktif = true
  where actor.auth_user_id = (select auth.uid())
    and actor.desa_id = p_desa_id
    and actor.status_akun = 'aktif'
    and private.has_active_village_role(p_desa_id, array['kepala_desa']::text[])
    and u.id <> actor.id
  order by j.tingkat_jabatan nulls last, u.nama_lengkap;
$function$;

revoke all on function public.daftar_penerima_mandat_penandatangan(uuid) from public, anon;
grant execute on function public.daftar_penerima_mandat_penandatangan(uuid) to authenticated;

create or replace function public.daftar_pejabat_pengganti_penandatangan(
  p_desa_id uuid,
  p_templat_surat_id uuid default null
)
returns table (
  mandat_id uuid,
  pengguna_id uuid,
  nama_lengkap text,
  kode_peran text,
  nama_peran text,
  pejabat_yang_diatasnamakan_id uuid,
  nama_pejabat_yang_diatasnamakan text,
  jenis_pelimpahan text,
  nomor_dasar text,
  tanggal_dasar date,
  berlaku_mulai date,
  berlaku_sampai date,
  bukti_path text,
  seluruh_template boolean,
  templat_surat_ids uuid[]
)
language sql
stable
security definer
set search_path = ''
as $function$
  select
    m.id,
    penerima.id,
    penerima.nama_lengkap,
    coalesce(j.kode_jabatan, 'perangkat_desa'),
    coalesce(j.nama_jabatan, 'Perangkat Desa'),
    pemberi.id,
    pemberi.nama_lengkap,
    m.jenis_pelimpahan,
    m.nomor_dasar,
    m.tanggal_dasar,
    m.berlaku_mulai,
    m.berlaku_sampai,
    m.bukti_path,
    m.seluruh_template,
    m.templat_surat_ids
  from public.pengguna actor
  join public.mandat_penandatangan_surat m
    on m.desa_id = actor.desa_id
  join public.pengguna penerima
    on penerima.id = m.penerima_pengguna_id
   and penerima.desa_id = m.desa_id
   and penerima.status_akun = 'aktif'
  join public.perangkat_desa pd
    on pd.pengguna_id = penerima.id
   and pd.desa_id = m.desa_id
   and pd.status_kepegawaian = 'aktif'
  left join public.jabatan j
    on j.id = pd.jabatan_id and j.desa_id = m.desa_id and j.aktif = true
  join public.pengguna pemberi
    on pemberi.id = m.pemberi_pengguna_id
   and pemberi.desa_id = m.desa_id
   and pemberi.status_akun = 'aktif'
  where actor.auth_user_id = (select auth.uid())
    and actor.desa_id = p_desa_id
    and actor.status_akun = 'aktif'
    and (
      private.has_active_village_role(
        p_desa_id,
        array['administrator_platform','kepala_desa','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan']::text[]
      )
      or (
        actor.id = m.penerima_pengguna_id
        and private.mandat_penandatangan_valid(
          m.id,m.desa_id,m.penerima_pengguna_id,m.pemberi_pengguna_id,
          case when m.seluruh_template then null else p_templat_surat_id end
        )
      )
    )
    and m.status = 'aktif'
    and m.berlaku_mulai <= current_date
    and (m.berlaku_sampai is null or m.berlaku_sampai >= current_date)
    and (
      m.seluruh_template
      or p_templat_surat_id is null
      or p_templat_surat_id = any(m.templat_surat_ids)
    )
    and private.mandat_penandatangan_valid(
      m.id, m.desa_id, m.penerima_pengguna_id, m.pemberi_pengguna_id, p_templat_surat_id
    )
  order by penerima.nama_lengkap, m.diperbarui_pada desc;
$function$;

revoke all on function public.daftar_pejabat_pengganti_penandatangan(uuid,uuid) from public, anon;
grant execute on function public.daftar_pejabat_pengganti_penandatangan(uuid,uuid) to authenticated;

-- Ketika halaman menampilkan daftar semua mandat aktif, p_template NULL
-- berarti validasi salah satu template dalam cakupan mandat, bukan menolak
-- seluruh mandat yang dibatasi ke template tertentu.
create or replace function private.mandat_penandatangan_valid(
  p_mandat_id uuid,
  p_desa_id uuid,
  p_penerima_pengguna_id uuid,
  p_pemberi_pengguna_id uuid,
  p_templat_surat_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.mandat_penandatangan_surat m
    join public.pengguna penerima
      on penerima.id = m.penerima_pengguna_id
     and penerima.desa_id = m.desa_id
     and penerima.status_akun = 'aktif'
    join public.perangkat_desa pd
      on pd.pengguna_id = penerima.id
     and pd.desa_id = m.desa_id
     and pd.status_kepegawaian = 'aktif'
    join public.pengguna pemberi
      on pemberi.id = m.pemberi_pengguna_id
     and pemberi.desa_id = m.desa_id
     and pemberi.status_akun = 'aktif'
    where m.id = p_mandat_id
      and m.desa_id = p_desa_id
      and m.penerima_pengguna_id = p_penerima_pengguna_id
      and m.pemberi_pengguna_id = p_pemberi_pengguna_id
      and m.status = 'aktif'
      and m.berlaku_mulai <= current_date
      and (m.berlaku_sampai is null or m.berlaku_sampai >= current_date)
      and (
        m.seluruh_template
        or (
          p_templat_surat_id is not null
          and p_templat_surat_id = any(m.templat_surat_ids)
        )
        or (
          p_templat_surat_id is null
          and exists (
            select 1
            from unnest(m.templat_surat_ids) as scoped(template_id)
            join public.templat_surat t
              on t.id = scoped.template_id
             and t.desa_id = m.desa_id
             and t.aktif = true
             and t.diarsipkan_pada is null
          )
        )
      )
      and private.user_has_active_village_role(
        m.desa_id, m.pemberi_pengguna_id, array['kepala_desa']::text[]
      )
      and exists (
        select 1 from storage.objects o
        where o.bucket_id = 'arsip-surat-private'
          and o.name = m.bukti_path
      )
  );
$function$;

revoke all on function private.mandat_penandatangan_valid(uuid,uuid,uuid,uuid,uuid) from public, anon;
grant execute on function private.mandat_penandatangan_valid(uuid,uuid,uuid,uuid,uuid) to authenticated;
