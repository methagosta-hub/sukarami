-- Kode klasifikasi resmi memakai titik antarlevel, misalnya 522.5.2.10.
-- Pertahankan format kode lama sekaligus mengizinkan pemisah titik/hyphen yang valid.

alter table public.templat_surat
  drop constraint if exists templat_surat_kode_klasifikasi_format_check;

alter table public.templat_surat
  add constraint templat_surat_kode_klasifikasi_format_check
  check (
    length(kode_klasifikasi) between 1 and 12
    and kode_klasifikasi ~ '^[A-Z0-9]+([.-][A-Z0-9]+)*$'
  );
