-- Lengkapi lifecycle dua arah Master Layanan <-> Master Template.
-- Field yang berasal dari template dinonaktifkan bila hubungan dihapus,
-- opsi dimatikan, atau template diarsipkan/nonaktif.

create or replace function private.sync_service_template_link()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_template public.templat_surat%rowtype;
  v_old_template_id uuid;
  v_remove_old boolean := false;
begin
  if coalesce(pg_catalog.current_setting('app.template_service_sync', true),'') = 'on' then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    v_old_template_id := old.templat_surat_id;
    v_remove_old := v_old_template_id is not null
      and (
        v_old_template_id is distinct from new.templat_surat_id
        or (old.gunakan_template_surat and not new.gunakan_template_surat)
      );
  end if;

  if v_remove_old then
    update public.kolom_formulir_layanan f
    set aktif = false
    where f.desa_id = old.desa_id
      and f.jenis_layanan_id = old.id
      and f.versi_jenis_layanan_id is null
      and f.sumber_template_surat = true;

    perform pg_catalog.set_config('app.template_service_sync','on',true);
    update public.templat_surat
    set jenis_layanan_id = null,
        diperbarui_pada = pg_catalog.statement_timestamp()
    where id = v_old_template_id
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

    if v_template.jenis_layanan_id is not null
       and v_template.jenis_layanan_id <> new.id then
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
  else
    if new.templat_surat_id is not null then
      perform pg_catalog.set_config('app.template_service_sync','on',true);
      update public.jenis_layanan
      set templat_surat_id = null,
          diperbarui_pada = pg_catalog.statement_timestamp()
      where id = new.id
        and desa_id = new.desa_id
        and templat_surat_id = new.templat_surat_id;
      perform pg_catalog.set_config('app.template_service_sync','off',true);
    end if;

    update public.kolom_formulir_layanan f
    set aktif = false
    where f.desa_id = new.desa_id
      and f.jenis_layanan_id = new.id
      and f.versi_jenis_layanan_id is null
      and f.sumber_template_surat = true;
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
  v_old_service_id uuid;
begin
  if coalesce(pg_catalog.current_setting('app.template_service_sync', true),'') = 'on' then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    v_old_service_id := old.jenis_layanan_id;

    if v_old_service_id is not null
       and (
         v_old_service_id is distinct from new.jenis_layanan_id
         or not new.aktif
         or new.diarsipkan_pada is not null
       ) then
      update public.kolom_formulir_layanan f
      set aktif = false
      where f.desa_id = old.desa_id
        and f.jenis_layanan_id = v_old_service_id
        and f.versi_jenis_layanan_id is null
        and f.sumber_template_surat = true;

      perform pg_catalog.set_config('app.template_service_sync','on',true);
      update public.jenis_layanan
      set templat_surat_id = null,
          gunakan_template_surat = false,
          diperbarui_pada = pg_catalog.statement_timestamp()
      where id = v_old_service_id
        and desa_id = old.desa_id
        and templat_surat_id = old.id;
      perform pg_catalog.set_config('app.template_service_sync','off',true);
    end if;
  end if;

  if new.jenis_layanan_id is not null and new.aktif and new.diarsipkan_pada is null then
    select s.templat_surat_id into v_current_template_id
    from public.jenis_layanan s
    where s.id = new.jenis_layanan_id
      and s.desa_id = new.desa_id;

    if v_current_template_id is not null and v_current_template_id <> new.id then
      raise exception 'Jenis layanan sudah terhubung dengan Master Template lain.';
    end if;

    perform pg_catalog.set_config('app.template_service_sync','on',true);
    update public.jenis_layanan
    set templat_surat_id = new.id,
        gunakan_template_surat = true,
        diperbarui_pada = pg_catalog.statement_timestamp()
    where id = new.jenis_layanan_id
      and desa_id = new.desa_id
      and (
        templat_surat_id is distinct from new.id
        or gunakan_template_surat = false
      );
    perform pg_catalog.set_config('app.template_service_sync','off',true);

    perform private.refresh_layanan_formulir_templat(new.id);
  elsif new.jenis_layanan_id is not null then
    -- Template nonaktif/diarsipkan tidak boleh terus muncul di katalog warga.
    perform pg_catalog.set_config('app.template_service_sync','on',true);
    update public.templat_surat
    set jenis_layanan_id = null,
        diperbarui_pada = pg_catalog.statement_timestamp()
    where id = new.id
      and desa_id = new.desa_id
      and jenis_layanan_id = new.jenis_layanan_id;
    perform pg_catalog.set_config('app.template_service_sync','off',true);
  end if;

  return new;
end;
$function$;

revoke all on function private.sync_template_service_link()
  from public, anon, authenticated;

drop trigger if exists trg_sync_template_service_link on public.templat_surat;
drop trigger if exists trg_sync_template_service_link_insert on public.templat_surat;
drop trigger if exists trg_sync_template_service_link_update on public.templat_surat;

create trigger trg_sync_template_service_link_insert
after insert on public.templat_surat
for each row execute function private.sync_template_service_link();

create trigger trg_sync_template_service_link_update
after update of jenis_layanan_id, aktif, diarsipkan_pada
on public.templat_surat
for each row execute function private.sync_template_service_link();
