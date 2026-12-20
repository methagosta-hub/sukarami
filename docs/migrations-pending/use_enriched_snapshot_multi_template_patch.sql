begin;

-- Draft otomatis memakai snapshot pemohon yang telah diperkaya dan divalidasi
-- oleh trigger. Pertahankan generator multi-template jika migrasi multi-template
-- sudah dijalankan lebih dahulu; tetap dukung fungsi tunggal untuk kompatibilitas.
do $migration$
declare
  v_definition text;
  v_before text;
  v_multi_anchor text;
  v_multi_replacement text;
  v_single_anchor text;
  v_single_replacement text;
begin
  v_definition := pg_catalog.pg_get_functiondef(
    'public.portal_kirim_permohonan(uuid,text,jsonb,jsonb,text)'::regprocedure
  );
  v_before := v_definition;

  v_multi_anchor := E'  if exists (\n    select 1 from public.layanan_template_surat lts\n    where lts.desa_id = v_desa_id\n      and lts.jenis_layanan_id = v_service.id\n      and lts.aktif = true\n  ) or (v_service.gunakan_template_surat and v_service.templat_surat_id is not null) then\n    v_draft_id := private.create_service_letter_drafts(\n      v_request_id, v_snapshot, coalesce(p_jawaban,''{}''::jsonb)\n    );\n  end if;';
  v_multi_replacement := E'  select j.nilai_jawaban\n  into v_snapshot\n  from public.jawaban_formulir_permohonan j\n  where j.desa_id = v_desa_id\n    and j.permohonan_id = v_request_id\n    and j.nama_kolom = ''data_pemohon_portal''\n  order by j.dibuat_pada\n  limit 1;\n\n  if not found then\n    raise exception ''Snapshot data pemohon tidak ditemukan setelah validasi.'';\n  end if;\n\n  if exists (\n    select 1 from public.layanan_template_surat lts\n    where lts.desa_id = v_desa_id\n      and lts.jenis_layanan_id = v_service.id\n      and lts.aktif = true\n  ) or (v_service.gunakan_template_surat and v_service.templat_surat_id is not null) then\n    v_draft_id := private.create_service_letter_drafts(\n      v_request_id, v_snapshot, coalesce(p_jawaban,''{}''::jsonb)\n    );\n  end if;';

  v_single_anchor := E'  if v_service.gunakan_template_surat then\n    v_draft_id := private.create_service_letter_draft(\n      v_request_id, v_snapshot, coalesce(p_jawaban,''{}''::jsonb)\n    );\n  end if;';
  v_single_replacement := E'  select j.nilai_jawaban\n  into v_snapshot\n  from public.jawaban_formulir_permohonan j\n  where j.desa_id = v_desa_id\n    and j.permohonan_id = v_request_id\n    and j.nama_kolom = ''data_pemohon_portal''\n  order by j.dibuat_pada\n  limit 1;\n\n  if not found then\n    raise exception ''Snapshot data pemohon tidak ditemukan setelah validasi.'';\n  end if;\n\n  if v_service.gunakan_template_surat then\n    v_draft_id := private.create_service_letter_draft(\n      v_request_id, v_snapshot, coalesce(p_jawaban,''{}''::jsonb)\n    );\n  end if;';

  v_definition := replace(v_definition, v_multi_anchor, v_multi_replacement);
  if v_definition = v_before then
    v_definition := replace(v_definition, v_single_anchor, v_single_replacement);
  end if;

  if v_definition = v_before
     or position('Snapshot data pemohon tidak ditemukan setelah validasi.' in v_definition) = 0 then
    raise exception 'Pemakaian snapshot hasil validasi pada generator surat tidak dapat diperbarui.';
  end if;

  execute v_definition;
end;
$migration$;

commit;