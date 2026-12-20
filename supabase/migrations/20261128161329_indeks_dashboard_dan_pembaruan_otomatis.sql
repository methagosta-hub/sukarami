
create or replace function public.perbarui_waktu_perubahan()
returns trigger
language plpgsql
set search_path = 'pg_catalog'
as $fungsi$
begin
  new.diperbarui_pada := pg_catalog.now();
  return new;
end;
$fungsi$;

do $blok$
declare
  rec record;
begin
  for rec in
    select table_name
    from information_schema.columns
    where table_schema = 'public'
      and column_name = 'diperbarui_pada'
  loop
    execute format('drop trigger if exists trg_%I_perbarui_waktu on public.%I', rec.table_name, rec.table_name);
    execute format(
      'create trigger trg_%I_perbarui_waktu before update on public.%I for each row execute function public.perbarui_waktu_perubahan()',
      rec.table_name, rec.table_name
    );
  end loop;
end;
$blok$;

create index if not exists idx_penduduk_desa_nama
  on public.penduduk (desa_id, nama_lengkap);
create index if not exists idx_penduduk_wilayah
  on public.penduduk (wilayah_id);
create index if not exists idx_kartu_keluarga_desa
  on public.kartu_keluarga (desa_id);
create index if not exists idx_permohonan_desa_status_tanggal
  on public.permohonan_layanan (desa_id, status_permohonan, tanggal_pengajuan desc);
create index if not exists idx_permohonan_pemohon
  on public.permohonan_layanan (pemohon_pengguna_id, tanggal_pengajuan desc);
create index if not exists idx_riwayat_permohonan
  on public.riwayat_status_permohonan (permohonan_id, diubah_pada desc);
create index if not exists idx_notifikasi_user_belum_dibaca
  on public.notifikasi (auth_user_id, dibaca, dibuat_pada desc);
create index if not exists idx_surat_masuk_desa_tanggal
  on public.surat_masuk (desa_id, tanggal_diterima desc);
create index if not exists idx_surat_keluar_desa_tanggal
  on public.surat_keluar (desa_id, tanggal_surat desc);
create index if not exists idx_pengaduan_desa_status
  on public.pengaduan_masyarakat (desa_id, status_pengaduan, dibuat_pada desc);
create index if not exists idx_usulan_masyarakat_desa_status
  on public.usulan_masyarakat (desa_id, status_usulan, dibuat_pada desc);
create index if not exists idx_kegiatan_pembangunan_desa_status
  on public.kegiatan_pembangunan (desa_id, status);
create index if not exists idx_progres_pembangunan_kegiatan_tanggal
  on public.progres_pembangunan (kegiatan_pembangunan_id, tanggal_laporan desc);
create index if not exists idx_realisasi_anggaran_program_tanggal
  on public.realisasi_anggaran (program_anggaran_id, tanggal_transaksi desc);
create index if not exists idx_aset_desa_desa_nama
  on public.aset_desa (desa_id, nama_aset);
create index if not exists idx_penerima_manfaat_program
  on public.data_penerima_manfaat (program_sosial_id, status_penerimaan);
create index if not exists idx_berita_publikasi_tanggal
  on public.berita_desa (desa_id, status_publikasi, diterbitkan_pada desc);
create index if not exists idx_pengumuman_tayang
  on public.pengumuman_desa (desa_id, status_publikasi, mulai_tayang, berakhir_tayang);
create index if not exists idx_banner_tampilan_urutan
  on public.banner_website (desa_id, posisi_tampilan, aktif, urutan);
