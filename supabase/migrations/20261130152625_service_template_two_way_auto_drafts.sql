-- Hubungkan Master Layanan dan Master Template Surat.
-- Token {{nama_field}} menjadi nama kolom formulir yang sama, sehingga jawaban
-- masyarakat dapat langsung dirender ke naskah draft tanpa diketik ulang.

alter table public.jenis_layanan
  add column if not exists gunakan_template_surat boolean not null default false,
  add column if not exists templat_surat_id uuid;

do $fk$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'jenis_layanan_templat_surat_id_fkey'
      and conrelid = 'public.jenis_layanan'::regclass
  ) then
    alter table public.jenis_layanan
      add constraint jenis_layanan_templat_surat_id_fkey
      foreign key (templat_surat_id)
      references public.templat_surat(id)
      on delete set null;
  end if;
end;
$fk$;

create unique index if not exists jenis_layanan_templat_surat_uidx
  on public.jenis_layanan (templat_surat_id)
  where templat_surat_id is not null;

alter table public.kolom_formulir_layanan
  add column if not exists sumber_template_surat boolean not null default false,
  add column if not exists template_token text;

create unique index if not exists kolom_formulir_layanan_template_token_uidx
  on public.kolom_formulir_layanan (jenis_layanan_id, template_token)
  where versi_jenis_layanan_id is null and sumber_template_surat = true;

-- Simpan field versi master template sebagai kolom layanan. Field manual tidak
-- dihapus atau ditimpa; hanya field yang ditandai berasal dari template disinkronkan.
create or replace function private.refresh_layanan_formulir_templat(p_template_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_template public.templat_surat%rowtype;
  v_version public.versi_templat_surat%rowtype;
  v_service public.jenis_layanan%rowtype;
  v_token text;
  v_field_config jsonb;
  v_field_id uuid;
  v_label text;
  v_type text;
  v_required boolean;
  v_options jsonb;
  v_help text;
  v_default jsonb;
  v_validation jsonb;
begin
  select * into v_template
  from public.templat_surat t
  where t.id = p_template_id
    and t.aktif = true
    and t.diarsipkan_pada is null;

  if not found or v_template.jenis_layanan_id is null then
    return;
  end if;

  select * into v_service
  from public.jenis_layanan s
  where s.id = v_template.jenis_layanan_id
    and s.desa_id = v_template.desa_id
    and s.templat_surat_id = v_template.id
    and s.gunakan_template_surat = true;

  if not found then
    return;
  end if;

  select * into v_version
  from public.versi_templat_surat v
  where v.desa_id = v_template.desa_id
    and v.templat_surat_id = v_template.id
    and v.diterbitkan = true
    and v.berlaku_mulai <= current_date
  order by v.nomor_versi desc, v.dibuat_pada desc
  limit 1;

  if not found then
    -- Master boleh dihubungkan ketika masih draft; kolom portal muncul saat versi diterbitkan.
    return;
  end if;

  -- Token sistem dan identitas yang sudah tersedia dari profil/snapshot pemohon
  -- tidak ditanyakan ulang pada formulir masyarakat.
  update public.kolom_formulir_layanan f
  set aktif = false
  where f.desa_id = v_template.desa_id
    and f.jenis_layanan_id = v_service.id
    and f.versi_jenis_layanan_id is null
    and f.sumber_template_surat = true
    and f.template_token not in (
      select distinct lower((m.matches)[1])
      from pg_catalog.regexp_matches(
        v_version.isi_templat,
        '[{][{]([a-z][a-z0-9_]*)[}][}]',
        'gi'
      ) as m(matches)
      where lower((m.matches)[1]) not in (
        'nomor_surat','tanggal_surat','tahun_peraturan','qr_verifikasi','nama_kepala_desa',
        'nama_penduduk','nama_lengkap','nik','nomor_kk','nomor_kartu_keluarga',
        'tempat_lahir','tanggal_lahir','jenis_kelamin','agama','status_perkawinan',
        'pekerjaan','pendidikan_terakhir','kewarganegaraan','alamat','alamat_wilayah',
        'rt_rw','rt','rw','dusun'
      )
    );

  for v_token in
    select distinct lower((m.matches)[1])
    from pg_catalog.regexp_matches(
      v_version.isi_templat,
      '[{][{]([a-z][a-z0-9_]*)[}][}]',
      'gi'
    ) as m(matches)
    where lower((m.matches)[1]) not in (
      'nomor_surat','tanggal_surat','tahun_peraturan','qr_verifikasi','nama_kepala_desa',
      'nama_penduduk','nama_lengkap','nik','nomor_kk','nomor_kartu_keluarga',
      'tempat_lahir','tanggal_lahir','jenis_kelamin','agama','status_perkawinan',
      'pekerjaan','pendidikan_terakhir','kewarganegaraan','alamat','alamat_wilayah',
      'rt_rw','rt','rw','dusun'
    )
    order by 1
  loop
    v_field_config := null;
    select item.field into v_field_config
    from pg_catalog.jsonb_array_elements(
      case
        when pg_catalog.jsonb_typeof(coalesce(
          v_version.konfigurasi_tampilan #> '{editor,layout,recipientFields}',
          v_version.konfigurasi_tampilan -> 'recipientFields'
        )) = 'array'
        then coalesce(
          v_version.konfigurasi_tampilan #> '{editor,layout,recipientFields}',
          v_version.konfigurasi_tampilan -> 'recipientFields'
        )
        else '[]'::jsonb
      end
    ) as item(field)
    where item.field ->> 'key' = v_token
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
      else initcap(replace(v_token, '_', ' '))
    end;
    v_type := 'teks';
    v_required := true;
    v_options := '[]'::jsonb;
    v_help := null;
    v_default := null;
    v_validation := '{}'::jsonb;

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
      v_options := coalesce(v_field_config -> 'options', '[]'::jsonb);
      v_help := nullif(v_field_config ->> 'help','');
    elsif v_token = 'keperluan' then
      v_type := 'area_teks';
      v_help := 'Jelaskan keperluan penggunaan surat secara ringkas dan benar.';
    elsif v_token = 'alamat_tujuan' or v_token = 'alamat_usaha' then
      v_type := 'area_teks';
    elsif v_token in ('tanggal_kegiatan','tanggal_peristiwa','tanggal_lahir_anak') then
      v_type := 'tanggal';
    elsif v_token in ('jumlah_tanggungan','jumlah_peserta','jumlah_rangkap') then
      v_type := 'angka';
    end if;

    select f.id into v_field_id
    from public.kolom_formulir_layanan f
    where f.desa_id = v_template.desa_id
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
        v_template.desa_id, v_service.id, null,
        v_token, v_label, v_type, v_options, v_default,
        v_required, v_help, v_validation,
        (select coalesce(max(f.urutan),0) + 10
         from public.kolom_formulir_layanan f
         where f.desa_id = v_template.desa_id and f.jenis_layanan_id = v_service.id),
        true, true, v_token
      );
    else
      update public.kolom_formulir_layanan
      set label_kolom = v_label,
          tipe_input = v_type,
          pilihan = v_options,
          wajib_diisi = v_required,
          petunjuk = v_help,
          aktif = true
      where id = v_field_id;
    end if;
    v_field_id := null;
  end loop;
