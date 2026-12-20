begin;

-- Satu layanan dapat memakai banyak Master Template Surat.
create table if not exists public.layanan_template_surat (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  jenis_layanan_id uuid not null references public.jenis_layanan(id) on delete cascade,
  templat_surat_id uuid not null references public.templat_surat(id) on delete restrict,
  urutan integer not null default 10 check (urutan >= 0 and urutan <= 9999),
  wajib boolean not null default true,
  aktif boolean not null default true,
  dibuat_pada timestamptz not null default pg_catalog.now(),
  diperbarui_pada timestamptz not null default pg_catalog.now(),
  constraint layanan_template_surat_service_template_key
    unique (desa_id, jenis_layanan_id, templat_surat_id)
);

create index if not exists layanan_template_surat_service_order_idx
  on public.layanan_template_surat (desa_id, jenis_layanan_id, aktif, urutan);

create index if not exists layanan_template_surat_template_idx
  on public.layanan_template_surat (desa_id, templat_surat_id);

alter table public.layanan_template_surat enable row level security;

grant select, insert, update, delete
  on public.layanan_template_surat to authenticated;

drop policy if exists layanan_template_surat_select_village on public.layanan_template_surat;
create policy layanan_template_surat_select_village
on public.layanan_template_surat
for select
to authenticated
using (
  private.has_active_village_role(
    desa_id,
    array[
      'administrator_platform',
      'kepala_desa',
      'sekretaris_desa',
      'kasi_pemerintahan',
      'operator_desa',
      'petugas_pelayanan'
    ]::text[]
  )
);

drop policy if exists layanan_template_surat_manage_editors on public.layanan_template_surat;
create policy layanan_template_surat_manage_editors
on public.layanan_template_surat
for all
to authenticated
using (
  private.has_active_village_role(
    desa_id,
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan']::text[]
  )
)
with check (
  private.has_active_village_role(
    desa_id,
    array['administrator_platform','sekretaris_desa','kasi_pemerintahan']::text[]
  )
);

-- Snapshot dokumen dan versi template pada saat satu permohonan diajukan.
-- Snapshot ini tidak berubah ketika konfigurasi layanan atau template diperbarui.
create table if not exists public.permohonan_template_surat (
  id uuid primary key default gen_random_uuid(),
  desa_id uuid not null references public.desa(id) on delete cascade,
  permohonan_id uuid not null references public.permohonan_layanan(id) on delete cascade,
  templat_surat_id uuid not null references public.templat_surat(id) on delete restrict,
  versi_templat_id uuid not null references public.versi_templat_surat(id) on delete restrict,
  nama_templat text not null,
  nomor_versi integer not null,
  urutan integer not null default 10,
  wajib boolean not null default true,
  status_dokumen text not null default 'menunggu_draft'
    check (status_dokumen in ('menunggu_draft','draft_terbuat','selesai','gagal','dibatalkan')),
  surat_terbit_id uuid references public.surat_terbit(id) on delete set null,
  catatan_error text,
  dibuat_pada timestamptz not null default pg_catalog.now(),
  diperbarui_pada timestamptz not null default pg_catalog.now(),
  constraint permohonan_template_surat_request_template_key
    unique (desa_id, permohonan_id, templat_surat_id)
);

create unique index if not exists permohonan_template_surat_issued_uidx
  on public.permohonan_template_surat (surat_terbit_id)
  where surat_terbit_id is not null;

create index if not exists permohonan_template_surat_request_order_idx
  on public.permohonan_template_surat (desa_id, permohonan_id, urutan);

alter table public.permohonan_template_surat enable row level security;
grant select on public.permohonan_template_surat to authenticated;

drop policy if exists permohonan_template_surat_select_village on public.permohonan_template_surat;
create policy permohonan_template_surat_select_village
on public.permohonan_template_surat
for select
to authenticated
using (
  private.has_active_village_role(
    desa_id,
    array[
      'administrator_platform',
      'kepala_desa',
      'sekretaris_desa',
      'kasi_pemerintahan',
      'operator_desa',
      'petugas_pelayanan'
    ]::text[]
  )
);

