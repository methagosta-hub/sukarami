begin;

-- Build a short spoken address: street, RT/RW, dusun, then village/kelurahan.
-- Province, regency, district, postal code and internal draft identifiers are
-- deliberately excluded from the spoken version.
create or replace function private.notification_address_until_village(
  p_desa_id uuid,
  p_penduduk_id uuid,
  p_snapshot jsonb
)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_street text;
  v_rt text;
  v_rw text;
  v_dusun text;
  v_village text;
  v_village_type text;
  v_parts text[];
begin
  with recursive person as (
    select p.id, p.desa_id, p.wilayah_id, p.alamat, p.rt, p.rw,
           p.dusun, p.alamat_wilayah
    from public.penduduk p
    where p.id = p_penduduk_id
      and p.desa_id = p_desa_id
    limit 1
  ),
  hierarchy as (
    select w.id, w.wilayah_induk_id, w.jenis_wilayah, w.nama_wilayah, 0 as depth
    from person p
    join public.wilayah_administratif w
      on w.id = p.wilayah_id
     and w.desa_id = p.desa_id
    union all
    select parent.id, parent.wilayah_induk_id, parent.jenis_wilayah,
           parent.nama_wilayah, child.depth + 1
    from hierarchy child
    join public.wilayah_administratif parent
      on parent.id = child.wilayah_induk_id
     and parent.desa_id = p_desa_id
    where child.depth < 10
  ),
  village as (
    select h.nama_wilayah, h.jenis_wilayah
    from hierarchy h
    where lower(h.jenis_wilayah) in ('desa', 'kelurahan')
    order by h.depth desc
    limit 1
  ),
  dusun_row as (
    select h.nama_wilayah
    from hierarchy h
    where lower(h.jenis_wilayah) = 'dusun'
    order by h.depth desc
    limit 1
  )
  select
    coalesce(
      nullif(pg_catalog.btrim(p.alamat), ''),
      nullif(pg_catalog.btrim(p_snapshot ->> 'alamat'), ''),
      nullif(pg_catalog.btrim(p_snapshot ->> 'alamat_domisili'), ''),
      ''
    ),
    coalesce(nullif(pg_catalog.btrim(p.rt), ''), nullif(pg_catalog.btrim(p_snapshot ->> 'rt'), ''), ''),
    coalesce(nullif(pg_catalog.btrim(p.rw), ''), nullif(pg_catalog.btrim(p_snapshot ->> 'rw'), ''), ''),
    coalesce(
      nullif(pg_catalog.btrim(p.dusun), ''),
      nullif(pg_catalog.btrim(p_snapshot ->> 'dusun'), ''),
      nullif(pg_catalog.btrim(dusun_row.nama_wilayah), ''),
      ''
    ),
    coalesce(
      nullif(pg_catalog.btrim(p_snapshot -> 'alamat_wilayah' ->> 'village_name'), ''),
      nullif(pg_catalog.btrim(p.alamat_wilayah ->> 'village_name'), ''),
      nullif(pg_catalog.btrim(village.nama_wilayah), ''),
      ''
    ),
    coalesce(
      nullif(pg_catalog.btrim(p_snapshot -> 'alamat_wilayah' ->> 'village_type'), ''),
      nullif(pg_catalog.btrim(p.alamat_wilayah ->> 'village_type'), ''),
      nullif(pg_catalog.btrim(village.jenis_wilayah), ''),
      ''
    )
  into v_street, v_rt, v_rw, v_dusun, v_village, v_village_type
  from (select 1) as anchor
  left join person p on true
  left join village on true
  left join dusun_row on true;

  if v_street <> '' then
    if v_street ~* '^(jl\.?|jln\.?)[[:space:]]*' then
      v_street := pg_catalog.regexp_replace(v_street, '^(jl\.?|jln\.?)[[:space:]]*', 'Jalan ', 'i');
    elsif v_street !~* '^(jalan|gang|lorong)([[:space:]]|$)' then
      v_street := 'Jalan ' || v_street;
    end if;
  end if;

  if v_rt <> '' then
    v_rt := 'RT ' || pg_catalog.regexp_replace(v_rt, '^rt[[:space:]]*', '', 'i');
  end if;
  if v_rw <> '' then
    v_rw := 'RW ' || pg_catalog.regexp_replace(v_rw, '^rw[[:space:]]*', '', 'i');
  end if;
  if v_dusun <> '' and v_dusun !~* '^dusun([[:space:]]|$)' then
    v_dusun := 'Dusun ' || v_dusun;
  end if;

  if v_village <> '' and v_village !~* '^(desa|kelurahan)([[:space:]]|$)' then
    if lower(v_village_type) = 'kelurahan' then
      v_village := 'Kelurahan ' || v_village;
    elsif lower(v_village_type) = 'desa' then
      v_village := 'Desa ' || v_village;
    else
      v_village := 'Desa/Kelurahan ' || v_village;
    end if;
  end if;

  v_parts := array[
    nullif(v_street, ''),
    nullif(pg_catalog.concat_ws(' ', nullif(v_rt, ''), nullif(v_rw, '')), ''),
    nullif(v_dusun, ''),
    nullif(v_village, '')
  ];

  return coalesce(
    nullif(pg_catalog.array_to_string(pg_catalog.array_remove(v_parts, null::text), ', '), ''),
    'Alamat belum tercatat'
  );
