begin;

-- 1. Satu versi template dapat menyumbang field penerima dan field tambahan.
-- Token duplikat digabung; urutan dan definisi pertama menjadi acuan formulir.
create or replace function private.template_recipient_fields_for_version(p_version_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  with config as (
    select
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
      end as recipient_fields,
      case
        when pg_catalog.jsonb_typeof(coalesce(
          v.konfigurasi_tampilan #> '{editor,layout,customFields}',
          v.konfigurasi_tampilan -> 'customFields'
        )) = 'array'
        then coalesce(
          v.konfigurasi_tampilan #> '{editor,layout,customFields}',
          v.konfigurasi_tampilan -> 'customFields'
        )
        else '[]'::jsonb
      end as custom_fields
    from public.versi_templat_surat v
    where v.id = p_version_id
  ),
  all_fields as (
    select item.field, 1 as source_order, item.ordinality::integer as source_index
    from config c
    cross join lateral pg_catalog.jsonb_array_elements(c.recipient_fields)
      with ordinality as item(field, ordinality)
    union all
    select item.field, 2 as source_order, item.ordinality::integer as source_index
    from config c
    cross join lateral pg_catalog.jsonb_array_elements(c.custom_fields)
      with ordinality as item(field, ordinality)
  ),
  ranked as (
    select
      field,
      source_order,
      source_index,
      coalesce(field ->> 'key','') as field_key,
      case
        when coalesce(field ->> 'order','') ~ '^[0-9]{1,5}$'
        then (field ->> 'order')::integer
        else source_index
      end as display_order,
      pg_catalog.row_number() over (
        partition by coalesce(field ->> 'key','')
        order by source_order, source_index
      ) as duplicate_rank
    from all_fields
    where coalesce(field ->> 'key','') <> ''
  )
  select coalesce(
    pg_catalog.jsonb_agg(field order by display_order, source_order, field_key),
    '[]'::jsonb
  )
  from ranked
  where duplicate_rank = 1;
$function$;

revoke all on function private.template_recipient_fields_for_version(uuid)
  from public, anon, authenticated;

-- 2. Pertanyaan tambahan yang aktif ikut membentuk formulir walau tokennya
-- belum disisipkan ke paragraf surat. Isi template asli tidak diubah.
create or replace function private.template_content_with_custom_questions(p_version_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $function$
  select coalesce(v.isi_templat, '') ||
    case
      when coalesce(tokens.extra_tokens, '') = '' then ''
      else E'\n' || tokens.extra_tokens
    end
  from public.versi_templat_surat v
  cross join lateral (
    select pg_catalog.string_agg(token, E'\n' order by token) as extra_tokens
    from (
      select distinct '{{' || (field ->> 'key') || '}}' as token
      from pg_catalog.jsonb_array_elements(
        private.template_recipient_fields_for_version(v.id)
      ) as item(field)
      where coalesce(field ->> 'id','') like 'custom-%'
        and coalesce((field ->> 'enabled')::boolean, false)
        and coalesce(field ->> 'key','') ~ '^[a-z][a-z0-9_]{0,63}$'
    ) custom_tokens
  ) tokens
  where v.id = p_version_id;
$function$;

revoke all on function private.template_content_with_custom_questions(uuid)
  from public, anon, authenticated;

-- 3. Perbarui generator form gabungan supaya membaca isi semua template,
-- termasuk customFields dan recipientFields.
do $migration$
declare
  v_definition text;
  v_before text;
  v_field_array_block text;
begin
  v_definition := pg_catalog.pg_get_functiondef(
    'private.refresh_layanan_formulir_multi_template(uuid)'::regprocedure
  );
  v_before := v_definition;

  v_field_array_block := $block$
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
  $block$;

  v_definition := pg_catalog.replace(
    v_definition,
    'v.isi_templat,',
    'private.template_content_with_custom_questions(v.id),'
  );
  v_definition := pg_catalog.replace(
    v_definition,
    v_field_array_block,
    'private.template_recipient_fields_for_version(v.id)'
  );

  if v_definition = v_before
     or position('template_content_with_custom_questions(v.id)' in v_definition) = 0
     or position('template_recipient_fields_for_version(v.id)' in v_definition) = 0 then
    raise exception 'Sinkronisasi form Multi Master Template tidak dapat diperbarui.';
  end if;

  execute v_definition;
end;
$migration$;

-- 4. Ambil field identitas kependudukan dari seluruh template layanan.
-- Key yang sama hanya muncul sekali; konfigurasi template dengan urutan teratas
-- menjadi acuan agar warga tidak diminta mengisi identitas yang sama berulang.
create or replace function private.layanan_field_kependudukan(p_service_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_service public.jenis_layanan%rowtype;
  v_fields jsonb;
begin
  select * into v_service
  from public.jenis_layanan s
  where s.id = p_service_id;

  if not found then
    return null;
  end if;

  with candidates as (
    select
      item.field,
      lts.urutan as service_order,
      v.nomor_versi,
      item.ordinality::integer as field_order,
      coalesce(item.field ->> 'key','') as field_key,
      pg_catalog.row_number() over (
        partition by coalesce(item.field ->> 'key','')
        order by lts.urutan, v.nomor_versi desc, item.ordinality
      ) as duplicate_rank
    from public.layanan_template_surat lts
    join public.templat_surat t
      on t.id = lts.templat_surat_id
     and t.desa_id = lts.desa_id
     and t.aktif = true
     and t.diarsipkan_pada is null
    join lateral (
      select v.id, v.nomor_versi, v.konfigurasi_tampilan
      from public.versi_templat_surat v
      where v.desa_id = t.desa_id
        and v.templat_surat_id = t.id
        and v.diterbitkan = true
        and v.berlaku_mulai <= current_date
      order by v.nomor_versi desc, v.dibuat_pada desc
      limit 1
    ) v on true
    cross join lateral pg_catalog.jsonb_array_elements(
      case
        when pg_catalog.jsonb_typeof(coalesce(
          v.konfigurasi_tampilan #> '{editor,layout,standardResidentFields}',
          v.konfigurasi_tampilan -> 'standardResidentFields'
        )) = 'array'
        then coalesce(
          v.konfigurasi_tampilan #> '{editor,layout,standardResidentFields}',
          v.konfigurasi_tampilan -> 'standardResidentFields'
        )
        else '[]'::jsonb
      end
    ) with ordinality as item(field, ordinality)
    where lts.desa_id = v_service.desa_id
      and lts.jenis_layanan_id = v_service.id
      and lts.aktif = true
      and coalesce(item.field ->> 'key','') <> ''
  )
  select pg_catalog.jsonb_agg(
    field order by
      case
        when coalesce(field ->> 'order','') ~ '^[0-9]{1,5}$'
        then (field ->> 'order')::integer
        else field_order
      end,
      service_order,
      field_key
  )
  into v_fields
  from candidates
  where duplicate_rank = 1;

  if v_fields is not null and pg_catalog.jsonb_array_length(v_fields) > 0 then
    return v_fields;
  end if;

  -- Kompatibilitas layanan lama yang belum mempunyai relasi multi-template.
  if v_service.templat_surat_id is not null then
    select coalesce(
      v.konfigurasi_tampilan #> '{editor,layout,standardResidentFields}',
      v.konfigurasi_tampilan -> 'standardResidentFields'
    )
    into v_fields
    from public.versi_templat_surat v
    where v.desa_id = v_service.desa_id
      and v.templat_surat_id = v_service.templat_surat_id
      and v.diterbitkan = true
      and v.berlaku_mulai <= current_date
    order by v.nomor_versi desc, v.dibuat_pada desc
    limit 1;
  end if;

  return v_fields;
end;
$function$;

revoke all on function private.layanan_field_kependudukan(uuid)
  from public, anon, authenticated;

-- 5. Validasi field identitas wajib dari gabungan konfigurasi template layanan.
do $migration$
declare
  v_definition text;
  v_before text;
  v_old_query text;
begin
  v_definition := pg_catalog.pg_get_functiondef(
    'private.apply_standard_resident_template_fields()'::regprocedure
  );
  v_before := v_definition;

  -- Ganti sumber template tunggal pada konteks menjadi ID jenis layanan.
  v_definition := pg_catalog.replace(
    v_definition,
    'jl.templat_surat_id',
    'jl.id as jenis_layanan_id'
  );

  v_old_query := $query$
  select coalesce(
    tv.konfigurasi_tampilan #> '{editor,layout,standardResidentFields}',
    tv.konfigurasi_tampilan -> 'standardResidentFields'
  )
  into v_fields
  from public.versi_templat_surat tv
  where tv.desa_id = v_context.desa_id
    and tv.templat_surat_id = v_context.templat_surat_id
    and tv.diterbitkan = true
    and tv.berlaku_mulai <= current_date
  order by tv.nomor_versi desc, tv.dibuat_pada desc
  limit 1;$query$;

  v_definition := pg_catalog.replace(
    v_definition,
    v_old_query,
    '  v_fields := private.layanan_field_kependudukan(v_context.jenis_layanan_id);'
  );
  v_definition := pg_catalog.replace(
    v_definition,
    'v_context.templat_surat_id is null',
    'v_context.jenis_layanan_id is null'
  );

  if v_definition = v_before
     or position('v_context.jenis_layanan_id' in v_definition) = 0
     or position('layanan_field_kependudukan(v_context.jenis_layanan_id)' in v_definition) = 0 then
    raise exception 'Validasi field kependudukan belum dapat dialihkan ke Multi Master Template.';
  end if;

  execute v_definition;
end;
$migration$;

-- 6. Katalog publik mengirim daftar field identitas dan nama seluruh template
-- aktif pada layanan, bukan hanya template yang tertulis pada FK lama.
do $migration$
declare
  v_definition text;
  v_before text;
  v_old_resident_block text;
  v_old_filter text;
begin
  v_definition := pg_catalog.pg_get_functiondef(
    'public.portal_katalog_layanan()'::regprocedure
  );
  v_before := v_definition;

  v_definition := pg_catalog.replace(
    v_definition,
    $old$        'gunakan_template_surat', jl.gunakan_template_surat,$old$,
    $new$        'gunakan_template_surat', (
          jl.gunakan_template_surat
          or exists (
            select 1 from public.layanan_template_surat lts
            where lts.desa_id = jl.desa_id
              and lts.jenis_layanan_id = jl.id
              and lts.aktif = true
          )
        ),$new$
  );

  v_definition := pg_catalog.replace(
    v_definition,
    $old$        'nama_templat_surat', t.nama_templat,$old$,
    $new$        'nama_templat_surat', coalesce((
          select pg_catalog.string_agg(t2.nama_templat, ', ' order by lts.urutan, t2.nama_templat)
          from public.layanan_template_surat lts
          join public.templat_surat t2
            on t2.id = lts.templat_surat_id
           and t2.desa_id = lts.desa_id
          where lts.desa_id = jl.desa_id
            and lts.jenis_layanan_id = jl.id
            and lts.aktif = true
            and t2.aktif = true
            and t2.diarsipkan_pada is null
        ), t.nama_templat),$new$
  );

  v_old_resident_block := $old$
        'field_kependudukan', (
          select case
            when pg_catalog.jsonb_typeof(coalesce(
              tv.konfigurasi_tampilan #> '{editor,layout,standardResidentFields}',
              tv.konfigurasi_tampilan -> 'standardResidentFields'
            )) = 'array'
            then coalesce(
              tv.konfigurasi_tampilan #> '{editor,layout,standardResidentFields}',
              tv.konfigurasi_tampilan -> 'standardResidentFields'
            )
            else null
          end
          from public.versi_templat_surat tv
          where tv.desa_id = jl.desa_id
            and tv.templat_surat_id = jl.templat_surat_id
            and tv.diterbitkan = true
            and tv.berlaku_mulai <= current_date
          order by tv.nomor_versi desc, tv.dibuat_pada desc
          limit 1
        ),$old$;

  v_definition := pg_catalog.replace(
    v_definition,
    v_old_resident_block,
    $new$        'field_kependudukan', private.layanan_field_kependudukan(jl.id),$new$
  );

  v_old_filter := $old$
    and (
      jl.gunakan_template_surat = false
      or exists (
        select 1 from public.versi_templat_surat tv
        where tv.desa_id = jl.desa_id
          and tv.templat_surat_id = jl.templat_surat_id
          and tv.diterbitkan = true
          and tv.berlaku_mulai <= current_date
      )
    );$old$;

  v_definition := pg_catalog.replace(
    v_definition,
    v_old_filter,
    $new$
    and (
      not (
        jl.gunakan_template_surat
        or exists (
          select 1 from public.layanan_template_surat lts
          where lts.desa_id = jl.desa_id
            and lts.jenis_layanan_id = jl.id
            and lts.aktif = true
        )
      )
      or exists (
        select 1
        from public.layanan_template_surat lts
        join public.templat_surat t2
          on t2.id = lts.templat_surat_id
         and t2.desa_id = lts.desa_id
         and t2.aktif = true
         and t2.diarsipkan_pada is null
        join public.versi_templat_surat tv
          on tv.templat_surat_id = t2.id
         and tv.desa_id = t2.desa_id
         and tv.diterbitkan = true
         and tv.berlaku_mulai <= current_date
        where lts.desa_id = jl.desa_id
          and lts.jenis_layanan_id = jl.id
          and lts.aktif = true
      )
      or (
        jl.gunakan_template_surat
        and jl.templat_surat_id is not null
        and exists (
          select 1 from public.versi_templat_surat tv
          where tv.desa_id = jl.desa_id
            and tv.templat_surat_id = jl.templat_surat_id
            and tv.diterbitkan = true
            and tv.berlaku_mulai <= current_date
        )
      )
    );$new$
  );

  if v_definition = v_before
     or position('layanan_field_kependudukan(jl.id)' in v_definition) = 0
     or position('public.layanan_template_surat' in v_definition) = 0
     or position('field_kependudukan' in v_definition) = 0 then
    raise exception 'Katalog Portal Pelayanan belum dapat dihubungkan ke Multi Master Template.';
  end if;

  execute v_definition;
end;
$migration$;

-- 7. Status dokumen ikut diperbarui ketika setiap surat ditandatangani atau
-- dibatalkan. Satu permohonan tetap menyimpan status per dokumen.
create or replace function private.sync_permohonan_template_surat_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  update public.permohonan_template_surat p
  set surat_terbit_id = coalesce(p.surat_terbit_id, new.id),
      status_dokumen = case
        when new.status_tanda_tangan = 'ditandatangani' then 'selesai'
        when new.status_tanda_tangan = 'dibatalkan' then 'dibatalkan'
        else 'draft_terbuat'
      end,
      catatan_error = null,
      diperbarui_pada = pg_catalog.statement_timestamp()
  where p.desa_id = new.desa_id
    and p.permohonan_id = new.permohonan_id
    and p.templat_surat_id = new.templat_surat_id
    and (p.surat_terbit_id is null or p.surat_terbit_id = new.id);

  return new;
end;
$function$;

revoke all on function private.sync_permohonan_template_surat_status()
  from public, anon, authenticated;

drop trigger if exists trg_sync_permohonan_template_surat_status on public.surat_terbit;
create trigger trg_sync_permohonan_template_surat_status
after insert or update of status_tanda_tangan
on public.surat_terbit
for each row execute function private.sync_permohonan_template_surat_status();

-- Hentikan sinkronisasi formulir versi tunggal. Semua perubahan versi layanan
-- kini ditangani oleh trigger multi-template.
drop trigger if exists trg_sync_published_template_fields on public.versi_templat_surat;

-- Sinkronisasi ulang seluruh layanan yang sudah memiliki konfigurasi dokumen.
do $migration$
declare
  v_service_id uuid;
begin
  for v_service_id in
    select distinct lts.jenis_layanan_id
    from public.layanan_template_surat lts
    where lts.aktif = true
  loop
    perform private.refresh_layanan_formulir_multi_template(v_service_id);
  end loop;
end;
$migration$;

commit;
