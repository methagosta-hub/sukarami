begin;

create or replace function public.portal_katalog_layanan()
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  v_result jsonb;
begin
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', jl.id,
        'kode_layanan', jl.kode_layanan,
        'nama_layanan', jl.nama_layanan,
        'kelompok_layanan', jl.kelompok_layanan,
        'deskripsi', jl.deskripsi,
        'estimasi_hari_kerja', jl.estimasi_hari_kerja,
        'perlu_verifikasi_rt_rw', jl.perlu_verifikasi_rt_rw,
        'gunakan_template_surat', (
          jl.gunakan_template_surat
          or exists (
            select 1
            from public.layanan_template_surat lts
            where lts.desa_id = jl.desa_id
              and lts.jenis_layanan_id = jl.id
              and lts.aktif = true
          )
        ),
        'nama_templat_surat', coalesce((
          select pg_catalog.string_agg(t2.nama_templat, ', ' order by lts.urutan, t2.nama_templat)
          from public.layanan_template_surat lts
          join public.templat_surat t2
            on t2.id = lts.templat_surat_id
           and t2.desa_id = lts.desa_id
          where lts.desa_id = jl.desa_id
            and lts.jenis_layanan_id = jl.id
            and lts.aktif = true
            and t2.aktif = true
            and t2.diarsipkan_pada is null
        ), t.nama_templat),
        'dokumen_akan_diterbitkan', coalesce((
          select pg_catalog.jsonb_agg(
            pg_catalog.jsonb_build_object(
              'id', t2.id,
              'kode_templat', t2.kode_templat,
              'nama_templat', t2.nama_templat,
              'urutan', lts.urutan,
              'wajib', lts.wajib,
              'nomor_versi', tv.nomor_versi
            )
            order by lts.urutan, t2.nama_templat
          )
          from public.layanan_template_surat lts
          join public.templat_surat t2
            on t2.id = lts.templat_surat_id
           and t2.desa_id = lts.desa_id
           and t2.aktif = true
           and t2.diarsipkan_pada is null
          join lateral (
            select v2.nomor_versi
            from public.versi_templat_surat v2
            where v2.templat_surat_id = t2.id
              and v2.desa_id = t2.desa_id
              and v2.diterbitkan = true
              and v2.berlaku_mulai <= current_date
            order by v2.nomor_versi desc, v2.dibuat_pada desc
            limit 1
          ) tv on true
          where lts.desa_id = jl.desa_id
            and lts.jenis_layanan_id = jl.id
            and lts.aktif = true
        ), case
          when jl.gunakan_template_surat
            and jl.templat_surat_id is not null
            and t.aktif = true
            and t.diarsipkan_pada is null
            and not exists (
              select 1
              from public.layanan_template_surat lts
              where lts.desa_id = jl.desa_id
                and lts.jenis_layanan_id = jl.id
                and lts.aktif = true
            )
          then pg_catalog.jsonb_build_array(
            pg_catalog.jsonb_build_object(
              'id', t.id,
              'kode_templat', t.kode_templat,
              'nama_templat', t.nama_templat,
              'urutan', 10,
              'wajib', true,
              'nomor_versi', (
                select v2.nomor_versi
                from public.versi_templat_surat v2
                where v2.templat_surat_id = t.id
                  and v2.desa_id = t.desa_id
                  and v2.diterbitkan = true
                  and v2.berlaku_mulai <= current_date
                order by v2.nomor_versi desc, v2.dibuat_pada desc
                limit 1
              )
            )
          )
          else '[]'::jsonb
        end),
        'field_kependudukan', private.layanan_field_kependudukan(jl.id),
        'persyaratan', coalesce((
          select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
            'id', r.id,
            'nama_persyaratan', r.nama_persyaratan,
            'uraian', r.uraian,
            'wajib', r.wajib,
            'format_diizinkan', r.format_diizinkan,
            'ukuran_maksimum_mb', r.ukuran_maksimum_mb
          ) order by r.urutan, r.nama_persyaratan)
          from public.persyaratan_layanan r
          where r.desa_id = jl.desa_id
            and r.jenis_layanan_id = jl.id
            and r.aktif = true
            and (r.versi_jenis_layanan_id is null or r.versi_jenis_layanan_id = v.id)
        ), '[]'::jsonb),
        'kolom_formulir', coalesce((
          select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
            'id', f.id,
            'nama_kolom', f.nama_kolom,
            'label_kolom', f.label_kolom,
            'tipe_input', f.tipe_input,
            'pilihan', f.pilihan,
            'nilai_bawaan', f.nilai_bawaan,
            'wajib_diisi', f.wajib_diisi,
            'petunjuk', f.petunjuk,
            'aturan_validasi', f.aturan_validasi,
            'sumber_template_surat', f.sumber_template_surat,
            'template_token', f.template_token
          ) order by f.urutan, f.label_kolom)
          from public.kolom_formulir_layanan f
          where f.desa_id = jl.desa_id
            and f.jenis_layanan_id = jl.id
            and f.aktif = true
            and (f.versi_jenis_layanan_id is null or f.versi_jenis_layanan_id = v.id)
        ), '[]'::jsonb)
      )
      order by jl.urutan, jl.nama_layanan
    ), '[]'::jsonb
  )
  into v_result
  from public.jenis_layanan jl
  left join lateral (
    select vjl.id
    from public.versi_jenis_layanan vjl
    where vjl.desa_id = jl.desa_id
      and vjl.jenis_layanan_id = jl.id
      and vjl.diterbitkan = true
      and vjl.berlaku_mulai <= current_date
      and (vjl.berlaku_sampai is null or vjl.berlaku_sampai >= current_date)
    order by vjl.nomor_versi desc
    limit 1
  ) v on true
  left join public.templat_surat t
    on t.id = jl.templat_surat_id
   and t.desa_id = jl.desa_id
  where jl.desa_id = (
      select d.id from public.desa d
      where d.slug = 'bandar-jaya' and d.aktif = true
      limit 1
    )
    and jl.aktif = true
    and jl.tampil_di_masyarakat = true
    and jl.dapat_diajukan_daring = true
    and (
      not (
        jl.gunakan_template_surat
        or exists (
          select 1 from public.layanan_template_surat lts
          where lts.desa_id = jl.desa_id
            and lts.jenis_layanan_id = jl.id
            and lts.aktif = true
        )
      )
      or exists (
        select 1
        from public.layanan_template_surat lts
        join public.templat_surat t2
          on t2.id = lts.templat_surat_id
         and t2.desa_id = lts.desa_id
         and t2.aktif = true
         and t2.diarsipkan_pada is null
        join public.versi_templat_surat tv
          on tv.templat_surat_id = t2.id
         and tv.desa_id = t2.desa_id
         and tv.diterbitkan = true
         and tv.berlaku_mulai <= current_date
        where lts.desa_id = jl.desa_id
          and lts.jenis_layanan_id = jl.id
          and lts.aktif = true
      )
      or (
        jl.gunakan_template_surat
        and jl.templat_surat_id is not null
        and exists (
          select 1 from public.versi_templat_surat tv
          where tv.desa_id = jl.desa_id
            and tv.templat_surat_id = jl.templat_surat_id
            and tv.diterbitkan = true
            and tv.berlaku_mulai <= current_date
        )
      )
    );

  return v_result;
end;
$function$;

commit;