end;
$function$;

revoke all on function private.notification_address_until_village(uuid,uuid,jsonb)
  from public, anon, authenticated;

-- Extend the existing metadata provider with the short address field.
do $metadata$
declare
  v_definition text;
  v_anchor_snapshot text := $anchor$      nullif(snapshot.value->>'nama_anak', '') as nama_anak
    from snapshot$anchor$;
  v_replacement_snapshot text := $replacement$      nullif(snapshot.value->>'nama_anak', '') as nama_anak,
      person.id as penduduk_id,
      snapshot.value as data_pemohon_snapshot
    from snapshot$replacement$;
  v_anchor_output text := $anchor$    'jenis_kelamin', resolved.jenis_kelamin,$anchor$;
  v_replacement_output text := $replacement$    'alamat_sampai_desa',
      private.notification_address_until_village(
        p_desa_id, resolved.penduduk_id, resolved.data_pemohon_snapshot
      ),
    'jenis_kelamin', resolved.jenis_kelamin,$replacement$;
  v_count integer;
begin
  v_definition := pg_catalog.pg_get_functiondef(
    'private.notification_person_metadata(uuid,uuid,uuid)'::pg_catalog.regprocedure
  );

  v_count := (
    pg_catalog.length(v_definition)
    - pg_catalog.length(pg_catalog.replace(v_definition, v_anchor_snapshot, ''))
  ) / pg_catalog.length(v_anchor_snapshot);
  if v_count <> 1 then
    raise exception 'Anchor metadata snapshot tidak ditemukan tepat satu kali (ditemukan %).', v_count;
  end if;

  v_definition := pg_catalog.replace(v_definition, v_anchor_snapshot, v_replacement_snapshot);

  v_count := (
    pg_catalog.length(v_definition)
    - pg_catalog.length(pg_catalog.replace(v_definition, v_anchor_output, ''))
  ) / pg_catalog.length(v_anchor_output);
  if v_count <> 1 then
    raise exception 'Anchor metadata suara tidak ditemukan tepat satu kali (ditemukan %).', v_count;
  end if;

  v_definition := pg_catalog.replace(v_definition, v_anchor_output, v_replacement_output);

  if pg_catalog.strpos(v_definition, 'notification_address_until_village') = 0
     or pg_catalog.strpos(v_definition, 'resolved.penduduk_id') = 0 then
    raise exception 'Validasi metadata nama dan alamat ringkas gagal.';
  end if;

  execute v_definition;
end;
$metadata$;

-- Include resident identity metadata in new automatic draft notifications.
create or replace function private.notify_letter_register_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_permohonan_id uuid;
  v_identity jsonb;
begin
  if new.status = 'konsep' and new.surat_terbit_id is not null then
    select s.permohonan_id
      into v_permohonan_id
    from public.surat_terbit s
    where s.id = new.surat_terbit_id
      and s.desa_id = new.desa_id;

    v_identity := private.notification_person_metadata(
      new.desa_id, null, v_permohonan_id
    );

    perform private.emit_village_notification(
      new.desa_id,
      'draft_surat_baru',
      'surat_keluar',
      new.id,
      pg_catalog.jsonb_build_object(
        'nomor_surat', coalesce(new.nomor_surat, ''),
        'perihal', coalesce(new.perihal, 'Surat'),
        'tujuan', coalesce(new.tujuan, 'Penerima belum tercatat')
      ) || coalesce(v_identity, '{}'::jsonb),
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

-- Only the spoken content changes; written notification details keep their IDs.
update public.konfigurasi_notifikasi
set template_suara = 'Nama lengkap: {{nama_lengkap}}. Alamat: {{alamat_sampai_desa}}.'
where kode_event = any(array[
  'permohonan_baru',
  'permohonan_menunggu_persetujuan',
  'permohonan_prioritas_berubah',
  'permohonan_status_berubah',
  'tindakan_permohonan_disetujui',
  'tindakan_permohonan_dikembalikan',
  'tindakan_permohonan_ditolak',
  'tindakan_permohonan_diteruskan',
  'lampiran_permohonan_baru',
  'lampiran_permohonan_valid',
  'lampiran_permohonan_tidak_valid',
  'tanggapan_revisi_pemohon',
  'pengaitan_akun_baru',
  'pengaitan_akun_status_berubah',
  'peristiwa_kependudukan_baru',
  'peristiwa_kependudukan_status_berubah',
  'pengaduan_baru',
  'pengaduan_ditugaskan',
  'pengaduan_status_berubah',
  'usulan_masyarakat_baru',
  'usulan_masyarakat_ditugaskan',
  'usulan_masyarakat_status_berubah',
  'draft_surat_baru',
  'surat_diajukan_pemeriksaan',
  'surat_siap_ditandatangani',
  'surat_perlu_revisi',
  'surat_selesai_ditandatangani',
  'surat_terbit_tanpa_alur_ttd'
]::text[]);

notify pgrst, 'reload schema';

commit;