end;
$function$;

revoke all on function private.refresh_layanan_formulir_templat(uuid)
  from public, anon, authenticated;

create or replace function private.sync_service_template_link()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_template public.templat_surat%rowtype;
begin
  if coalesce(pg_catalog.current_setting('app.template_service_sync', true),'') = 'on' then
    return new;
  end if;

  -- Putuskan tautan lama lebih dahulu bila template diganti atau opsi dimatikan.
  if tg_op = 'UPDATE'
     and old.templat_surat_id is not null
     and (
       old.templat_surat_id is distinct from new.templat_surat_id
       or (old.gunakan_template_surat and not new.gunakan_template_surat)
     ) then
    perform pg_catalog.set_config('app.template_service_sync','on',true);
    update public.templat_surat
    set jenis_layanan_id = null,
        diperbarui_pada = pg_catalog.statement_timestamp()
    where id = old.templat_surat_id
      and desa_id = old.desa_id
      and jenis_layanan_id = old.id;
    perform pg_catalog.set_config('app.template_service_sync','off',true);
  end if;

  if new.gunakan_template_surat then
    if new.templat_surat_id is null then
      raise exception 'Pilih Master Template Surat sebelum mengaktifkan pembuatan draft otomatis.';
    end if;

    select * into v_template
    from public.templat_surat t
    where t.id = new.templat_surat_id
      and t.desa_id = new.desa_id
      and t.aktif = true
      and t.diarsipkan_pada is null;

    if not found then
      raise exception 'Master Template Surat tidak aktif atau bukan milik desa ini.';
    end if;

    if v_template.jenis_layanan_id is not null and v_template.jenis_layanan_id <> new.id then
      raise exception 'Master Template sudah terhubung dengan jenis layanan lain.';
    end if;

    perform pg_catalog.set_config('app.template_service_sync','on',true);
    update public.templat_surat
    set jenis_layanan_id = new.id,
        diperbarui_pada = pg_catalog.statement_timestamp()
    where id = new.templat_surat_id
      and desa_id = new.desa_id
      and jenis_layanan_id is distinct from new.id;
    perform pg_catalog.set_config('app.template_service_sync','off',true);

    perform private.refresh_layanan_formulir_templat(new.templat_surat_id);
  elsif new.templat_surat_id is not null then
    -- Bila opsi dimatikan, lepas juga FK pada layanan agar template bisa dipilih
    -- oleh layanan lain dan tidak meninggalkan tautan yang membingungkan.
    perform pg_catalog.set_config('app.template_service_sync','on',true);
    update public.jenis_layanan
    set templat_surat_id = null,
        diperbarui_pada = pg_catalog.statement_timestamp()
    where id = new.id
      and desa_id = new.desa_id
      and templat_surat_id = new.templat_surat_id;
    perform pg_catalog.set_config('app.template_service_sync','off',true);
  end if;

  return new;
end;
$function$;

revoke all on function private.sync_service_template_link()
  from public, anon, authenticated;

drop trigger if exists trg_sync_service_template_link on public.jenis_layanan;
create trigger trg_sync_service_template_link
after insert or update of gunakan_template_surat, templat_surat_id
on public.jenis_layanan
for each row execute function private.sync_service_template_link();

