-- Fix portal request code generator when the extension schema is not on search_path.
-- Preserve the existing RPC body, security settings, checks and grants; qualify only pgcrypto.
do $migration$
declare
  v_definition text;
  v_old text := 'encode(gen_random_bytes(5)';
  v_new text := 'encode(extensions.gen_random_bytes(5)';
begin
  select pg_get_functiondef(
    'public.portal_kirim_permohonan(uuid,text,jsonb,jsonb,text)'::regprocedure
  )
  into v_definition;

  if position(v_old in v_definition) = 0 then
    raise exception 'Expected random byte generator call was not found; migration stopped without changing the function.';
  end if;

  v_definition := replace(v_definition, v_old, v_new);
  execute v_definition;
end
$migration$;
