-- Candidate only. Test on isolated database before applying to production.
-- Preserve existing service refresh implementation; select latest effective published version only.
CREATE OR REPLACE FUNCTION private.refresh_layanan_formulir_multi_template(p_service_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET "TimeZone" TO 'Asia/Jakarta'
AS $function$
declare
  v_service public.jenis_layanan%rowtype;
  v_token text;
  v_field_config jsonb;
  v_field_id uuid;
  v_label text;
  v_type text;
  v_required boolean;
  v_enabled boolean;
  v_options jsonb;
  v_help text;
  v_default jsonb;
  v_validation jsonb;
  v_order integer;
begin
  select * into v_service
  from public.jenis_layanan s
  where s.id = p_service_id;

  if not found then
    return;
  end if;

  update public.kolom_formulir_layanan f
  set aktif = false
  where f.desa_id = v_service.desa_id
    and f.jenis_layanan_id = v_service.id
    and f.versi_jenis_layanan_id is null
    and f.sumber_template_surat = true
    and f.template_token not in (
      select distinct lower((m.matches)[1])
      from public.layanan_template_surat lts
      join public.templat_surat t
        on t.id = lts.templat_surat_id
       and t.desa_id = lts.desa_id
       and t.aktif = true
       and t.diarsipkan_pada is null
      join lateral (
        select vv.* from public.versi_templat_surat vv
        where vv.templat_surat_id=t.id and vv.desa_id=t.desa_id
          and vv.diterbitkan=true and vv.berlaku_mulai<=current_date
        order by vv.nomor_versi desc, vv.id
        limit 1
      ) v on true
      cross join lateral pg_catalog.regexp_matches(
        private.template_content_with_custom_questions(v.id),
        '[{][{]([a-z][a-z0-9_]*)[}][}]',
        'gi'
      ) as m(matches)
      where lts.desa_id = v_service.desa_id
        and lts.jenis_layanan_id = v_service.id
        and lts.aktif = true
        and lower((m.matches)[1]) not in (
          'nomor_surat','tanggal_surat','tahun_peraturan','qr_verifikasi','nama_kepala_desa',
          'nama_penduduk','nama_lengkap','nik','nomor_kk','nomor_kartu_keluarga',
          'tempat_lahir','tanggal_lahir','jenis_kelamin','agama','status_perkawinan',
          'pekerjaan','pendidikan_terakhir','kewarganegaraan','alamat','alamat_lengkap','alamat_wilayah',
          'rt_rw','rt','rw','dusun','nomor_telepon','email','tanggal_pindah','tanggal_meninggal'
        )
    );

  for v_token in
    select distinct lower((m.matches)[1]) as token
    from public.layanan_template_surat lts
    join public.templat_surat t
      on t.id = lts.templat_surat_id
     and t.desa_id = lts.desa_id
     and t.aktif = true
     and t.diarsipkan_pada is null
    join lateral (
        select vv.* from public.versi_templat_surat vv
        where vv.templat_surat_id=t.id and vv.desa_id=t.desa_id
          and vv.diterbitkan=true and vv.berlaku_mulai<=current_date
        order by vv.nomor_versi desc, vv.id
        limit 1
      ) v on true
    cross join lateral pg_catalog.regexp_matches(
      private.template_content_with_custom_questions(v.id),
      '[{][{]([a-z][a-z0-9_]*)[}][}]',
      'gi'
    ) as m(matches)
    where lts.desa_id = v_service.desa_id
      and lts.jenis_layanan_id = v_service.id
      and lts.aktif = true
      and lower((m.matches)[1]) not in (
        'nomor_surat','tanggal_surat','tahun_peraturan','qr_verifikasi','nama_kepala_desa',
        'nama_penduduk','nama_lengkap','nik','nomor_kk','nomor_kartu_keluarga',
        'tempat_lahir','tanggal_lahir','jenis_kelamin','agama','status_perkawinan',
        'pekerjaan','pendidikan_terakhir','kewarganegaraan','alamat','alamat_lengkap','alamat_wilayah',
        'rt_rw','rt','rw','dusun','nomor_telepon','email','tanggal_pindah','tanggal_meninggal'
      )
    order by 1
  loop
    v_field_config := null;
    select item.field into v_field_config
    from public.layanan_template_surat lts
    join public.templat_surat t
      on t.id = lts.templat_surat_id and t.desa_id = lts.desa_id
    join lateral (
        select vv.* from public.versi_templat_surat vv
        where vv.templat_surat_id=t.id and vv.desa_id=t.desa_id
          and vv.diterbitkan=true and vv.berlaku_mulai<=current_date
        order by vv.nomor_versi desc, vv.id
        limit 1
      ) v on true
    cross join lateral pg_catalog.jsonb_array_elements(private.template_recipient_fields_for_version(v.id)  ) as item(field)
    where lts.desa_id = v_service.desa_id
      and lts.jenis_layanan_id = v_service.id
      and lts.aktif = true
      and t.aktif = true
      and t.diarsipkan_pada is null
      and lower(item.field ->> 'key') = v_token
    order by lts.urutan, lts.dibuat_pada, v.nomor_versi desc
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
      else pg_catalog.initcap(pg_catalog.replace(v_token, '_', ' '))
    end;
    v_type := 'teks';
    v_required := true;
    v_enabled := true;
    v_options := '[]'::jsonb;
    v_help := null;
    v_default := null;
    v_validation := '{}'::jsonb;
    v_order := null;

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
      v_enabled := coalesce((v_field_config ->> 'enabled')::boolean, true);
      v_options := coalesce(v_field_config -> 'options', '[]'::jsonb);
      v_help := nullif(v_field_config ->> 'help','');
      v_order := nullif(v_field_config ->> 'order','')::integer;
    elsif v_token = 'keperluan' then
      v_type := 'area_teks';
      v_help := 'Jelaskan keperluan penggunaan surat secara ringkas dan benar.';
    elsif v_token in ('alamat_tujuan','alamat_usaha') then
      v_type := 'area_teks';
    elsif v_token in ('tanggal_kegiatan','tanggal_peristiwa','tanggal_lahir_anak') then
      v_type := 'tanggal';
    elsif v_token in ('jumlah_tanggungan','jumlah_peserta','jumlah_rangkap') then
      v_type := 'angka';
    end if;

    select f.id into v_field_id
    from public.kolom_formulir_layanan f
    where f.desa_id = v_service.desa_id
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
        v_service.desa_id, v_service.id, null,
        v_token, v_label, v_type, v_options, v_default,
        v_required, v_help, v_validation,
        coalesce(v_order, (
          select coalesce(max(f.urutan),0) + 10
          from public.kolom_formulir_layanan f
          where f.desa_id = v_service.desa_id
            and f.jenis_layanan_id = v_service.id
        )),
        v_enabled, true, v_token
      );
    else
      update public.kolom_formulir_layanan
      set label_kolom = v_label,
          tipe_input = v_type,
          pilihan = v_options,
          wajib_diisi = v_required,
          petunjuk = v_help,
          urutan = coalesce(v_order, urutan),
          aktif = v_enabled
      where id = v_field_id;
    end if;
    v_field_id := null;
  end loop;
end;
$function$
;
create or replace function private.on_multi_template_version_changed()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_service_id uuid;
begin
 if not new.diterbitkan then return new; end if;
 for v_service_id in select distinct lts.jenis_layanan_id from public.layanan_template_surat lts
 where lts.templat_surat_id=new.templat_surat_id and lts.desa_id=new.desa_id and lts.aktif
 loop perform private.refresh_layanan_formulir_multi_template(v_service_id); end loop;
 return new;
end; $$;
create or replace function private.protect_published_template_version()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if old.diterbitkan then
   if tg_op='DELETE' then raise exception 'Versi terbit tidak dapat dihapus'; end if;
   if new is distinct from old then raise exception 'Versi terbit tidak dapat diubah; buat versi baru'; end if;
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end; $$;
revoke all on function private.protect_published_template_version() from public,anon,authenticated,service_role;
drop trigger if exists trg_protect_published_template_version on public.versi_templat_surat;
create trigger trg_protect_published_template_version before update or delete on public.versi_templat_surat for each row execute function private.protect_published_template_version();
