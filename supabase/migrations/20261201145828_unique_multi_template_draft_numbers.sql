begin;

-- Give every template draft a deterministic, distinct provisional number.
do $migration$
declare
  v_definition text;
  v_old_expression text := $old$'DRAFT-' || pg_catalog.substr(v_request.id::text, 1, 8)$old$;
  v_anchor text := $anchor$  if not found then
    raise exception 'Master Template belum memiliki versi terbit yang dapat digunakan.';
  end if;

  select s.id into v_existing_id$anchor$;
  v_replacement text := $replacement$  if not found then
    raise exception 'Master Template belum memiliki versi terbit yang dapat digunakan.';
  end if;

  v_draft_number := 'DRAFT-' ||
    pg_catalog.replace(v_request.id::text, '-', '') || '-' ||
    pg_catalog.replace(v_template.id::text, '-', '');

  select s.id into v_existing_id$replacement$;
  v_count integer;
begin
  select pg_catalog.pg_get_functiondef(
    'private.create_service_letter_draft_for_template(uuid,uuid,uuid,jsonb,jsonb)'::pg_catalog.regprocedure
  )
  into v_definition;

  if v_definition is null then
    raise exception 'Fungsi pembuat draft multi-template tidak ditemukan.';
  end if;

  v_count := (
    pg_catalog.length(v_definition)
    - pg_catalog.length(pg_catalog.replace(v_definition, v_old_expression, ''))
  ) / pg_catalog.length(v_old_expression);

  if v_count <> 3 then
    raise exception 'Pola nomor draft lama tidak ditemukan tepat 3 kali (ditemukan %). Migration dibatalkan.', v_count;
  end if;

  if pg_catalog.strpos(v_definition, '  v_year text;') = 0 then
    raise exception 'Titik penambahan variabel nomor draft tidak ditemukan.';
  end if;

  if pg_catalog.strpos(v_definition, v_anchor) = 0 then
    raise exception 'Titik penetapan nomor draft tidak ditemukan.';
  end if;

  v_definition := pg_catalog.replace(
    v_definition,
    '  v_year text;' || pg_catalog.chr(10),
    '  v_year text;' || pg_catalog.chr(10) || '  v_draft_number text;' || pg_catalog.chr(10)
  );

  v_definition := pg_catalog.replace(v_definition, v_anchor, v_replacement);
  v_definition := pg_catalog.replace(v_definition, v_old_expression, 'v_draft_number');

  if pg_catalog.strpos(v_definition, v_old_expression) > 0
     or pg_catalog.strpos(v_definition, 'v_draft_number text;') = 0
     or pg_catalog.strpos(v_definition, 'v_draft_number :=') = 0 then
    raise exception 'Validasi penggantian nomor draft gagal. Migration dibatalkan.';
  end if;

  execute v_definition;
end;
$migration$;

commit;