create or replace function private.sync_template_service_link()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_current_template_id uuid;
begin
  if coalesce(pg_catalog.current_setting('app.template_service_sync', true),'') = 'on' then
    return new;
  end if;

  if new.jenis_layanan_id is distinct from old.jenis_layanan_id then
    perform pg_catalog.set_config('app.template_service_sync','on',true);

    if old.jenis_layanan_id is not null then
      update public.jenis_layanan
      set templat_surat_id = null,
          gunakan_template_surat = false,
          diperbarui_pada = pg_catalog.statement_timestamp()
      where id = old.jenis_layanan_id
        and desa_id = old.desa_id
        and templat_surat_id = old.id;
    end if;

    if new.jenis_layanan_id is not null then
      select s.templat_surat_id into v_current_template_id
      from public.jenis_layanan s
      where s.id = new.jenis_layanan_id
        and s.desa_id = new.desa_id;

      if v_current_template_id is not null and v_current_template_id <> new.id then
        perform pg_catalog.set_config('app.template_service_sync','off',true);
        raise exception 'Jenis layanan sudah terhubung dengan Master Template lain.';
      end if;

      update public.jenis_layanan
      set templat_surat_id = new.id,
          gunakan_template_surat = true,
          diperbarui_pada = pg_catalog.statement_timestamp()
      where id = new.jenis_layanan_id
        and desa_id = new.desa_id;
    end if;

    perform pg_catalog.set_config('app.template_service_sync','off',true);
  end if;

  if new.aktif and new.diarsipkan_pada is null then
    perform private.refresh_layanan_formulir_templat(new.id);
  end if;

  return new;
end;
$function$;

revoke all on function private.sync_template_service_link()
  from public, anon, authenticated;

drop trigger if exists trg_sync_template_service_link on public.templat_surat;
create trigger trg_sync_template_service_link
after update of jenis_layanan_id, aktif, diarsipkan_pada
on public.templat_surat
for each row execute function private.sync_template_service_link();

create or replace function private.sync_published_template_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.diterbitkan = true
     and (tg_op = 'INSERT'
       or new.isi_templat is distinct from old.isi_templat
       or new.konfigurasi_tampilan is distinct from old.konfigurasi_tampilan
       or old.diterbitkan is distinct from new.diterbitkan) then
    perform private.refresh_layanan_formulir_templat(new.templat_surat_id);
  end if;
  return new;
end;
$function$;

revoke all on function private.sync_published_template_fields()
  from public, anon, authenticated;

drop trigger if exists trg_sync_published_template_fields on public.versi_templat_surat;
create trigger trg_sync_published_template_fields
after insert or update of diterbitkan, isi_templat, konfigurasi_tampilan
on public.versi_templat_surat
for each row execute function private.sync_published_template_fields();

-- Perbarui metadata kolom pada katalog publik. Kunci token tetap sama dengan
-- nama_kolom sehingga jawaban portal bisa dipetakan langsung ke {{token}}.
create or replace function public.portal_katalog_layanan()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_result jsonb;
begin
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', jl.id,
        'kode_layanan', jl.kode_layanan,
        'nama_layanan', jl.nama_layanan,
        'kelompok_layanan', jl.kelompok_layanan,
        'deskripsi', jl.deskripsi,
        'estimasi_hari_kerja', jl.estimasi_hari_kerja,
        'perlu_verifikasi_rt_rw', jl.perlu_verifikasi_rt_rw,
        'gunakan_template_surat', jl.gunakan_template_surat,
        'nama_templat_surat', t.nama_templat,
        'persyaratan', coalesce((
          select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
            'id', r.id,
            'nama_persyaratan', r.nama_persyaratan,
            'uraian', r.uraian,
            'wajib', r.wajib,
            'format_diizinkan', r.format_diizinkan,
            'ukuran_maksimum_mb', r.ukuran_maksimum_mb
          ) order by r.urutan, r.nama_persyaratan)
          from public.persyaratan_layanan r
          where r.desa_id = jl.desa_id
            and r.jenis_layanan_id = jl.id
            and r.aktif = true
            and (r.versi_jenis_layanan_id is null or r.versi_jenis_layanan_id = v.id)
        ), '[]'::jsonb),
        'kolom_formulir', coalesce((
          select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
            'id', f.id,
            'nama_kolom', f.nama_kolom,
            'label_kolom', f.label_kolom,
            'tipe_input', f.tipe_input,
            'pilihan', f.pilihan,
            'nilai_bawaan', f.nilai_bawaan,
            'wajib_diisi', f.wajib_diisi,
            'petunjuk', f.petunjuk,
            'aturan_validasi', f.aturan_validasi,
            'sumber_template_surat', f.sumber_template_surat,
            'template_token', f.template_token
          ) order by f.urutan, f.label_kolom)
          from public.kolom_formulir_layanan f
          where f.desa_id = jl.desa_id
            and f.jenis_layanan_id = jl.id
            and f.aktif = true
            and (f.versi_jenis_layanan_id is null or f.versi_jenis_layanan_id = v.id)
        ), '[]'::jsonb)
      )
      order by jl.urutan, jl.nama_layanan
    ), '[]'::jsonb
  )
  into v_result
  from public.jenis_layanan jl
  left join lateral (
    select vjl.id
    from public.versi_jenis_layanan vjl
    where vjl.desa_id = jl.desa_id
      and vjl.jenis_layanan_id = jl.id
      and vjl.diterbitkan = true
      and vjl.berlaku_mulai <= current_date
      and (vjl.berlaku_sampai is null or vjl.berlaku_sampai >= current_date)
    order by vjl.nomor_versi desc
    limit 1
  ) v on true
  left join public.templat_surat t
    on t.id = jl.templat_surat_id
   and t.desa_id = jl.desa_id
  where jl.desa_id = (
      select d.id from public.desa d
      where d.slug = 'bandar-jaya' and d.aktif = true
      limit 1
    )
    and jl.aktif = true
    and jl.tampil_di_masyarakat = true
    and jl.dapat_diajukan_daring = true
    and (
      jl.gunakan_template_surat = false
      or exists (
        select 1 from public.versi_templat_surat v
        where v.desa_id = jl.desa_id
          and v.templat_surat_id = jl.templat_surat_id
          and v.diterbitkan = true
          and v.berlaku_mulai <= current_date
      )
    );

  return v_result;
