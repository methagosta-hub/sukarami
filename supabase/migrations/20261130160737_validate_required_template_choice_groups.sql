create or replace function private.validate_required_template_choice_answer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_required boolean;
  v_label text;
  v_template_type text;
  v_options jsonb;
  v_value jsonb;
begin
  if new.kolom_formulir_id is null then
    return new;
  end if;

  select f.wajib_diisi, f.label_kolom,
         f.aturan_validasi ->> 'template_type',
         coalesce(f.pilihan,'[]'::jsonb)
  into v_required, v_label, v_template_type, v_options
  from public.kolom_formulir_layanan f
  where f.id = new.kolom_formulir_id
    and f.desa_id = new.desa_id
    and f.nama_kolom = new.nama_kolom;

  if not found or v_template_type is null then
    return new;
  end if;

  v_value := new.nilai_jawaban;

  if v_template_type = 'checkbox_group' then
    if v_required and (
      v_value is null
      or pg_catalog.jsonb_typeof(v_value) is distinct from 'array'
      or pg_catalog.jsonb_array_length(v_value) = 0
    ) then
      raise exception 'Pilih minimal satu opsi untuk kolom wajib: %.', v_label;
    end if;

    if pg_catalog.jsonb_typeof(v_value) = 'array'
       and exists (
         select 1
         from pg_catalog.jsonb_array_elements_text(v_value) as selected(value)
         where not exists (
           select 1
           from pg_catalog.jsonb_array_elements_text(v_options) as allowed(value)
           where allowed.value = selected.value
         )
       ) then
      raise exception 'Pilihan pada kolom % tidak sesuai Master Template.', v_label;
    end if;
  elsif v_template_type in ('scroll_select','radio_check') then
    if v_required and (
      v_value is null
      or pg_catalog.jsonb_typeof(v_value) is distinct from 'string'
      or pg_catalog.length(pg_catalog.btrim(coalesce(v_value #>> '{}',''))) = 0
    ) then
      raise exception 'Pilih satu opsi untuk kolom wajib: %.', v_label;
    end if;

    if v_value is not null
       and v_value <> 'null'::jsonb
       and v_value <> '""'::jsonb
       and (
         pg_catalog.jsonb_typeof(v_value) is distinct from 'string'
         or not exists (
           select 1
           from pg_catalog.jsonb_array_elements_text(v_options) as allowed(value)
           where allowed.value = v_value #>> '{}'
         )
       ) then
      raise exception 'Pilihan pada kolom % tidak sesuai Master Template.', v_label;
    end if;
  end if;

  return new;
end;
$function$;

revoke all on function private.validate_required_template_choice_answer()
  from public, anon, authenticated;

drop trigger if exists trg_validate_required_template_choice_answer
  on public.jawaban_formulir_permohonan;
create trigger trg_validate_required_template_choice_answer
before insert or update of nilai_jawaban, kolom_formulir_id
on public.jawaban_formulir_permohonan
for each row execute function private.validate_required_template_choice_answer();