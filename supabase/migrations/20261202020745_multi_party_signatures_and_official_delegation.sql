
 Konfigurasi banyak pihak penanda tangan disimpan di konfigurasi_tampilan
-- versi_templat_surat; token nama_pihak_kesatu/jabatan_pihak_kesatu dst.
-- akan disinkronkan oleh refresh_layanan_formulir_multi_template yang sudah ada.
--
-- Delegasi resmi pejabat disimpan terpisah dari pihak yang menandatangani berita acara.
-- Status aktif hanya dapat dibuat oleh Kepala Desa yang memberi mandat, dengan bukti PDF.

create table if not exists public.mandat_penandatangan_surat (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  pemberi_pengguna_id uuid not null references public.pengguna(id) on delete restrict,
  penerima_pengguna_id uuid not null references public.pengguna(id) on delete restrict,
  jenis_pelimpahan text not null default 'a_n'
    check (jenis_pelimpahan in ('a_n')),
  jabatan_diatasnamakan text not null default 'Kepala Desa',
  nomor_dasar text not null,
  tanggal_dasar date not null,
  bukti_path text not null,
  berlaku_mulai date not null,
  berlaku_sampai date,
  seluruh_template boolean not null default true,
  templat_surat_ids uuid[] not null default '{}'::uuid[],
  status text not null default 'aktif' check (status in ('aktif','dicabut')),
  catatan text,
  dibuat_oleh uuid not null references public.pengguna(id) on delete restrict,
  disahkan_oleh uuid not null references public.pengguna(id) on delete restrict,
  disahkan_pada timestamptz not null default now(),
  dicabut_oleh uuid references public.pengguna(id) on delete set null,
  dicabut_pada timestamptz,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  constraint mandat_penandatangan_pihak_berbeda_check
    check (pemberi_pengguna_id <> penerima_pengguna_id),
  constraint mandat_penandatangan_tanggal_check
    check (berlaku_sampai is null or berlaku_sampai >= berlaku_mulai),
  constraint mandat_penandatangan_template_scope_check
    check (seluruh_template or cardinality(templat_surat_ids) > 0),
  constraint mandat_penandatangan_dasar_check
    check (length(trim(nomor_dasar)) > 0 and length(trim(bukti_path)) > 0)
);

create index if not exists mandat_penandatangan_aktif_penerima_idx
  on public.mandat_penandatangan_surat (desa_id, penerima_pengguna_id, berlaku_mulai, berlaku_sampai)
  where status = 'aktif';

create index if not exists mandat_penandatangan_pemberi_idx
  on public.mandat_penandatangan_surat (desa_id, pemberi_pengguna_id, status);

alter table public.mandat_penandatangan_surat enable row level security;
revoke all on table public.mandat_penandatangan_surat from public, anon;
revoke insert, update, delete on table public.mandat_penandatangan_surat from authenticated;
grant select on table public.mandat_penandatangan_surat to authenticated;

drop policy if exists mandat_penandatangan_select_staff on public.mandat_penandatangan_surat;
create policy mandat_penandatangan_select_staff
on public.mandat_penandatangan_surat
for select to authenticated
using (
  private.has_active_village_role(
    desa_id,
    array['administrator_platform','kepala_desa','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan']::text[]
  )
);

alter table public.alur_penandatanganan_surat
  add column if not exists mandat_penandatangan_id uuid
    references public.mandat_penandatangan_surat(id) on delete restrict,
  add column if not exists pejabat_yang_diatasnamakan_id uuid
    references public.pengguna(id) on delete restrict,
  add column if not exists jenis_pelimpahan text,
  add column if not exists nomor_dasar_pelimpahan text;

alter table public.alur_penandatanganan_surat
  drop constraint if exists alur_penandatangan_jenis_pelimpahan_check;
alter table public.alur_penandatanganan_surat
  add constraint alur_penandatangan_jenis_pelimpahan_check
  check (jenis_pelimpahan is null or jenis_pelimpahan in ('a_n'));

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
        or (p_templat_surat_id is not null and p_templat_surat_id = any(m.templat_surat_ids))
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

