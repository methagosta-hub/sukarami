begin;

-- Pertanyaan tambahan harus muncul di formulir pemohon meskipun placeholder
-- belum disisipkan ke paragraf. Penyisipan ke naskah adalah pengaturan terpisah.
do $migration$
declare
  v_definition text;
  v_before text;
  v_anchor text;
  v_insert text;
begin
  v_definition := pg_catalog.pg_get_functiondef(
    'private.refresh_layanan_formulir_templat(uuid)'::regprocedure
  );
  v_before := v_definition;

  v_anchor := E'  if not found then\n    -- Master boleh dihubungkan ketika masih draft; kolom portal muncul saat versi diterbitkan.\n    return;\n  end if;\n\n  -- Token sistem dan identitas yang sudah tersedia dari profil/snapshot pemohon';
  v_insert := E'  if not found then\n    -- Master boleh dihubungkan ketika masih draft; kolom portal muncul saat versi diterbitkan.\n    return;\n  end if;\n\n  -- Tambahkan token custom aktif ke sumber pemindaian, tanpa mengubah isi surat.\n  -- Dengan demikian pertanyaan tersedia di Portal Pelayanan sebelum token dipasang.\n  v_version.isi_templat := coalesce(v_version.isi_templat, '''') || E''\\n'' || coalesce((\n    select pg_catalog.string_agg(''{{'' || (item.field ->> ''key'') || ''}}'', E''\\n'')\n    from pg_catalog.jsonb_array_elements(\n      case\n        when pg_catalog.jsonb_typeof(coalesce(\n          v_version.konfigurasi_tampilan #> ''{editor,layout,recipientFields}'',\n          v_version.konfigurasi_tampilan -> ''recipientFields''\n        )) = ''array''\n        then coalesce(\n          v_version.konfigurasi_tampilan #> ''{editor,layout,recipientFields}'',\n          v_version.konfigurasi_tampilan -> ''recipientFields''\n        )\n        else ''[]''::jsonb\n      end\n    ) as item(field)\n    where item.field ->> ''id'' like ''custom-%''\n      and coalesce((item.field ->> ''enabled'')::boolean, false)\n      and coalesce(item.field ->> ''key'', '''') ~ ''^[a-z][a-z0-9_]{0,63}$''\n  ), '''');\n\n  -- Token sistem dan identitas yang sudah tersedia dari profil/snapshot pemohon';

  v_definition := replace(v_definition, v_anchor, v_insert);

  if v_definition = v_before
     or position('Tambahkan token custom aktif ke sumber pemindaian' in v_definition) = 0 then
    raise exception 'Sinkronisasi field custom tidak dapat diperbarui; titik penyisipan fungsi tidak ditemukan.';
  end if;

  execute v_definition;
end;
$migration$;

commit;
