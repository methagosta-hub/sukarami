begin;

-- Draft otomatis harus menerima snapshot pemohon yang sudah melalui trigger
-- pengayaan dan validasi, bukan salinan variabel sebelum trigger berjalan.
do $migration$
declare
  v_definition text;
  v_before text;
  v_anchor text;
  v_replacement text;
begin
  v_definition := pg_catalog.pg_get_functiondef(
    'public.portal_kirim_permohonan(uuid,text,jsonb,jsonb,text)'::regprocedure
  );
  v_before := v_definition;

  v_anchor := E'  if v_service.gunakan_template_surat then\n    v_draft_id := private.create_service_letter_draft(\n      v_request_id, v_snapshot, coalesce(p_jawaban,''{}''::jsonb)\n    );\n  end if;';
  v_replacement := E'  select j.nilai_jawaban\n  into v_snapshot\n  from public.jawaban_formulir_permohonan j\n  where j.desa_id = v_desa_id\n    and j.permohonan_id = v_request_id\n    and j.nama_kolom = ''data_pemohon_portal''\n  limit 1;\n\n  if not found then\n    raise exception ''Snapshot data pemohon tidak ditemukan setelah validasi.'';\n  end if;\n\n  if v_service.gunakan_template_surat then\n    v_draft_id := private.create_service_letter_draft(\n      v_request_id, v_snapshot, coalesce(p_jawaban,''{}''::jsonb)\n    );\n  end if;';

  v_definition := replace(v_definition, v_anchor, v_replacement);

  if v_definition = v_before
     or position('Snapshot data pemohon tidak ditemukan setelah validasi.' in v_definition) = 0 then
    raise exception 'Pemakaian snapshot hasil validasi pada portal tidak dapat diperbarui.';
  end if;

  execute v_definition;
end;
$migration$;

commit;