create or replace function public.simpan_mandat_penandatangan_surat(
  p_penerima_pengguna_id uuid,
  p_nomor_dasar text,
  p_tanggal_dasar date,
  p_bukti_path text,
  p_berlaku_mulai date,
  p_berlaku_sampai date default null,
  p_seluruh_template boolean default true,
  p_templat_surat_ids uuid[] default '{}'::uuid[],
  p_catatan text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor_id uuid;
  v_desa_id uuid;
  v_id uuid;
  v_templates uuid[] := coalesce(p_templat_surat_ids, '{}'::uuid[]);
begin
  select u.id, u.desa_id
    into v_actor_id, v_desa_id
  from public.pengguna u
  where u.auth_user_id = (select auth.uid())
    and u.status_akun = 'aktif'
  limit 1;

  if v_actor_id is null
    or not private.has_active_village_role(v_desa_id, array['kepala_desa']::text[]) then
    raise exception 'Hanya Kepala Desa aktif yang dapat menerbitkan mandat atas nama Kepala Desa.';
  end if;

  if p_penerima_pengguna_id is null or p_penerima_pengguna_id = v_actor_id then
    raise exception 'Pilih perangkat desa lain sebagai penerima mandat.';
  end if;

  if not exists (
    select 1
    from public.pengguna u
    join public.perangkat_desa pd
      on pd.pengguna_id = u.id and pd.desa_id = u.desa_id
    where u.id = p_penerima_pengguna_id
      and u.desa_id = v_desa_id
      and u.status_akun = 'aktif'
      and pd.status_kepegawaian = 'aktif'
  ) then
    raise exception 'Penerima mandat harus merupakan perangkat desa dengan akun dan status kepegawaian aktif.';
  end if;

  if nullif(trim(coalesce(p_nomor_dasar,'')), '') is null
    or p_tanggal_dasar is null
    or p_tanggal_dasar > current_date then
    raise exception 'Nomor dan tanggal dasar penugasan wajib diisi dengan tanggal yang sah.';
  end if;

  if p_bukti_path is null
    or split_part(p_bukti_path, '/', 1) <> v_desa_id::text
    or split_part(p_bukti_path, '/', 2) !~ '^[0-9]{4}$'
    or lower(storage.extension(p_bukti_path)) <> 'pdf'
    or not exists (
      select 1 from storage.objects o
      where o.bucket_id = 'arsip-surat-private' and o.name = p_bukti_path
    ) then
    raise exception 'Unggah bukti mandat PDF ke arsip privat desa sebelum menyimpan mandat.';
  end if;

  if p_berlaku_mulai is null
    or (p_berlaku_sampai is not null and p_berlaku_sampai < p_berlaku_mulai) then
    raise exception 'Rentang masa berlaku mandat tidak sah.';
  end if;

  if not p_seluruh_template and cardinality(v_templates) = 0 then
    raise exception 'Pilih minimal satu Master Template atau aktifkan cakupan semua surat.';
  end if;

  if cardinality(v_templates) > 0 and exists (
    select 1
    from unnest(v_templates) as t(id)
    left join public.templat_surat x
      on x.id = t.id and x.desa_id = v_desa_id and x.aktif = true and x.diarsipkan_pada is null
    where x.id is null
  ) then
    raise exception 'Salah satu Master Template yang dipilih tidak aktif atau bukan milik desa ini.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_desa_id::text || ':' || v_actor_id::text, 0)
  );

  if exists (
    select 1
    from public.mandat_penandatangan_surat m
    where m.desa_id = v_desa_id
      and m.pemberi_pengguna_id = v_actor_id
      and m.status = 'aktif'
      and daterange(m.berlaku_mulai, m.berlaku_sampai, '[]')
          && daterange(p_berlaku_mulai, p_berlaku_sampai, '[]')
      and (
        m.seluruh_template
        or p_seluruh_template
        or m.templat_surat_ids && v_templates
      )
  ) then
    raise exception 'Sudah ada mandat aktif yang cakupan surat dan masa berlakunya bertumpang tindih. Cabut atau ubah mandat lama terlebih dahulu.';
  end if;

  insert into public.mandat_penandatangan_surat (
    desa_id, pemberi_pengguna_id, penerima_pengguna_id, jenis_pelimpahan,
    jabatan_diatasnamakan, nomor_dasar, tanggal_dasar, bukti_path,
    berlaku_mulai, berlaku_sampai, seluruh_template, templat_surat_ids,
    status, catatan, dibuat_oleh, disahkan_oleh, disahkan_pada
  ) values (
    v_desa_id, v_actor_id, p_penerima_pengguna_id, 'a_n',
    'Kepala Desa', trim(p_nomor_dasar), p_tanggal_dasar, p_bukti_path,
    p_berlaku_mulai, p_berlaku_sampai, coalesce(p_seluruh_template,true), v_templates,
    'aktif', nullif(trim(coalesce(p_catatan,'')),''), v_actor_id, v_actor_id, statement_timestamp()
  )
  returning id into v_id;

  return v_id;
end;
$function$;

revoke all on function public.simpan_mandat_penandatangan_surat(uuid,text,date,text,date,date,boolean,uuid[],text) from public, anon;
grant execute on function public.simpan_mandat_penandatangan_surat(uuid,text,date,text,date,date,boolean,uuid[],text) to authenticated;

