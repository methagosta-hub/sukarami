update public.konfigurasi_notifikasi
set template_suara = 'Surat {{perihal}} dari {{nama_lengkap}}, alamat {{alamat_sampai_desa}}, telah selesai diperiksa dan siap ditandatangani oleh pejabat terkait.'
where kode_event = 'surat_siap_ditandatangani'
  and aktif = true;

notify pgrst, 'reload schema';