-- Konfigurasi lama satu-template dimigrasikan menjadi satu item dokumen.
insert into public.layanan_template_surat (
  desa_id, jenis_layanan_id, templat_surat_id, urutan, wajib, aktif
)
select
  jl.desa_id,
  jl.id,
  jl.templat_surat_id,
  10,
  true,
  true
from public.jenis_layanan jl
join public.templat_surat t
  on t.id = jl.templat_surat_id
 and t.desa_id = jl.desa_id
where jl.gunakan_template_surat = true
  and jl.templat_surat_id is not null
  and t.aktif = true
  and t.diarsipkan_pada is null
on conflict (desa_id, jenis_layanan_id, templat_surat_id) do nothing;

-- Validasi relasi: layanan dan template wajib berasal dari desa yang sama,
-- template aktif, tidak diarsipkan, serta mempunyai versi yang sudah diterbitkan.
create or replace function private.validate_layanan_template_surat()
returns trigger
language plpgsql
set search_path = ''
as $function$
declare
  v_service_desa uuid;
  v_template_desa uuid;
begin
  select s.desa_id into v_service_desa
  from public.jenis_layanan s
  where s.id = new.jenis_layanan_id;

  select t.desa_id into v_template_desa
  from public.templat_surat t
  where t.id = new.templat_surat_id
    and t.aktif = true
    and t.diarsipkan_pada is null
    and exists (
      select 1
      from public.versi_templat_surat v
      where v.templat_surat_id = t.id
        and v.desa_id = t.desa_id
        and v.diterbitkan = true
        and v.berlaku_mulai <= current_date
    );

  if v_service_desa is null or v_template_desa is null
     or v_service_desa <> new.desa_id
     or v_template_desa <> new.desa_id then
    raise exception 'Layanan dan Master Template harus berasal dari desa yang sama. Template harus aktif dan memiliki versi terbit.';
  end if;

  new.diperbarui_pada := pg_catalog.statement_timestamp();
  return new;
end;
$function$;

revoke all on function private.validate_layanan_template_surat()
  from public, anon, authenticated;

drop trigger if exists trg_validate_layanan_template_surat on public.layanan_template_surat;
create trigger trg_validate_layanan_template_surat
before insert or update on public.layanan_template_surat
for each row execute function private.validate_layanan_template_surat();