end;
$function$;

-- Bangun draft HTML otomatis setelah semua jawaban pelayanan berhasil tersimpan.
create or replace function private.create_service_letter_draft(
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
  v_template public.templat_surat%rowtype;
  v_version public.versi_templat_surat%rowtype;
  v_existing_id uuid;
  v_values jsonb;
  v_snapshot jsonb;
  v_html text;
  v_token text;
  v_value jsonb;
  v_text text;
  v_perihal text;
  v_tujuan text;
  v_recipient text;
  v_category text;
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_year text;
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

  if not found or not v_service.gunakan_template_surat then
    return null;
  end if;

  if v_service.templat_surat_id is null then
    raise exception 'Layanan mengaktifkan draft otomatis tetapi Master Template belum dipilih.';
  end if;

  select * into v_template
  from public.templat_surat t
  where t.id = v_service.templat_surat_id
    and t.desa_id = v_request.desa_id
    and t.aktif = true
    and t.diarsipkan_pada is null;

  if not found then
    raise exception 'Master Template untuk layanan ini tidak aktif atau sudah diarsipkan.';
  end if;

  select * into v_version
  from public.versi_templat_surat v
  where v.desa_id = v_request.desa_id
    and v.templat_surat_id = v_template.id
    and v.diterbitkan = true
    and v.berlaku_mulai <= current_date
  order by v.nomor_versi desc, v.dibuat_pada desc
  limit 1;

  if not found then
    raise exception 'Master Template belum memiliki versi terbit yang dapat digunakan.';
  end if;

  select s.id into v_existing_id
  from public.surat_terbit s
  where s.desa_id = v_request.desa_id
    and s.permohonan_id = v_request.id
    and s.templat_surat_id = v_template.id
  order by s.dibuat_pada desc
  limit 1;

  if v_existing_id is not null then
    return v_existing_id;
  end if;

  select a.nilai_jawaban into v_snapshot
  from public.jawaban_formulir_permohonan a
  where a.desa_id = v_request.desa_id
    and a.permohonan_id = v_request.id
    and a.nama_kolom = 'data_pemohon_portal'
  order by a.dibuat_pada
  limit 1;

  v_snapshot := coalesce(v_snapshot, p_data_pemohon, '{}'::jsonb);
  v_values := coalesce(p_jawaban, '{}'::jsonb) || coalesce(p_data_pemohon, '{}'::jsonb);

  v_values := v_values || pg_catalog.jsonb_build_object(
    'nama_penduduk', coalesce(v_snapshot ->> 'nama_lengkap', v_snapshot ->> 'nama_wali', v_values ->> 'nama_penduduk', ''),
    'nama_lengkap', coalesce(v_snapshot ->> 'nama_lengkap', v_snapshot ->> 'nama_wali', v_values ->> 'nama_lengkap', ''),
    'nik', coalesce(v_snapshot ->> 'nik', v_snapshot ->> 'nik_wali', v_values ->> 'nik', ''),
    'nomor_kk', coalesce(v_snapshot ->> 'nomor_kartu_keluarga', v_snapshot ->> 'nomor_kk_wali', v_values ->> 'nomor_kk', ''),
    'nomor_kartu_keluarga', coalesce(v_snapshot ->> 'nomor_kartu_keluarga', v_snapshot ->> 'nomor_kk_wali', ''),
    'tempat_lahir', coalesce(v_snapshot ->> 'tempat_lahir', v_values ->> 'tempat_lahir', ''),
    'tanggal_lahir', coalesce(v_snapshot ->> 'tanggal_lahir', v_values ->> 'tanggal_lahir', ''),
    'jenis_kelamin', coalesce(v_snapshot ->> 'jenis_kelamin', v_values ->> 'jenis_kelamin', ''),
    'agama', coalesce(v_snapshot ->> 'agama', v_values ->> 'agama', ''),
    'status_perkawinan', coalesce(v_snapshot ->> 'status_perkawinan', v_values ->> 'status_perkawinan', ''),
    'pekerjaan', coalesce(v_snapshot ->> 'pekerjaan', v_values ->> 'pekerjaan', ''),
    'kewarganegaraan', coalesce(v_snapshot ->> 'kewarganegaraan', v_values ->> 'kewarganegaraan', ''),
    'alamat', coalesce(v_snapshot ->> 'alamat', v_values ->> 'alamat', ''),
    'alamat_wilayah', coalesce(v_snapshot -> 'alamat_wilayah', v_values -> 'alamat_wilayah', 'null'::jsonb),
    'rt', coalesce(v_snapshot ->> 'rt', v_values ->> 'rt', ''),
    'rw', coalesce(v_snapshot ->> 'rw', v_values ->> 'rw', ''),
    'dusun', coalesce(v_snapshot ->> 'dusun', v_values ->> 'dusun', ''),
    'rt_rw', concat_ws(' / ',
      case when nullif(coalesce(v_snapshot ->> 'rt', v_values ->> 'rt', ''),'') is not null
        then 'RT ' || coalesce(v_snapshot ->> 'rt', v_values ->> 'rt') end,
      case when nullif(coalesce(v_snapshot ->> 'rw', v_values ->> 'rw', ''),'') is not null
        then 'RW ' || coalesce(v_snapshot ->> 'rw', v_values ->> 'rw') end
    ),
    'nomor_surat', 'DRAFT-' || pg_catalog.substr(v_request.id::text, 1, 8),
    'tanggal_surat', pg_catalog.to_char(v_now at time zone 'Asia/Jakarta', 'DD FMMonth YYYY'),
    'tahun_peraturan', pg_catalog.to_char(v_now at time zone 'Asia/Jakarta', 'YYYY'),
    'nama_kepala_desa', coalesce(
      v_version.konfigurasi_tampilan #>> '{editor,layout,signerName}',
      v_version.konfigurasi_tampilan ->> 'signerName',
      ''
    ),
    'qr_verifikasi', '[QR verifikasi dibuat saat naskah diajukan]'
  );

  v_html := v_version.isi_templat;

  for v_token in
    select distinct lower((m.matches)[1])
    from pg_catalog.regexp_matches(
      v_html,
      '[{][{]([a-z][a-z0-9_]*)[}][}]',
      'gi'
    ) as m(matches)
  loop
    v_value := v_values -> v_token;
    if v_value is null or v_value = 'null'::jsonb then
      v_text := '[BELUM DIISI: ' || pg_catalog.upper(replace(v_token, '_', ' ')) || ']';
    elsif pg_catalog.jsonb_typeof(v_value) = 'object' then
      v_text := concat_ws(', ',
        v_value ->> 'village_name',
        v_value ->> 'district_name',
        v_value ->> 'regency_name',
        v_value ->> 'province_name'
      );
    elsif pg_catalog.jsonb_typeof(v_value) = 'array' then
      select string_agg(coalesce(value #>> '{}', value::text), ', ')
      into v_text
      from pg_catalog.jsonb_array_elements(v_value) as item(value);
    else
      v_text := v_value #>> '{}';
    end if;

    v_text := pg_catalog.replace(v_text, '&', '&amp;');
    v_text := pg_catalog.replace(v_text, '<', '&lt;');
    v_text := pg_catalog.replace(v_text, '>', '&gt;');
    v_text := pg_catalog.replace(v_text, '"', '&quot;');
    v_text := pg_catalog.replace(v_text, '''', '&#39;');
    v_text := pg_catalog.replace(v_text, E'\\n', '<br/>');
    v_html := pg_catalog.replace(v_html, '{{' || v_token || '}}', v_text);
  end loop;

  v_perihal := coalesce(
    nullif(v_values ->> 'perihal',''),
    nullif(v_version.konfigurasi_tampilan #>> '{editor,content,perihal}',''),
    nullif(v_version.konfigurasi_tampilan ->> 'perihal',''),
    v_service.nama_layanan
  );
  v_tujuan := coalesce(
    nullif(v_values ->> 'tujuan_surat',''),
    nullif(v_snapshot ->> 'nama_lengkap',''),
    nullif(v_snapshot ->> 'nama_wali',''),
    v_service.nama_layanan
  );
  v_recipient := coalesce(
    nullif(v_snapshot ->> 'nama_lengkap',''),
    nullif(v_snapshot ->> 'nama_wali',''),
    nullif(v_snapshot ->> 'nama_pelapor',''),
    v_tujuan
  );
  v_category := case v_snapshot ->> 'kategori_penduduk'
    when 'NIK_DESA' then 'penduduk_terdaftar'
    when 'NIK_LUAR_DESA' then 'penduduk_luar'
    when 'BELUM_MEMILIKI_NIK_DESA' then 'bayi_baru_lahir'
    else case when v_snapshot ->> 'sumber' = 'master_penduduk'
      then 'penduduk_terdaftar'
      else 'penduduk_luar' end
  end;

  v_year := pg_catalog.to_char(v_now at time zone 'Asia/Jakarta','YYYY');

  insert into public.surat_terbit (
    desa_id, permohonan_id, templat_surat_id, versi_templat_id,
    nomor_surat, tanggal_surat, perihal, nama_penerima,
    is_unregistered, kategori_penerima, data_penerima_snapshot,
    isi_final, file_path, qr_file_path, hash_dokumen,
    status_tanda_tangan, diterbitkan_oleh
  ) values (
    v_request.desa_id, v_request.id, v_template.id, v_version.id,
    'DRAFT-' || pg_catalog.substr(v_request.id::text, 1, 8),
    (v_now at time zone 'Asia/Jakarta')::date,
    v_perihal, v_recipient,
    coalesce(v_snapshot ->> 'kategori_penduduk','') <> 'NIK_DESA',
    v_category, v_snapshot,
    v_html, null, null, null,
    'belum_ditandatangani', null
  ) returning id into v_existing_id;

  insert into public.surat_keluar (
    desa_id, nomor_surat, tanggal_surat, tujuan, perihal,
    ringkasan, file_path, surat_terbit_id, status, dibuat_oleh
  ) values (
    v_request.desa_id,
    'DRAFT-' || pg_catalog.substr(v_request.id::text, 1, 8),
    (v_now at time zone 'Asia/Jakarta')::date,
    v_tujuan,
    v_perihal,
    v_html,
    null,
    v_existing_id,
    'konsep',
    null
  );

  return v_existing_id;
end;
$function$;

revoke all on function private.create_service_letter_draft(uuid,jsonb,jsonb)
  from public, anon, authenticated;

-- Katalog hanya menampilkan format terbit. Permohonan lama tetap tersimpan pada
-- versi template dan field yang berlaku ketika permohonan dibuat.
create or replace function public.portal_kirim_permohonan(
  p_jenis_layanan_id uuid,
  p_kategori_penduduk text,
  p_data_pemohon jsonb,
  p_jawaban jsonb,
  p_catatan_pemohon text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_desa_id uuid;
  v_service public.jenis_layanan%rowtype;
  v_version_id uuid;
  v_resident public.penduduk%rowtype;
  v_resident_id uuid;
  v_wilayah_id uuid;
  v_snapshot jsonb;
  v_request_id uuid;
  v_code text;
  v_field record;
  v_value jsonb;
  v_draft_id uuid;
  v_note text := nullif(left(trim(coalesce(p_catatan_pemohon, '')), 1000), '');
  v_now timestamptz := clock_timestamp();
begin
  if v_user_id is null then
    raise exception 'Silakan masuk sebelum mengirim permohonan.';
  end if;

  if p_data_pemohon is null or jsonb_typeof(p_data_pemohon) <> 'object' then
    raise exception 'Data pemohon belum lengkap.';
  end if;
  if p_jawaban is null or jsonb_typeof(p_jawaban) <> 'object' then
    raise exception 'Format jawaban formulir tidak valid.';
  end if;

  select d.id into v_desa_id
  from public.desa d
  where d.slug = 'bandar-jaya' and d.aktif = true
  limit 1;

  if v_desa_id is null then
    raise exception 'Data Desa Sukarami belum tersedia.';
  end if;

  select * into v_service
  from public.jenis_layanan jl
  where jl.id = p_jenis_layanan_id
    and jl.desa_id = v_desa_id
    and jl.aktif = true
    and jl.tampil_di_masyarakat = true
    and jl.dapat_diajukan_daring = true
  limit 1;

  if not found then
    raise exception 'Layanan tidak tersedia untuk pengajuan daring.';
  end if;

  select vjl.id into v_version_id
  from public.versi_jenis_layanan vjl
  where vjl.desa_id = v_desa_id
    and vjl.jenis_layanan_id = p_jenis_layanan_id
    and vjl.diterbitkan = true
    and vjl.berlaku_mulai <= current_date
    and (vjl.berlaku_sampai is null or vjl.berlaku_sampai >= current_date)
  order by vjl.nomor_versi desc
  limit 1;

  if p_kategori_penduduk = 'NIK_DESA' then
    select w.* into v_resident
    from public.pengaitan_akun_penduduk a
    join public.penduduk w on w.id = a.penduduk_id and w.desa_id = a.desa_id
    where a.auth_user_id = v_user_id
      and a.desa_id = v_desa_id
      and a.status_verifikasi = 'disetujui'
      and w.status_penduduk = 'aktif'
    limit 1;

    if not found then
      raise exception 'Akun belum terhubung dan diverifikasi dengan data penduduk desa. Hubungi petugas pelayanan untuk proses pengaitan.';
    end if;

    v_resident_id := v_resident.id;
    v_wilayah_id := v_resident.wilayah_id;
    v_snapshot := pg_catalog.jsonb_build_object(
      'versi', 1,
      'sumber', 'master_penduduk',
      'kategori_penduduk', p_kategori_penduduk,
      'nama_lengkap', v_resident.nama_lengkap,
      'nik', v_resident.nik,
      'nomor_kartu_keluarga', v_resident.nomor_kartu_keluarga,
      'tempat_lahir', v_resident.tempat_lahir,
      'tanggal_lahir', v_resident.tanggal_lahir,
      'jenis_kelamin', v_resident.jenis_kelamin,
      'agama', v_resident.agama,
      'status_perkawinan', v_resident.status_perkawinan,
      'pekerjaan', v_resident.pekerjaan,
      'pendidikan_terakhir', v_resident.pendidikan_terakhir,
      'kewarganegaraan', v_resident.kewarganegaraan,
      'alamat', v_resident.alamat,
      'alamat_wilayah', v_resident.alamat_wilayah,
      'rt', v_resident.rt,
      'rw', v_resident.rw,
      'dusun', v_resident.dusun
    );
  elsif p_kategori_penduduk = 'NIK_LUAR_DESA' then
    if length(regexp_replace(coalesce(p_data_pemohon->>'nik', ''), '[^0-9]', '', 'g')) <> 16
       or nullif(trim(coalesce(p_data_pemohon->>'nama_lengkap', '')), '') is null
       or nullif(trim(coalesce(p_data_pemohon->>'tanggal_lahir', '')), '') is null then
      raise exception 'Nama, NIK 16 digit, dan tanggal lahir wajib dilengkapi untuk warga luar desa.';
    end if;
    v_snapshot := p_data_pemohon || pg_catalog.jsonb_build_object(
      'versi', 1,
      'sumber', 'input_pemohon',
      'kategori_penduduk', p_kategori_penduduk
    );
  elsif p_kategori_penduduk = 'BELUM_MEMILIKI_NIK_DESA' then
    if nullif(trim(coalesce(p_data_pemohon->>'nama_wali', '')), '') is null
       or nullif(trim(coalesce(p_data_pemohon->>'nik_wali', '')), '') is null
       or nullif(trim(coalesce(p_data_pemohon->>'tanggal_lahir', '')), '') is null then
      raise exception 'Nama wali, NIK wali, dan tanggal lahir anak wajib dilengkapi untuk pengajuan bayi/belum memiliki NIK.';
    end if;
    v_snapshot := p_data_pemohon || pg_catalog.jsonb_build_object(
      'versi', 1,
      'sumber', 'input_pemohon',
      'kategori_penduduk', p_kategori_penduduk
    );
  else
    raise exception 'Kategori penduduk tidak dikenali.';
  end if;

  -- Validasi seluruh field dinamis. Nama field sama dengan token template.
  for v_field in
    select f.id, f.nama_kolom, f.label_kolom, f.wajib_diisi
    from public.kolom_formulir_layanan f
    where f.desa_id = v_desa_id
      and f.jenis_layanan_id = p_jenis_layanan_id
      and f.aktif = true
      and (f.versi_jenis_layanan_id is null or f.versi_jenis_layanan_id = v_version_id)
    order by f.urutan, f.label_kolom
  loop
    v_value := p_jawaban -> v_field.nama_kolom;
    if v_field.wajib_diisi and (
      v_value is null or v_value = 'null'::jsonb or v_value = '""'::jsonb
    ) then
      raise exception 'Kolom wajib belum diisi: %.', v_field.label_kolom;
    end if;
  end loop;

  v_code := 'BJ-' || to_char(v_now at time zone 'Asia/Jakarta', 'YYYYMMDD')
    || '-' || upper(substr(encode(extensions.gen_random_bytes(5), 'hex'), 1, 8));

  perform set_config('app.permohonan_portal_workflow', 'on', true);

  insert into public.permohonan_layanan (
    desa_id, kode_permohonan, jenis_layanan_id, versi_jenis_layanan_id,
    pemohon_penduduk_id, wilayah_id, diajukan_oleh, tanggal_pengajuan,
    status_permohonan, prioritas, catatan_pemohon
  ) values (
    v_desa_id, v_code, p_jenis_layanan_id, v_version_id,
    v_resident_id, v_wilayah_id, v_user_id, v_now,
    'diajukan', 'normal', v_note
  ) returning id into v_request_id;

  insert into public.jawaban_formulir_permohonan (
    desa_id, permohonan_id, kolom_formulir_id, nama_kolom, nilai_jawaban, dibuat_pada, diperbarui_pada
  ) values (
    v_desa_id, v_request_id, null, 'data_pemohon_portal', v_snapshot, v_now, v_now
  );

  for v_field in
    select f.id, f.nama_kolom
    from public.kolom_formulir_layanan f
    where f.desa_id = v_desa_id
      and f.jenis_layanan_id = p_jenis_layanan_id
      and f.aktif = true
      and (f.versi_jenis_layanan_id is null or f.versi_jenis_layanan_id = v_version_id)
    order by f.urutan, f.label_kolom
  loop
    v_value := p_jawaban -> v_field.nama_kolom;
    if v_value is not null and v_value <> 'null'::jsonb then
      insert into public.jawaban_formulir_permohonan (
        desa_id, permohonan_id, kolom_formulir_id, nama_kolom, nilai_jawaban, dibuat_pada, diperbarui_pada
      ) values (
        v_desa_id, v_request_id, v_field.id, v_field.nama_kolom, v_value, v_now, v_now
      );
    end if;
  end loop;

  insert into public.riwayat_status_permohonan (
    desa_id, permohonan_id, status_sebelumnya, status_baru,
    catatan, diubah_oleh, diubah_pada
  ) values (
    v_desa_id, v_request_id, null, 'diajukan',
    'Permohonan dikirim melalui Portal Pelayanan Masyarakat.', v_user_id, v_now
  );

  if v_service.gunakan_template_surat then
    v_draft_id := private.create_service_letter_draft(
      v_request_id, v_snapshot, coalesce(p_jawaban,'{}'::jsonb)
    );
  end if;

  perform set_config('app.permohonan_portal_workflow', 'off', true);

  return pg_catalog.jsonb_build_object(
    'id', v_request_id,
    'kode_permohonan', v_code,
    'tanggal_pengajuan', v_now,
    'status_permohonan', 'diajukan',
    'draft_surat_id', v_draft_id
  );
end;
$function$;

-- Link notifikasi membawa perangkat langsung ke editor draft terkait, bukan
-- sekadar ke halaman umum arsip.
create or replace function private.notify_letter_register_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.status = 'konsep' and new.surat_terbit_id is not null then
    perform private.emit_village_notification(
      new.desa_id,
      'draft_surat_baru',
      'surat_keluar',
      new.id,
      pg_catalog.jsonb_build_object(
        'nomor_surat', coalesce(new.nomor_surat, ''),
        'perihal', coalesce(new.perihal, 'Surat'),
        'tujuan', coalesce(new.tujuan, 'Penerima belum tercatat')
      ),
      '/perangkat/surat-arsip/draft/' || new.surat_terbit_id::text
    );
  else
    perform private.emit_village_notification(
      new.desa_id,
      'surat_keluar_baru',
      'surat_keluar',
      new.id,
      pg_catalog.jsonb_build_object(
        'perihal', new.perihal,
        'nomor_surat', coalesce(new.nomor_surat, '')
      ),
      '/perangkat/surat-arsip'
    );
  end if;
  return new;
end;
$function$;

-- Simpan hasil render PDF dari editor draft, baik versi pertama maupun revisi.
-- Snapshot isi sebelumnya tetap disimpan sebagai audit trail; naskah lama tidak ditimpa.
create or replace function public.simpan_draft_otomatis_surat(
  p_surat_terbit_id uuid,
  p_file_path text,
  p_qr_file_path text,
  p_hash_dokumen text,
  p_isi_final text,
  p_hash_sebelumnya text,
  p_nomor_surat text,
  p_tanggal_surat date,
  p_perihal text,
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
  v_letter public.surat_terbit%rowtype;
  v_flow public.alur_penandatanganan_surat%rowtype;
  v_register_status text;
  v_previous_flow_id uuid;
  v_note text;
begin
  select u.id, u.desa_id into v_actor_id, v_desa_id
  from public.pengguna u
  where u.auth_user_id = (select auth.uid())
    and u.status_akun = 'aktif'
  limit 1;

  if v_actor_id is null or not private.has_active_village_role(
    v_desa_id,
    array[
      'administrator_platform','sekretaris_desa','kasi_pemerintahan',
      'operator_desa','petugas_pelayanan'
    ]::text[]
  ) then
    raise exception 'Akun tidak memiliki kewenangan untuk menyimpan atau merevisi draft surat.';
  end if;

  if p_isi_final is null or pg_catalog.length(p_isi_final) < 20
     or pg_catalog.length(p_isi_final) > 1000000 then
    raise exception 'Isi surat kosong atau melebihi batas 1 MB.';
  end if;

  if p_hash_dokumen is null or p_hash_dokumen !~ '^[0-9a-fA-F]{64}$'
     or nullif(trim(coalesce(p_nomor_surat,'')),'') is null
     or p_tanggal_surat is null then
    raise exception 'Hash, nomor, atau tanggal surat tidak valid.';
  end if;

  if split_part(coalesce(p_file_path,''),'/',1) <> v_desa_id::text
     or split_part(coalesce(p_file_path,''),'/',2) !~ '^[0-9]{4}$'
     or lower(storage.extension(coalesce(p_file_path,''))) <> 'pdf'
     or split_part(coalesce(p_qr_file_path,''),'/',1) <> v_desa_id::text
     or split_part(coalesce(p_qr_file_path,''),'/',2) !~ '^[0-9]{4}$'
     or lower(storage.extension(coalesce(p_qr_file_path,''))) <> 'pdf' then
    raise exception 'Lokasi PDF revisi tidak sesuai struktur arsip desa.';
  end if;

  select * into v_letter
  from public.surat_terbit s
  where s.id = p_surat_terbit_id
    and s.desa_id = v_desa_id
  for update;

  if not found or v_letter.status_tanda_tangan <> 'belum_ditandatangani' then
    raise exception 'Draft tidak ditemukan, telah ditandatangani, atau tidak dapat diubah.';
  end if;

  if v_letter.hash_dokumen is null then
    if p_hash_sebelumnya is not null then
      raise exception 'Draft baru berubah sejak dibuka. Muat ulang editor.';
    end if;
  elsif lower(v_letter.hash_dokumen) <> lower(coalesce(p_hash_sebelumnya,'')) then
    raise exception 'Draft telah berubah sejak dibuka. Muat ulang editor sebelum menyimpan revisi.';
  end if;

  select sk.status into v_register_status
  from public.surat_keluar sk
  where sk.desa_id = v_desa_id
    and sk.surat_terbit_id = p_surat_terbit_id
  order by sk.dibuat_pada desc
  limit 1
  for update;

  if not found or v_register_status <> 'konsep' then
    raise exception 'Surat tidak lagi berada pada tahap Draft Surat.';
  end if;

  select * into v_flow
  from public.alur_penandatanganan_surat f
  where f.desa_id = v_desa_id
    and f.surat_terbit_id = p_surat_terbit_id
  order by f.dibuat_pada desc, f.id desc
  limit 1
  for update;

  if found and v_flow.status <> 'perlu_perbaikan' then
    raise exception 'Surat sedang dalam proses pemeriksaan atau penandatanganan dan tidak dapat diedit.';
  end if;
  if found then
    v_previous_flow_id := v_flow.id;
  end if;

  if not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'arsip-surat-private'
      and o.name = p_file_path
  ) then
    raise exception 'PDF hasil render belum tersimpan di arsip privat.';
  end if;
  if not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'surat-pdf-qr'
      and o.name = p_qr_file_path
  ) then
    raise exception 'PDF untuk QR verifikasi belum tersimpan.';
  end if;

  v_note := nullif(pg_catalog.left(pg_catalog.trim(coalesce(p_catatan,'')),1000), '');

  insert into public.riwayat_revisi_draft_surat (
    desa_id, surat_terbit_id, alur_penandatanganan_id, dilakukan_oleh,
    catatan, isi_sebelumnya, isi_baru, file_sebelumnya, file_baru,
    hash_sebelumnya, hash_baru
  ) values (
    v_desa_id, p_surat_terbit_id, v_previous_flow_id, v_actor_id,
    v_note, coalesce(v_letter.isi_final,''), p_isi_final,
    v_letter.file_path, p_file_path, v_letter.hash_dokumen, lower(p_hash_dokumen)
  );

  perform pg_catalog.set_config('app.penandatanganan_workflow','on',true);

  update public.surat_terbit
  set isi_final = p_isi_final,
      nomor_surat = p_nomor_surat,
      tanggal_surat = p_tanggal_surat,
      perihal = nullif(trim(coalesce(p_perihal,'')), ''),
      file_path = p_file_path,
      qr_file_path = p_qr_file_path,
      hash_dokumen = lower(p_hash_dokumen)
  where id = p_surat_terbit_id
    and desa_id = v_desa_id
    and (
      (v_letter.hash_dokumen is null and hash_dokumen is null)
      or lower(hash_dokumen) = lower(v_letter.hash_dokumen)
    );

  if not found then
    raise exception 'Arsip surat berubah saat revisi disimpan. Muat ulang editor.';
  end if;

  update public.surat_keluar
  set nomor_surat = p_nomor_surat,
      tanggal_surat = p_tanggal_surat,
      perihal = coalesce(nullif(trim(coalesce(p_perihal,'')), ''), perihal),
      file_path = p_file_path,
      diperbarui_pada = pg_catalog.statement_timestamp()
  where desa_id = v_desa_id
    and surat_terbit_id = p_surat_terbit_id;

  perform pg_catalog.set_config('app.penandatanganan_workflow','off',true);
  return p_surat_terbit_id;
end;
$function$;

revoke all on function public.simpan_draft_otomatis_surat(uuid,text,text,text,text,text,text,date,text,text)
  from public, anon;
grant execute on function public.simpan_draft_otomatis_surat(uuid,text,text,text,text,text,text,date,text,text)
  to authenticated;
