do $migration$
declare
  v_signature regprocedure;
  v_definition text;
  v_fixed_definition text;
  v_target text;
begin
  foreach v_target in array array[
    'public.simpan_draft_otomatis_surat(uuid,text,text,text,text,text,text,date,text,text)',
    'public.simpan_revisi_draft_surat(uuid,text,text,text,text,text,text)'
  ]
  loop
    v_signature := v_target::regprocedure;
    v_definition := pg_catalog.pg_get_functiondef(v_signature);

    if position('pg_catalog.trim(' in v_definition) = 0 then
      raise exception 'Pemanggilan pg_catalog.trim tidak ditemukan pada %; migration dihentikan untuk mencegah perubahan yang tidak sesuai.', v_target;
    end if;

    v_fixed_definition := replace(
      v_definition,
      'pg_catalog.trim(',
      'pg_catalog.btrim('
    );

    execute v_fixed_definition;
  end loop;
end;
$migration$;