-- Gabungkan token dari semua template aktif pada satu layanan. Token yang sama
-- hanya menjadi satu field formulir, dengan konfigurasi dari template berurutan pertama.
create or replace function private.refresh_layanan_formulir_multi_template(p_service_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_service public.jenis_layanan%rowtype;
  v_token text;
  v_field_config jsonb;
  v_field_id uuid;
  v_label text;
  v_type text;
  v_required boolean;
  v_enabled boolean;
  v_options jsonb;
  v_help text;
  v_default jsonb;
  v_validation jsonb;
  v_order integer;
begin
  select * into v_service
  from public.jenis_layanan s
  where s.id = p_service_id;

  if not found then
    return;
  end if;

  update public.kolom_formulir_layanan f
  set aktif = false
  where f.desa_id = v_service.desa_id
    and f.jenis_layanan_id = v_service.id
    and f.versi_jenis_layanan_id is null
    and f.sumber_template_surat = true
    and f.template_token not in (
      select distinct lower((m.matches)[1])
      from public.layanan_template_surat lts
      join public.templat_surat t
        on t.id = lts.templat_surat_id
       and t.desa_id = lts.desa_id
       and t.aktif = true
       and t.diarsipkan_pada is null
      join public.versi_templat_surat v
        on v.templat_surat_id = t.id
       and v.desa_id = t.desa_id
       and v.diterbitkan = true
       and v.berlaku_mulai <= current_date
      cross join lateral pg_catalog.regexp_matches(
        v.isi_templat,
        '[{][{]([a-z][a-z0-9_]*)[}][}]',
        'gi'
      ) as m(matches)
      where lts.desa_id = v_service.desa_id
        and lts.jenis_layanan_id = v_service.id
        and lts.aktif = true
        and lower((m.matches)[1]) not in (
          'nomor_surat','tanggal_surat','tahun_peraturan','qr_verifikasi','nama_kepala_desa',
          'nama_penduduk','nama_lengkap','nik','nomor_kk','nomor_kartu_keluarga',
          'tempat_lahir','tanggal_lahir','jenis_kelamin','agama','status_perkawinan',
          'pekerjaan','pendidikan_terakhir','kewarganegaraan','alamat','alamat_lengkap','alamat_wilayah',
          'rt_rw','rt','rw','dusun','nomor_telepon','email','tanggal_pindah','tanggal_meninggal'
        )
    );

  for v_token in
    select distinct lower((m.matches)[1]) as token
    from public.layanan_template_surat lts
    join public.templat_surat t
      on t.id = lts.templat_surat_id
     and t.desa_id = lts.desa_id
     and t.aktif = true
     and t.diarsipkan_pada is null
    join public.versi_templat_surat v
      on v.templat_surat_id = t.id
     and v.desa_id = t.desa_id
     and v.diterbitkan = true
     and v.berlaku_mulai <= current_date
    cross join lateral pg_catalog.regexp_matches(
      v.isi_templat,
      '[{][{]([a-z][a-z0-9_]*)[}][}]',
      'gi'
    ) as m(matches)
    where lts.desa_id = v_service.desa_id
      and lts.jenis_layanan_id = v_service.id
      and lts.aktif = true
      and lower((m.matches)[1]) not in (
        'nomor_surat','tanggal_surat','tahun_peraturan','qr_verifikasi','nama_kepala_desa',
        'nama_penduduk','nama_lengkap','nik','nomor_kk','nomor_kartu_keluarga',
        'tempat_lahir','tanggal_lahir','jenis_kelamin','agama','status_perkawinan',
        'pekerjaan','pendidikan_terakhir','kewarganegaraan','alamat','alamat_lengkap','alamat_wilayah',
        'rt_rw','rt','rw','dusun','nomor_telepon','email','tanggal_pindah','tanggal_meninggal'
      )
    order by 1
  loop
    v_field_config := null;
    select item.field into v_field_config
    from public.layanan_template_surat lts
    join public.templat_surat t
      on t.id = lts.templat_surat_id and t.desa_id = lts.desa_id
    join public.versi_templat_surat v
      on v.templat_surat_id = t.id
     and v.desa_id = t.desa_id
     and v.diterbitkan = true
     and v.berlaku_mulai <= current_date
    cross join lateral pg_catalog.jsonb_array_elements(
      case
        when pg_catalog.jsonb_typeof(coalesce(
          v.konfigurasi_tampilan #> '{editor,layout,recipientFields}',
          v.konfigurasi_tampilan -> 'recipientFields'
        )) = 'array'
        then coalesce(
          v.konfigurasi_tampilan #> '{editor,layout,recipientFields}',
          v.konfigurasi_tampilan -> 'recipientFields'
        )
        else '[]'::jsonb
      end
    ) as item(field)
    where lts.desa_id = v_service.desa_id
      and lts.jenis_layanan_id = v_service.id
      and lts.aktif = true
      and t.aktif = true
      and t.diarsipkan_pada is null
      and lower(item.field ->> 'key') = v_token
    order by lts.urutan, lts.dibuat_pada, v.nomor_versi desc
    limit 1;

    v_label := case v_token
      when 'keperluan' then 'Keperluan surat'
      when 'tujuan_surat' then 'Tujuan surat'
      when 'nama_pihak_kesatu' then 'Nama pihak kesatu'
      when 'nama_pihak_kedua' then 'Nama pihak kedua'
      when 'nama_pelapor' then 'Nama pelapor'
      when 'nama_usaha' then 'Nama usaha'
      when 'alamat_usaha' then 'Alamat usaha'
      when 'jenis_usaha' then 'Jenis usaha'
      when 'mulai_usaha' then 'Mulai usaha'
      else pg_catalog.initcap(pg_catalog.replace(v_token, '_', ' '))
    end;
    v_type := 'teks';
    v_required := true;
    v_enabled := true;
    v_options := '[]'::jsonb;
    v_help := null;
    v_default := null;
    v_validation := '{}'::jsonb;
    v_order := null;

    if v_field_config is not null then
      v_label := coalesce(nullif(v_field_config ->> 'label',''), v_label);
      v_type := case lower(coalesce(v_field_config ->> 'type','text'))
        when 'textarea' then 'area_teks'
        when 'address' then 'alamat'
        when 'date' then 'tanggal'
        when 'number' then 'angka'
        when 'scroll_select' then 'pilihan'
        when 'checkbox_group' then 'pilihan'
        when 'radio_check' then 'pilihan'
        when 'select' then 'pilihan'
        else 'teks'
      end;
      v_required := coalesce((v_field_config ->> 'required')::boolean, true);
      v_enabled := coalesce((v_field_config ->> 'enabled')::boolean, true);
      v_options := coalesce(v_field_config -> 'options', '[]'::jsonb);
      v_help := nullif(v_field_config ->> 'help','');
      v_order := nullif(v_field_config ->> 'order','')::integer;
    elsif v_token = 'keperluan' then
      v_type := 'area_teks';
      v_help := 'Jelaskan keperluan penggunaan surat secara ringkas dan benar.';
    elsif v_token in ('alamat_tujuan','alamat_usaha') then
      v_type := 'area_teks';
    elsif v_token in ('tanggal_kegiatan','tanggal_peristiwa','tanggal_lahir_anak') then
      v_type := 'tanggal';
    elsif v_token in ('jumlah_tanggungan','jumlah_peserta','jumlah_rangkap') then
      v_type := 'angka';
    end if;

    select f.id into v_field_id
    from public.kolom_formulir_layanan f
    where f.desa_id = v_service.desa_id
      and f.jenis_layanan_id = v_service.id
      and f.versi_jenis_layanan_id is null
      and f.sumber_template_surat = true
      and f.template_token = v_token
    limit 1;

    if v_field_id is null then
      insert into public.kolom_formulir_layanan (
        desa_id, jenis_layanan_id, versi_jenis_layanan_id,
        nama_kolom, label_kolom, tipe_input, pilihan, nilai_bawaan,
        wajib_diisi, petunjuk, aturan_validasi, urutan, aktif,
        sumber_template_surat, template_token
      ) values (
        v_service.desa_id, v_service.id, null,
        v_token, v_label, v_type, v_options, v_default,
        v_required, v_help, v_validation,
        coalesce(v_order, (
          select coalesce(max(f.urutan),0) + 10
          from public.kolom_formulir_layanan f
          where f.desa_id = v_service.desa_id
            and f.jenis_layanan_id = v_service.id
        )),
        v_enabled, true, v_token
      );
    else
      update public.kolom_formulir_layanan
      set label_kolom = v_label,
          tipe_input = v_type,
          pilihan = v_options,
          wajib_diisi = v_required,
          petunjuk = v_help,
          urutan = coalesce(v_order, urutan),
          aktif = v_enabled
      where id = v_field_id;
    end if;
    v_field_id := null;
  end loop;
end;
$function$;

revoke all on function private.refresh_layanan_formulir_multi_template(uuid)
  from public, anon, authenticated;

create or replace function private.on_layanan_template_surat_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if tg_op = 'DELETE' then
    perform private.refresh_layanan_formulir_multi_template(old.jenis_layanan_id);
    return old;
  end if;

  perform private.refresh_layanan_formulir_multi_template(new.jenis_layanan_id);
  if tg_op = 'UPDATE' and old.jenis_layanan_id is distinct from new.jenis_layanan_id then
    perform private.refresh_layanan_formulir_multi_template(old.jenis_layanan_id);
  end if;
  return new;
end;
$function$;

revoke all on function private.on_layanan_template_surat_changed()
  from public, anon, authenticated;

drop trigger if exists trg_layanan_template_surat_changed on public.layanan_template_surat;
create trigger trg_layanan_template_surat_changed
after insert or update or delete on public.layanan_template_surat
for each row execute function private.on_layanan_template_surat_changed();

create or replace function private.on_multi_template_version_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_service_id uuid;
  v_template_id uuid;
begin
  if tg_op = 'DELETE' then
    v_template_id := old.templat_surat_id;
  else
    v_template_id := new.templat_surat_id;
  end if;

  for v_service_id in
    select distinct lts.jenis_layanan_id
    from public.layanan_template_surat lts
    where lts.templat_surat_id = v_template_id
      and lts.aktif = true
  loop
    perform private.refresh_layanan_formulir_multi_template(v_service_id);
  end loop;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$function$;

revoke all on function private.on_multi_template_version_changed()
  from public, anon, authenticated;

drop trigger if exists trg_multi_template_version_changed on public.versi_templat_surat;
create trigger trg_multi_template_version_changed
after insert or update of diterbitkan, isi_templat, konfigurasi_tampilan
on public.versi_templat_surat
for each row execute function private.on_multi_template_version_changed();

create or replace function private.on_multi_template_status_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_service_id uuid;
begin
  for v_service_id in
    select distinct lts.jenis_layanan_id
    from public.layanan_template_surat lts
    where lts.templat_surat_id = new.id
      and lts.aktif = true
  loop
    perform private.refresh_layanan_formulir_multi_template(v_service_id);
  end loop;
  return new;
end;
$function$;

revoke all on function private.on_multi_template_status_changed()
  from public, anon, authenticated;

drop trigger if exists trg_multi_template_status_changed on public.templat_surat;
create trigger trg_multi_template_status_changed
after update of aktif, diarsipkan_pada
on public.templat_surat
for each row execute function private.on_multi_template_status_changed();

-- Simpan konfigurasi daftar template melalui RPC tervalidasi.
-- Fungsi ini melepaskan hubungan lama satu-template dan menjadikan tabel relasi
-- baru sebagai sumber konfigurasi utama untuk layanan tersebut.
create or replace function public.simpan_layanan_template_surat(
  p_jenis_layanan_id uuid,
  p_templates jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_desa_id uuid;
  v_item record;
  v_template_count integer := 0;
begin
  if (select auth.uid()) is null then
    raise exception 'Silakan masuk sebelum mengubah dokumen layanan.';
  end if;

  if p_templates is null or pg_catalog.jsonb_typeof(p_templates) <> 'array' then
    raise exception 'Daftar Master Template harus berupa array.';
  end if;

  if pg_catalog.jsonb_array_length(p_templates) > 20 then
    raise exception 'Satu layanan maksimal menggunakan 20 Master Template.';
  end if;

  select s.desa_id into v_desa_id
  from public.jenis_layanan s
  where s.id = p_jenis_layanan_id;

  if v_desa_id is null
     or not private.has_active_village_role(
       v_desa_id,
       array['administrator_platform','sekretaris_desa','kasi_pemerintahan']::text[]
     ) then
    raise exception 'Akun tidak memiliki kewenangan mengatur dokumen layanan ini.';
  end if;

  if exists (
    select 1
    from pg_catalog.jsonb_to_recordset(p_templates)
      as x(templat_surat_id uuid, urutan integer, wajib boolean)
    group by x.templat_surat_id
    having count(*) > 1
  ) then
    raise exception 'Master Template yang sama tidak boleh dipilih dua kali.';
  end if;

  for v_item in
    select *
    from pg_catalog.jsonb_to_recordset(p_templates)
      as x(templat_surat_id uuid, urutan integer, wajib boolean)
  loop
    if v_item.templat_surat_id is null then
      raise exception 'Pilihan Master Template tidak valid.';
    end if;

    if not exists (
      select 1
      from public.templat_surat t
      where t.id = v_item.templat_surat_id
        and t.desa_id = v_desa_id
        and t.aktif = true
        and t.diarsipkan_pada is null
        and exists (
          select 1 from public.versi_templat_surat v
          where v.templat_surat_id = t.id
            and v.desa_id = t.desa_id
            and v.diterbitkan = true
            and v.berlaku_mulai <= current_date
        )
    ) then
      raise exception 'Setiap pilihan harus merupakan Master Template aktif dengan versi terbit.';
    end if;
  end loop;

  perform pg_catalog.set_config('app.template_service_sync','on',true);

  update public.jenis_layanan
  set gunakan_template_surat = false,
      templat_surat_id = null,
      diperbarui_pada = pg_catalog.statement_timestamp()
  where id = p_jenis_layanan_id
    and desa_id = v_desa_id
    and (gunakan_template_surat = true or templat_surat_id is not null);

  update public.templat_surat
  set jenis_layanan_id = null,
      diperbarui_pada = pg_catalog.statement_timestamp()
  where desa_id = v_desa_id
    and jenis_layanan_id = p_jenis_layanan_id;

  perform pg_catalog.set_config('app.template_service_sync','off',true);

  delete from public.layanan_template_surat
  where desa_id = v_desa_id
    and jenis_layanan_id = p_jenis_layanan_id;

  insert into public.layanan_template_surat (
    desa_id, jenis_layanan_id, templat_surat_id, urutan, wajib, aktif
  )
  select
    v_desa_id,
    p_jenis_layanan_id,
    x.templat_surat_id,
    coalesce(x.urutan, (x.ordinality::integer * 10)),
    coalesce(x.wajib, true),
    true
  from pg_catalog.jsonb_to_recordset(p_templates)
    with ordinality as x(templat_surat_id uuid, urutan integer, wajib boolean, ordinality bigint);

  get diagnostics v_template_count = row_count;

  perform private.refresh_layanan_formulir_multi_template(p_jenis_layanan_id);

  return pg_catalog.jsonb_build_object(
    'jenis_layanan_id', p_jenis_layanan_id,
    'jumlah_template', v_template_count
  );
end;
$function$;

revoke all on function public.simpan_layanan_template_surat(uuid,jsonb)
  from public, anon;
grant execute on function public.simpan_layanan_template_surat(uuid,jsonb)
  to authenticated;

-- Buat helper berdasarkan implementasi draft lama, tetapi memakai template dan
-- versi yang sudah disnapshot oleh permohonan, bukan membaca template tunggal layanan.
do $migration$
declare
  v_definition text;
  v_before text;
begin
  v_definition := pg_catalog.pg_get_functiondef(
    'private.create_service_letter_draft(uuid,jsonb,jsonb)'::regprocedure
  );
  v_before := v_definition;

  v_definition := replace(
    v_definition,
    'FUNCTION private.create_service_letter_draft(p_request_id uuid, p_data_pemohon jsonb, p_jawaban jsonb)',
    'FUNCTION private.create_service_letter_draft_for_template(p_request_id uuid, p_template_id uuid, p_version_id uuid, p_data_pemohon jsonb, p_jawaban jsonb)'
  );

  v_definition := replace(
    v_definition,
    E'  if not found or not v_service.gunakan_template_surat then\n    return null;\n  end if;',
    E'  if not found then\n    return null;\n  end if;'
  );

  v_definition := replace(
    v_definition,
    E'  if v_service.templat_surat_id is null then\n    raise exception ''Layanan mengaktifkan draft otomatis tetapi Master Template belum dipilih.'';\n  end if;\n\n',
    ''
  );

  v_definition := replace(
    v_definition,
    E'  where t.id = v_service.templat_surat_id\n    and t.desa_id = v_request.desa_id',
    E'  where t.id = p_template_id\n    and t.desa_id = v_request.desa_id'
  );

  v_definition := replace(
    v_definition,
    E'  where v.desa_id = v_request.desa_id\n    and v.templat_surat_id = v_template.id\n    and v.diterbitkan = true\n    and v.berlaku_mulai <= current_date\n  order by v.nomor_versi desc, v.dibuat_pada desc\n  limit 1;',
    E'  where v.id = p_version_id\n    and v.desa_id = v_request.desa_id\n    and v.templat_surat_id = v_template.id\n    and v.diterbitkan = true\n    and v.berlaku_mulai <= current_date\n  limit 1;'
  );

  if v_definition = v_before
     or position('create_service_letter_draft_for_template' in v_definition) = 0
     or position('where t.id = p_template_id' in v_definition) = 0
     or position('where v.id = p_version_id' in v_definition) = 0 then
    raise exception 'Helper pembuatan draft per template tidak dapat dibentuk dari fungsi draft yang tersedia.';
  end if;

  execute v_definition;
end;
$migration$;

revoke all on function private.create_service_letter_draft_for_template(uuid,uuid,uuid,jsonb,jsonb)
  from public, anon, authenticated;

create or replace function private.create_service_letter_drafts(
  p_request_id uuid,
  p_data_pemohon jsonb,
  p_jawaban jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_request public.permohonan_layanan%rowtype;
  v_service public.jenis_layanan%rowtype;
  v_plan public.permohonan_template_surat%rowtype;
  v_version record;
  v_letter_id uuid;
  v_first_letter_id uuid;
  v_snapshot jsonb;
begin
  select * into v_request
  from public.permohonan_layanan r
  where r.id = p_request_id
  for update;

  if not found then
    raise exception 'Permohonan untuk pembuatan draft surat tidak ditemukan.';
  end if;

  select * into v_service
  from public.jenis_layanan s
  where s.id = v_request.jenis_layanan_id
    and s.desa_id = v_request.desa_id;

  if not found then
    raise exception 'Jenis layanan tidak ditemukan untuk permohonan ini.';
  end if;

  select a.nilai_jawaban into v_snapshot
  from public.jawaban_formulir_permohonan a
  where a.desa_id = v_request.desa_id
    and a.permohonan_id = v_request.id
    and a.nama_kolom = 'data_pemohon_portal'
  order by a.dibuat_pada
  limit 1;

  v_snapshot := coalesce(v_snapshot, p_data_pemohon, '{}'::jsonb);

  -- Ambil versi terbit yang berlaku tepat ketika permohonan dibuat.
  insert into public.permohonan_template_surat (
    desa_id, permohonan_id, templat_surat_id, versi_templat_id,
    nama_templat, nomor_versi, urutan, wajib, status_dokumen
  )
  select
    v_request.desa_id,
    v_request.id,
    t.id,
    v.version_id,
    t.nama_templat,
    v.nomor_versi,
    lts.urutan,
    lts.wajib,
    'menunggu_draft'
  from public.layanan_template_surat lts
  join public.templat_surat t
    on t.id = lts.templat_surat_id
   and t.desa_id = lts.desa_id
   and t.aktif = true
   and t.diarsipkan_pada is null
  join lateral (
    select v.id as version_id, v.nomor_versi
    from public.versi_templat_surat v
    where v.templat_surat_id = t.id
      and v.desa_id = t.desa_id
      and v.diterbitkan = true
      and v.berlaku_mulai <= current_date
    order by v.nomor_versi desc, v.dibuat_pada desc
    limit 1
  ) v on true
  where lts.desa_id = v_request.desa_id
    and lts.jenis_layanan_id = v_request.jenis_layanan_id
    and lts.aktif = true
  order by lts.urutan, t.nama_templat
  on conflict (desa_id, permohonan_id, templat_surat_id) do nothing;

  -- Fallback untuk permohonan dari layanan lama yang belum memiliki relasi baru.
  if not exists (
    select 1 from public.permohonan_template_surat p
    where p.desa_id = v_request.desa_id and p.permohonan_id = v_request.id
  ) and v_service.gunakan_template_surat and v_service.templat_surat_id is not null then
    select v.id, v.nomor_versi into v_version
    from public.versi_templat_surat v
    where v.templat_surat_id = v_service.templat_surat_id
      and v.desa_id = v_request.desa_id
      and v.diterbitkan = true
      and v.berlaku_mulai <= current_date
    order by v.nomor_versi desc, v.dibuat_pada desc
    limit 1;

    if found then
      insert into public.permohonan_template_surat (
        desa_id, permohonan_id, templat_surat_id, versi_templat_id,
        nama_templat, nomor_versi, urutan, wajib, status_dokumen
      )
      select
        v_request.desa_id, v_request.id, t.id, v_version.id,
        t.nama_templat, v_version.nomor_versi, 10, true, 'menunggu_draft'
      from public.templat_surat t
      where t.id = v_service.templat_surat_id
        and t.desa_id = v_request.desa_id;
    end if;
  end if;

  for v_plan in
    select *
    from public.permohonan_template_surat p
    where p.desa_id = v_request.desa_id
      and p.permohonan_id = v_request.id
      and p.status_dokumen in ('menunggu_draft','gagal')
    order by p.urutan, p.nama_templat
  loop
    begin
      v_letter_id := private.create_service_letter_draft_for_template(
        v_request.id,
        v_plan.templat_surat_id,
        v_plan.versi_templat_id,
        v_snapshot,
        coalesce(p_jawaban, '{}'::jsonb)
      );

      update public.permohonan_template_surat
      set surat_terbit_id = v_letter_id,
          status_dokumen = 'draft_terbuat',
          catatan_error = null,
          diperbarui_pada = pg_catalog.statement_timestamp()
      where id = v_plan.id;

      if v_first_letter_id is null then
        v_first_letter_id := v_letter_id;
      end if;
    exception when others then
      update public.permohonan_template_surat
      set status_dokumen = 'gagal',
          catatan_error = pg_catalog.left(sqlerrm, 1000),
          diperbarui_pada = pg_catalog.statement_timestamp()
      where id = v_plan.id;

      if v_plan.wajib then
        raise exception 'Draft wajib "%" gagal dibuat: %', v_plan.nama_templat, sqlerrm;
      end if;
    end;
  end loop;

  return v_first_letter_id;
end;
$function$;

revoke all on function private.create_service_letter_drafts(uuid,jsonb,jsonb)
  from public, anon, authenticated;

-- Sinkronkan katalog publik dan status draft otomatis dengan relasi multi-template.
do $migration$
declare
  v_definition text;
  v_before text;
begin
  v_definition := pg_catalog.pg_get_functiondef(
    'public.portal_katalog_layanan()'::regprocedure
  );
  v_before := v_definition;

  v_definition := replace(
    v_definition,
    '''gunakan_template_surat'', jl.gunakan_template_surat,',
    '''gunakan_template_surat'', (jl.gunakan_template_surat or exists (
          select 1 from public.layanan_template_surat lts
          where lts.desa_id = jl.desa_id
            and lts.jenis_layanan_id = jl.id
            and lts.aktif = true
        )),'
  );

  v_definition := replace(
    v_definition,
    '''nama_templat_surat'', t.nama_templat,',
    '''nama_templat_surat'', coalesce((
          select pg_catalog.string_agg(t2.nama_templat, '', '' order by lts.urutan, t2.nama_templat)
          from public.layanan_template_surat lts
          join public.templat_surat t2
            on t2.id = lts.templat_surat_id and t2.desa_id = lts.desa_id
          where lts.desa_id = jl.desa_id
            and lts.jenis_layanan_id = jl.id
            and lts.aktif = true
            and t2.aktif = true
            and t2.diarsipkan_pada is null
        ), t.nama_templat),'
  );

  if v_definition = v_before
     or position('public.layanan_template_surat' in v_definition) = 0
     or position('nama_templat_surat' in v_definition) = 0 then
    raise exception 'Katalog layanan tidak dapat diperbarui untuk daftar multi-template.';
  end if;

  execute v_definition;
end;
$migration$;

do $migration$
declare
  v_definition text;
  v_before text;
begin
  v_definition := pg_catalog.pg_get_functiondef(
    'public.portal_kirim_permohonan(uuid,text,jsonb,jsonb,text)'::regprocedure
  );
  v_before := v_definition;

  v_definition := replace(
    v_definition,
    E'  if v_service.gunakan_template_surat then\n    v_draft_id := private.create_service_letter_draft(\n      v_request_id, v_snapshot, coalesce(p_jawaban,''{}''::jsonb)\n    );\n  end if;',
    E'  if exists (\n    select 1 from public.layanan_template_surat lts\n    where lts.desa_id = v_desa_id\n      and lts.jenis_layanan_id = v_service.id\n      and lts.aktif = true\n  ) or (v_service.gunakan_template_surat and v_service.templat_surat_id is not null) then\n    v_draft_id := private.create_service_letter_drafts(\n      v_request_id, v_snapshot, coalesce(p_jawaban,''{}''::jsonb)\n    );\n  end if;'
  );

  v_definition := replace(
    v_definition,
    E'    ''draft_surat_id'', v_draft_id',
    E'    ''draft_surat_id'', v_draft_id,\n    ''draft_surat_ids'', coalesce((\n      select pg_catalog.jsonb_agg(p.surat_terbit_id order by p.urutan)\n      from public.permohonan_template_surat p\n      where p.desa_id = v_desa_id and p.permohonan_id = v_request_id\n        and p.surat_terbit_id is not null\n    ), ''[]''::jsonb)'
  );

  if v_definition = v_before
     or position('private.create_service_letter_drafts' in v_definition) = 0
     or position('draft_surat_ids' in v_definition) = 0 then
    raise exception 'Portal pengajuan tidak dapat dialihkan ke generator multi-template.';
  end if;

  execute v_definition;
end;
$migration$;

commit;