create or replace function public.cabut_mandat_penandatangan_surat(
  p_mandat_id uuid,
  p_alasan text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor_id uuid;
  v_desa_id uuid;
begin
  select u.id, u.desa_id into v_actor_id, v_desa_id
  from public.pengguna u
  where u.auth_user_id = (select auth.uid())
    and u.status_akun = 'aktif'
  limit 1;

  if v_actor_id is null
    or not private.has_active_village_role(v_desa_id, array['kepala_desa','administrator_platform']::text[]) then
    raise exception 'Hanya Kepala Desa atau Administrator Platform yang dapat mencabut mandat.';
  end if;

  if nullif(trim(coalesce(p_alasan,'')), '') is null then
    raise exception 'Alasan pencabutan mandat wajib diisi.';
  end if;

  update public.mandat_penandatangan_surat m
  set status = 'dicabut',
      catatan = concat_ws(E'\n', nullif(m.catatan,''), 'PENCABUTAN: ' || trim(p_alasan)),
      dicabut_oleh = v_actor_id,
      dicabut_pada = statement_timestamp(),
      diperbarui_pada = statement_timestamp()
  where m.id = p_mandat_id
    and m.desa_id = v_desa_id
    and m.status = 'aktif'
    and (
      m.pemberi_pengguna_id = v_actor_id
      or private.has_active_village_role(v_desa_id, array['administrator_platform']::text[])
    );

  if not found then
    raise exception 'Mandat aktif tidak ditemukan atau Anda tidak berwenang mencabutnya.';
  end if;

  return p_mandat_id;
end;
$function$;

revoke all on function public.cabut_mandat_penandatangan_surat(uuid,text) from public, anon;
grant execute on function public.cabut_mandat_penandatangan_surat(uuid,text) to authenticated;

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
    and private.has_active_village_role(
      p_desa_id,
      array['administrator_platform','kepala_desa','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan']::text[]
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

create or replace function public.ajukan_penandatanganan_surat_dengan_mandat(
  p_surat_terbit_id uuid,
  p_pejabat_penandatangan_id uuid,
  p_mandat_id uuid,
  p_catatan text default null
)
returns uuid
language plpgsql
set search_path = ''
as $function$
declare
  v_actor_id uuid;
  v_desa_id uuid;
  v_letter public.surat_terbit%rowtype;
  v_mandat public.mandat_penandatangan_surat%rowtype;
  v_flow_id uuid;
  v_event_time timestamptz := clock_timestamp();
begin
  select u.id,u.desa_id into v_actor_id,v_desa_id
  from public.pengguna u
  where u.auth_user_id=(select auth.uid()) and u.status_akun='aktif'
  limit 1;

  if v_actor_id is null or not private.has_active_village_role(
    v_desa_id,
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan']::text[]
  ) then
    raise exception 'Peran Anda tidak diizinkan mengajukan surat untuk penandatanganan.';
  end if;

  select * into v_letter
  from public.surat_terbit letter
  where letter.id=p_surat_terbit_id and letter.desa_id=v_desa_id
  for update;

  if not found then raise exception 'Surat tidak ditemukan pada desa ini.'; end if;
  if v_letter.status_tanda_tangan <> 'belum_ditandatangani'
    or coalesce(v_letter.file_path,'')=''
    or coalesce(v_letter.hash_dokumen,'') !~ '^[0-9a-fA-F]{64}$' then
    raise exception 'Surat belum memiliki PDF final dan hash dokumen yang valid, atau sudah ditandatangani/dibatalkan.';
  end if;

  select * into v_mandat
  from public.mandat_penandatangan_surat m
  where m.id=p_mandat_id and m.desa_id=v_desa_id
  for update;

  if not found or not private.mandat_penandatangan_valid(
    p_mandat_id,v_desa_id,p_pejabat_penandatangan_id,v_mandat.pemberi_pengguna_id,v_letter.templat_surat_id
  ) then
    raise exception 'Mandat pengganti tidak aktif, kedaluwarsa, di luar cakupan template, atau bukti mandat tidak tersedia.';
  end if;

  perform set_config('app.penandatanganan_workflow','on',true);

  insert into public.alur_penandatanganan_surat (
    desa_id,surat_terbit_id,status,pejabat_penandatangan_id,
    mandat_penandatangan_id,pejabat_yang_diatasnamakan_id,
    jenis_pelimpahan,nomor_dasar_pelimpahan,
    diajukan_oleh,diajukan_pada,catatan_pengajuan,
    naskah_path,naskah_hash,dibuat_pada,diperbarui_pada
  ) values (
    v_desa_id,p_surat_terbit_id,'diajukan',p_pejabat_penandatangan_id,
    v_mandat.id,v_mandat.pemberi_pengguna_id,
    v_mandat.jenis_pelimpahan,v_mandat.nomor_dasar,
    v_actor_id,v_event_time,nullif(trim(coalesce(p_catatan,'')), ''),
    v_letter.file_path,lower(v_letter.hash_dokumen),v_event_time,v_event_time
  ) returning id into v_flow_id;

  insert into public.riwayat_penandatanganan_surat (
    desa_id,alur_penandatanganan_id,surat_terbit_id,tindakan,
    status_sebelumnya,status_baru,dilakukan_oleh,catatan,detail,dilakukan_pada
  ) values (
    v_desa_id,v_flow_id,p_surat_terbit_id,'diajukan',
    null,'diajukan',v_actor_id,
    coalesce(nullif(trim(coalesce(p_catatan,'')),''),'Surat diajukan untuk pemeriksaan dengan mandat penandatangan.'),
    jsonb_build_object(
      'naskah_hash',lower(v_letter.hash_dokumen),
      'mandat_id',v_mandat.id,
      'pejabat_yang_diatasnamakan_id',v_mandat.pemberi_pengguna_id,
      'jenis_pelimpahan',v_mandat.jenis_pelimpahan,
      'nomor_dasar',v_mandat.nomor_dasar,
      'tanggal_dasar',v_mandat.tanggal_dasar,
      'bukti_path',v_mandat.bukti_path
    ),
    v_event_time
  );

  perform set_config('app.penandatanganan_workflow','off',true);
  return v_flow_id;
end;
$function$;

revoke all on function public.ajukan_penandatanganan_surat_dengan_mandat(uuid,uuid,uuid,text) from public, anon;
grant execute on function public.ajukan_penandatanganan_surat_dengan_mandat(uuid,uuid,uuid,text) to authenticated;

-- RLS inserts/updates tetap dibatasi pada alur yang cocok dengan mandat aktif.
drop policy if exists alur_penandatangan_insert_staff on public.alur_penandatanganan_surat;
create policy alur_penandatangan_insert_staff
on public.alur_penandatanganan_surat
for insert to authenticated
with check (
  private.has_active_village_role(
    desa_id,
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan','operator_desa','petugas_pelayanan']::text[]
  )
  and (
    (
      mandat_penandatangan_id is null
      and pejabat_yang_diatasnamakan_id is null
      and private.user_has_active_village_role(
        desa_id,pejabat_penandatangan_id,array['kepala_desa','sekretaris_desa']::text[]
      )
    )
    or
    (
      mandat_penandatangan_id is not null
      and pejabat_yang_diatasnamakan_id is not null
      and private.mandat_penandatangan_valid(
        mandat_penandatangan_id,desa_id,pejabat_penandatangan_id,
        pejabat_yang_diatasnamakan_id,
        (select s.templat_surat_id from public.surat_terbit s where s.id=alur_penandatanganan_surat.surat_terbit_id and s.desa_id=alur_penandatanganan_surat.desa_id)
      )
    )
  )
  and exists (
    select 1 from public.surat_terbit letter
    where letter.id=alur_penandatanganan_surat.surat_terbit_id
      and letter.desa_id=alur_penandatanganan_surat.desa_id
      and letter.status_tanda_tangan='belum_ditandatangani'
      and coalesce(letter.file_path,'')<>''
      and coalesce(letter.hash_dokumen,'')<>''
      and letter.hash_dokumen=alur_penandatanganan_surat.naskah_hash
      and letter.file_path=alur_penandatanganan_surat.naskah_path
  )
  and exists (
    select 1 from public.pengguna actor
    where actor.id=alur_penandatanganan_surat.diajukan_oleh
      and actor.auth_user_id=(select auth.uid())
      and actor.desa_id=alur_penandatanganan_surat.desa_id
      and actor.status_akun='aktif'
  )
);

drop policy if exists alur_penandatangan_update_signer_or_reviewer on public.alur_penandatanganan_surat;
create policy alur_penandatangan_update_signer_or_reviewer
on public.alur_penandatanganan_surat
for update to authenticated
using (
  (
    status='siap_ditandatangani'
    and pejabat_penandatangan_id=(
      select u.id from public.pengguna u
      where u.auth_user_id=(select auth.uid())
        and u.desa_id=alur_penandatanganan_surat.desa_id
        and u.status_akun='aktif'
      limit 1
    )
    and (
      private.has_active_village_role(desa_id,array['kepala_desa','sekretaris_desa']::text[])
      or (
        mandat_penandatangan_id is not null
        and private.mandat_penandatangan_valid(
          mandat_penandatangan_id,desa_id,pejabat_penandatangan_id,
          pejabat_yang_diatasnamakan_id,
          (select s.templat_surat_id from public.surat_terbit s where s.id=alur_penandatanganan_surat.surat_terbit_id and s.desa_id=alur_penandatanganan_surat.desa_id)
        )
      )
    )
  )
  or (
    status='diajukan'
    and private.has_active_village_role(desa_id,array['administrator_platform','sekretaris_desa','kasi_pemerintahan']::text[])
  )
)
with check (
  (
    status='ditandatangani_fisik'
    and metode_tanda_tangan='fisik'
    and ditandatangani_oleh=(
      select u.id from public.pengguna u
      where u.auth_user_id=(select auth.uid())
        and u.desa_id=alur_penandatanganan_surat.desa_id
        and u.status_akun='aktif'
      limit 1
    )
    and file_ttd_path is not null
    and hash_file_ttd is not null
    and ditandatangani_pada is not null
    and pejabat_penandatangan_id=(
      select u.id from public.pengguna u
      where u.auth_user_id=(select auth.uid())
        and u.desa_id=alur_penandatanganan_surat.desa_id
        and u.status_akun='aktif'
      limit 1
    )
    and (
      private.has_active_village_role(desa_id,array['kepala_desa','sekretaris_desa']::text[])
      or (
        mandat_penandatangan_id is not null
        and private.mandat_penandatangan_valid(
          mandat_penandatangan_id,desa_id,pejabat_penandatangan_id,
          pejabat_yang_diatasnamakan_id,
          (select s.templat_surat_id from public.surat_terbit s where s.id=alur_penandatanganan_surat.surat_terbit_id and s.desa_id=alur_penandatanganan_surat.desa_id)
        )
      )
    )
  )
  or (
    status=any(array['siap_ditandatangani','perlu_perbaikan','ditolak']::text[])
    and private.has_active_village_role(desa_id,array['administrator_platform','sekretaris_desa','kasi_pemerintahan']::text[])
    and diperiksa_oleh=(
      select u.id from public.pengguna u
      where u.auth_user_id=(select auth.uid())
        and u.desa_id=alur_penandatanganan_surat.desa_id
        and u.status_akun='aktif'
      limit 1
    )
  )
);

create or replace function public.tinjau_penandatanganan_surat(
  p_alur_id uuid,
  p_keputusan text,
  p_catatan text default null
)
returns uuid
language plpgsql
set search_path = ''
as $function$
declare
  v_actor_id uuid;
  v_desa_id uuid;
  v_flow public.alur_penandatanganan_surat%rowtype;
  v_letter_template uuid;
begin
  select u.id,u.desa_id into v_actor_id,v_desa_id
  from public.pengguna u
  where u.auth_user_id=(select auth.uid()) and u.status_akun='aktif'
  limit 1;

  if v_actor_id is null or not private.has_active_village_role(
    v_desa_id,array['administrator_platform','sekretaris_desa','kasi_pemerintahan']::text[]
  ) then raise exception 'Hanya pejabat pemeriksa yang berwenang dapat memeriksa surat.'; end if;

  if p_keputusan not in ('siap_ditandatangani','perlu_perbaikan','ditolak') then
    raise exception 'Keputusan pemeriksaan tidak dikenal.';
  end if;
  if p_keputusan in ('perlu_perbaikan','ditolak')
    and nullif(trim(coalesce(p_catatan,'')),'') is null then
    raise exception 'Catatan wajib diisi untuk pengembalian atau penolakan.';
  end if;

  select * into v_flow
  from public.alur_penandatanganan_surat f
  where f.id=p_alur_id and f.desa_id=v_desa_id
  for update;

  if not found or v_flow.status<>'diajukan' then
    raise exception 'Surat tidak ditemukan atau bukan dalam antrean pemeriksaan.';
  end if;

  select s.templat_surat_id into v_letter_template
  from public.surat_terbit s
  where s.id=v_flow.surat_terbit_id and s.desa_id=v_desa_id;

  if p_keputusan='siap_ditandatangani' then
    if v_flow.mandat_penandatangan_id is null then
      if not private.user_has_active_village_role(
        v_desa_id,v_flow.pejabat_penandatangan_id,array['kepala_desa','sekretaris_desa']::text[]
      ) then
        raise exception 'Penugasan pejabat penandatangan sudah tidak aktif. Ajukan kembali kepada pejabat yang aktif.';
      end if;
    elsif not private.mandat_penandatangan_valid(
      v_flow.mandat_penandatangan_id,v_desa_id,v_flow.pejabat_penandatangan_id,
      v_flow.pejabat_yang_diatasnamakan_id,v_letter_template
    ) then
      raise exception 'Mandat penandatangan sudah tidak aktif atau di luar masa/cakupan surat. Minta mandat baru sebelum menyetujui.';
    end if;
  end if;

  perform set_config('app.penandatanganan_workflow','on',true);
  update public.alur_penandatanganan_surat
  set status=p_keputusan,
      diperiksa_oleh=v_actor_id,
      diperiksa_pada=statement_timestamp(),
      catatan_pemeriksaan=nullif(trim(coalesce(p_catatan,'')),''),
      diperbarui_pada=statement_timestamp()
  where id=p_alur_id and desa_id=v_desa_id;

  insert into public.riwayat_penandatanganan_surat(
    desa_id,alur_penandatanganan_id,surat_terbit_id,tindakan,
    status_sebelumnya,status_baru,dilakukan_oleh,catatan,detail
  ) values (
    v_desa_id,p_alur_id,v_flow.surat_terbit_id,p_keputusan,
    v_flow.status,p_keputusan,v_actor_id,
    nullif(trim(coalesce(p_catatan,'')),''),
    jsonb_build_object(
      'mandat_penandatangan_id',v_flow.mandat_penandatangan_id,
      'pejabat_yang_diatasnamakan_id',v_flow.pejabat_yang_diatasnamakan_id,
      'jenis_pelimpahan',v_flow.jenis_pelimpahan,
      'nomor_dasar_pelimpahan',v_flow.nomor_dasar_pelimpahan
    )
  );

  perform set_config('app.penandatanganan_workflow','off',true);
  return p_alur_id;
end;
$function$;

create or replace function public.tandai_penandatanganan_fisik(
  p_alur_id uuid,
  p_file_ttd_path text,
  p_hash_file_ttd text
)
returns uuid
language plpgsql
set search_path = ''
as $function$
declare
  v_actor_id uuid;
  v_desa_id uuid;
  v_flow public.alur_penandatanganan_surat%rowtype;
  v_letter public.surat_terbit%rowtype;
  v_template_id uuid;
begin
  select u.id,u.desa_id into v_actor_id,v_desa_id
  from public.pengguna u
  where u.auth_user_id=(select auth.uid()) and u.status_akun='aktif'
  limit 1;

  if v_actor_id is null then
    raise exception 'Profil pengguna aktif tidak ditemukan.';
  end if;

  if p_hash_file_ttd is null or p_hash_file_ttd !~ '^[0-9a-fA-F]{64}$' then
    raise exception 'Hash berkas tanda tangan tidak valid.';
  end if;

  if split_part(coalesce(p_file_ttd_path,''),'/',1)<>v_desa_id::text
    or split_part(coalesce(p_file_ttd_path,''),'/',2) !~ '^[0-9]{4}$'
    or lower(storage.extension(coalesce(p_file_ttd_path,'')))<>'pdf' then
    raise exception 'Lokasi bukti tanda tangan tidak sesuai struktur penyimpanan desa.';
  end if;

  select * into v_flow
  from public.alur_penandatanganan_surat f
  where f.id=p_alur_id
    and f.desa_id=v_desa_id
    and f.pejabat_penandatangan_id=v_actor_id
  for update;

  if not found or v_flow.status<>'siap_ditandatangani' then
    raise exception 'Surat belum disetujui untuk ditandatangani atau bukan ditugaskan kepada akun Anda.';
  end if;

  select s.templat_surat_id into v_template_id
  from public.surat_terbit s
  where s.id=v_flow.surat_terbit_id and s.desa_id=v_desa_id;

  if v_flow.mandat_penandatangan_id is null then
    if not private.user_has_active_village_role(
      v_desa_id,v_actor_id,array['kepala_desa','sekretaris_desa']::text[]
    ) then
      raise exception 'Akun Anda tidak memiliki kewenangan penandatangan aktif.';
    end if;
  elsif not private.mandat_penandatangan_valid(
    v_flow.mandat_penandatangan_id,v_desa_id,v_actor_id,
    v_flow.pejabat_yang_diatasnamakan_id,v_template_id
  ) then
    raise exception 'Mandat untuk menandatangani surat ini sudah dicabut, kedaluwarsa, atau di luar cakupan.';
  end if;

  select * into v_letter
  from public.surat_terbit letter
  where letter.id=v_flow.surat_terbit_id and letter.desa_id=v_desa_id
  for update;

  if not found
    or v_letter.file_path<>v_flow.naskah_path
    or lower(v_letter.hash_dokumen)<>lower(v_flow.naskah_hash) then
    raise exception 'Naskah asli berubah setelah diajukan. Buat surat final yang baru dan ajukan ulang.';
  end if;

  if not exists (
    select 1 from storage.objects object_row
    where object_row.bucket_id='arsip-surat-private'
      and object_row.name=p_file_ttd_path
  ) then
    raise exception 'PDF hasil tanda tangan belum ditemukan di arsip privat.';
  end if;

  perform set_config('app.penandatanganan_workflow','on',true);
  update public.alur_penandatanganan_surat
  set status='ditandatangani_fisik',
      metode_tanda_tangan='fisik',
      ditandatangani_oleh=v_actor_id,
      ditandatangani_pada=statement_timestamp(),
      file_ttd_path=p_file_ttd_path,
      hash_file_ttd=lower(p_hash_file_ttd),
      diperbarui_pada=statement_timestamp()
  where id=p_alur_id and desa_id=v_desa_id;

  update public.surat_terbit
  set status_tanda_tangan='ditandatangani',
      ditandatangani_oleh=v_actor_id,
      ditandatangani_pada=statement_timestamp()
  where id=v_flow.surat_terbit_id and desa_id=v_desa_id;

  insert into public.riwayat_penandatanganan_surat(
    desa_id,alur_penandatanganan_id,surat_terbit_id,tindakan,
    status_sebelumnya,status_baru,dilakukan_oleh,catatan,detail
  ) values (
    v_desa_id,p_alur_id,v_flow.surat_terbit_id,'ditandatangani_fisik',
    v_flow.status,'ditandatangani_fisik',v_actor_id,
    case when v_flow.mandat_penandatangan_id is null
      then 'Pejabat penandatangan mengonfirmasi tanda tangan fisik dan mengunggah hasil pemindaian.'
      else 'Pejabat pengganti mengonfirmasi tanda tangan fisik berdasarkan mandat tertulis dan mengunggah hasil pemindaian.'
    end,
    jsonb_build_object(
      'file_ttd_path',p_file_ttd_path,
      'hash_file_ttd',lower(p_hash_file_ttd),
      'mandat_penandatangan_id',v_flow.mandat_penandatangan_id,
      'pejabat_yang_diatasnamakan_id',v_flow.pejabat_yang_diatasnamakan_id,
      'jenis_pelimpahan',v_flow.jenis_pelimpahan,
      'nomor_dasar_pelimpahan',v_flow.nomor_dasar_pelimpahan
    )
  );

  perform set_config('app.penandatanganan_workflow','off',true);
  return p_alur_id;
end;
$function$;

revoke all on function public.tinjau_penandatanganan_surat(uuid,text,text) from public, anon;
grant execute on function public.tinjau_penandatanganan_surat(uuid,text,text) to authenticated;
revoke all on function public.tandai_penandatanganan_fisik(uuid,text,text) from public, anon;
grant execute on function public.tandai_penandatanganan_fisik(uuid,text,text) to authenticated;

-- Perangkat penerima mandat boleh membuka antrean dan bukti hanya untuk
-- penugasan yang memang diberikan kepadanya.
create or replace function private.current_user_has_valid_mandat_penandatangan(
  p_desa_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.pengguna actor
    join public.mandat_penandatangan_surat m
      on m.desa_id = actor.desa_id
     and m.penerima_pengguna_id = actor.id
    where actor.auth_user_id = (select auth.uid())
      and actor.desa_id = p_desa_id
      and actor.status_akun = 'aktif'
      and m.status = 'aktif'
      and m.berlaku_mulai <= current_date
      and (m.berlaku_sampai is null or m.berlaku_sampai >= current_date)
      and (
        (m.seluruh_template and private.mandat_penandatangan_valid(
          m.id, m.desa_id, m.penerima_pengguna_id, m.pemberi_pengguna_id, null
        ))
        or exists (
          select 1
          from unnest(m.templat_surat_ids) as scoped(template_id)
          where private.mandat_penandatangan_valid(
            m.id, m.desa_id, m.penerima_pengguna_id, m.pemberi_pengguna_id,
            scoped.template_id
          )
        )
      )
  );
$function$;

revoke all on function private.current_user_has_valid_mandat_penandatangan(uuid) from public, anon;
grant execute on function private.current_user_has_valid_mandat_penandatangan(uuid) to authenticated;

drop policy if exists alur_penandatangan_select_delegasi on public.alur_penandatanganan_surat;
create policy alur_penandatangan_select_delegasi
on public.alur_penandatanganan_surat
for select to authenticated
using (
  mandat_penandatangan_id is not null
  and pejabat_penandatangan_id = (
    select u.id from public.pengguna u
    where u.auth_user_id = (select auth.uid())
      and u.desa_id = alur_penandatanganan_surat.desa_id
      and u.status_akun = 'aktif'
    limit 1
  )
  and private.mandat_penandatangan_valid(
    mandat_penandatangan_id,
    desa_id,
    pejabat_penandatangan_id,
    pejabat_yang_diatasnamakan_id,
    (select s.templat_surat_id from public.surat_terbit s
      where s.id = alur_penandatanganan_surat.surat_terbit_id
        and s.desa_id = alur_penandatanganan_surat.desa_id)
  )
);

drop policy if exists riwayat_penandatangan_select_delegasi on public.riwayat_penandatanganan_surat;
create policy riwayat_penandatangan_select_delegasi
on public.riwayat_penandatanganan_surat
for select to authenticated
using (
  exists (
    select 1
    from public.alur_penandatanganan_surat f
    where f.id = riwayat_penandatanganan_surat.alur_penandatanganan_id
      and f.desa_id = riwayat_penandatanganan_surat.desa_id
      and f.surat_terbit_id = riwayat_penandatanganan_surat.surat_terbit_id
      and f.mandat_penandatangan_id is not null
      and f.pejabat_penandatangan_id = (
        select u.id from public.pengguna u
        where u.auth_user_id = (select auth.uid())
          and u.desa_id = riwayat_penandatanganan_surat.desa_id
          and u.status_akun = 'aktif'
        limit 1
      )
      and private.mandat_penandatangan_valid(
        f.mandat_penandatangan_id,
        f.desa_id,
        f.pejabat_penandatangan_id,
        f.pejabat_yang_diatasnamakan_id,
        (select s.templat_surat_id from public.surat_terbit s
          where s.id = f.surat_terbit_id and s.desa_id = f.desa_id)
      )
  )
);

drop policy if exists riwayat_penandatangan_insert_delegasi on public.riwayat_penandatanganan_surat;
create policy riwayat_penandatangan_insert_delegasi
on public.riwayat_penandatanganan_surat
for insert to authenticated
with check (
  dilakukan_oleh = (
    select u.id from public.pengguna u
    where u.auth_user_id = (select auth.uid())
      and u.desa_id = riwayat_penandatanganan_surat.desa_id
      and u.status_akun = 'aktif'
    limit 1
  )
  and exists (
    select 1
    from public.alur_penandatanganan_surat f
    where f.id = riwayat_penandatanganan_surat.alur_penandatanganan_id
      and f.desa_id = riwayat_penandatanganan_surat.desa_id
      and f.surat_terbit_id = riwayat_penandatanganan_surat.surat_terbit_id
      and f.mandat_penandatangan_id is not null
      and f.pejabat_penandatangan_id = riwayat_penandatanganan_surat.dilakukan_oleh
      and f.status = 'ditandatangani_fisik'
      and private.mandat_penandatangan_valid(
        f.mandat_penandatangan_id,
        f.desa_id,
        f.pejabat_penandatangan_id,
        f.pejabat_yang_diatasnamakan_id,
        (select s.templat_surat_id from public.surat_terbit s
          where s.id = f.surat_terbit_id and s.desa_id = f.desa_id)
      )
  )
);

drop policy if exists arsip_surat_pdf_select_mandat_penandatangan on storage.objects;
create policy arsip_surat_pdf_select_mandat_penandatangan
on storage.objects
for select to authenticated
using (
  bucket_id = 'arsip-surat-private'
  and exists (
    select 1
    from public.alur_penandatanganan_surat f
    where f.pejabat_penandatangan_id = (
      select u.id from public.pengguna u
      where u.auth_user_id = (select auth.uid())
        and u.desa_id = f.desa_id
        and u.status_akun = 'aktif'
      limit 1
    )
      and f.mandat_penandatangan_id is not null
      and (f.naskah_path = objects.name or f.file_ttd_path = objects.name)
      and private.mandat_penandatangan_valid(
        f.mandat_penandatangan_id,
        f.desa_id,
        f.pejabat_penandatangan_id,
        f.pejabat_yang_diatasnamakan_id,
        (select s.templat_surat_id from public.surat_terbit s
          where s.id = f.surat_terbit_id and s.desa_id = f.desa_id)
      )
  )
);

drop policy if exists arsip_surat_pdf_insert_mandat_penandatangan on storage.objects;
create policy arsip_surat_pdf_insert_mandat_penandatangan
on storage.objects
for insert to authenticated
with check (
  bucket_id = 'arsip-surat-private'
  and storage.extension(name) = 'pdf'
  and (storage.foldername(name))[2] ~ '^[0-9]{4}$'
  and exists (
    select 1
    from public.pengguna actor
    join public.alur_penandatanganan_surat f
      on f.desa_id = actor.desa_id
     and f.pejabat_penandatangan_id = actor.id
    where actor.auth_user_id = (select auth.uid())
      and actor.status_akun = 'aktif'
      and f.mandat_penandatangan_id is not null
      and f.status = 'siap_ditandatangani'
      and (storage.foldername(name))[1] = actor.desa_id::text
      and private.mandat_penandatangan_valid(
        f.mandat_penandatangan_id,
        f.desa_id,
        f.pejabat_penandatangan_id,
        f.pejabat_yang_diatasnamakan_id,
        (select s.templat_surat_id from public.surat_terbit s
          where s.id = f.surat_terbit_id and s.desa_id = f.desa_id)
      )
  )
);
