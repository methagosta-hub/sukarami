CREATE OR REPLACE FUNCTION private.validate_portal_value(f kolom_formulir_layanan, val jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  rules jsonb:=f.aturan_validasi;
  k text:=case when f.tipe_input in ('teks','pilihan') then coalesce(nullif(rules->>'template_type','text'),f.tipe_input) else f.tipe_input end;
  s text:=val#>>'{}';
  bad boolean:=false;
begin
  if k='unggah' then return; end if;
  if s is null or btrim(s)='' or val='[]'::jsonb then
    if f.wajib_diisi then raise exception 'Wajib diisi: %',f.label_kolom; end if;
    return;
  end if;
  if k in ('tanggal','date') then
    bad:=s!~'^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$' or not pg_input_is_valid(s,'date');
  elsif k='time' then bad:=s!~'^([01][0-9]|2[0-3]):[0-5][0-9]$';
  elsif k in ('angka','number') then
    if s!~'^-?[0-9]+([.][0-9]+)?$' then bad:=true;
    else bad:=s::numeric<coalesce(rules->>'min',rules->>'minimum','-Infinity')::numeric or s::numeric>coalesce(rules->>'max',rules->>'maximum','Infinity')::numeric;

      IF NOT bad AND rules ? 'step' THEN
        IF pg_input_is_valid(rules->>'step', 'numeric') THEN
          IF (rules->>'step')::numeric > 0
             AND (rules->>'step')::numeric < 'Infinity'::numeric THEN
            bad := abs(
              (
                s::numeric -
                coalesce(
                  rules->>'min',
                  rules->>'minimum',
                  '0'
                )::numeric
              ) / (rules->>'step')::numeric
              -
              round(
                (
                  s::numeric -
                  coalesce(
                    rules->>'min',
                    rules->>'minimum',
                    '0'
                  )::numeric
                ) / (rules->>'step')::numeric
              )
            ) > 0.00000001;
          END IF;
        END IF;
      END IF;

    end if;
  elsif k in ('pilihan','select','scroll_select','checkbox_group','radio_check') then
    bad:=case when k='checkbox_group' then jsonb_typeof(val)<>'array' else jsonb_typeof(val)<>'string' end
      or exists(select 1 from jsonb_array_elements(case when jsonb_typeof(val)='array' then val else jsonb_build_array(val) end) a
        where jsonb_typeof(a)<>'string' or not exists(select 1 from jsonb_array_elements(f.pilihan) o
          where coalesce(o->>'label',o->>'nama',o->>'value',o->>'id',o#>>'{}')=a#>>'{}'));
  elsif k='centang' then bad:=jsonb_typeof(val)<>'boolean' or (f.wajib_diisi and val<>'true'::jsonb);
  elsif k in ('alamat','address') then bad:=jsonb_typeof(val)<>'object' or nullif(val#>>'{alamat_wilayah,village_code}','') is null;
  else bad:=jsonb_typeof(val)<>'string'; end if;
  if bad or length(s)<coalesce(rules->>'min_length',rules->>'minLength','0')::int
    or length(s)>coalesce(rules->>'max_length',rules->>'maxLength','2147483647')::int
    or (rules?'pattern' and s!~(rules->>'pattern')) then raise exception 'Nilai tidak valid: %',f.label_kolom; end if;
end $function$;
