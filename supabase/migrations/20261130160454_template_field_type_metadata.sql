-- Pertahankan tipe field asli Master Template di aturan_validasi.
-- Tipe dasar tetap mengikuti enum legacy kolom_formulir_layanan,
-- sedangkan portal membaca template_type untuk kontrol dropdown/radio/checkbox-group.

create or replace function private.sync_template_field_render_metadata()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_template_id uuid;
  v_config jsonb;
  v_render_type text;
  v_rules jsonb;
begin
  if coalesce(pg_catalog.current_setting('app.template_field_metadata_sync', true),'') = 'on' then
    return new;
  end if;

  if not new.sumber_template_surat or new.template_token is null then
    return new;
  end if;

  select s.templat_surat_id into v_template_id
  from public.jenis_layanan s
  where s.id = new.jenis_layanan_id
    and s.desa_id = new.desa_id
    and s.gunakan_template_surat = true;

  if v_template_id is null then
    return new;
  end if;

  select item.field into v_config
  from public.versi_templat_surat v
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
  where v.desa_id = new.desa_id
    and v.templat_surat_id = v_template_id
    and v.diterbitkan = true
    and v.berlaku_mulai <= current_date
    and item.field ->> 'key' = new.template_token
  order by v.nomor_versi desc, v.dibuat_pada desc
  limit 1;

  v_render_type := lower(coalesce(v_config ->> 'type','text'));
  v_rules := coalesce(new.aturan_validasi,'{}'::jsonb) - 'template_type';

  if v_config is not null then
    v_rules := v_rules || pg_catalog.jsonb_build_object('template_type',v_render_type);
  end if;

  if v_rules is distinct from coalesce(new.aturan_validasi,'{}'::jsonb) then
    perform pg_catalog.set_config('app.template_field_metadata_sync','on',true);
    update public.kolom_formulir_layanan
    set aturan_validasi = v_rules
    where id = new.id and desa_id = new.desa_id;
    perform pg_catalog.set_config('app.template_field_metadata_sync','off',true);
  end if;

  return new;
end;
$function$;

revoke all on function private.sync_template_field_render_metadata()
  from public, anon, authenticated;

drop trigger if exists trg_sync_template_field_render_metadata on public.kolom_formulir_layanan;
create trigger trg_sync_template_field_render_metadata
after insert or update of sumber_template_surat, template_token, tipe_input
on public.kolom_formulir_layanan
for each row execute function private.sync_template_field_render_metadata();
