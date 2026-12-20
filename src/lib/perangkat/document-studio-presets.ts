/** Five synthetic presets for exploring the V2 draft editor. Never real resident data. */
import type { StudioDocument, StudioBlock, StudioBlockType, StudioRow, StudioField, StudioFieldType, StudioSigner } from "./document-studio";

export type StudioPresetKey = "death" | "domicile" | "low-income" | "parent-income" | "business";
export type StudioPreset = { key: StudioPresetKey; label: string; create: () => StudioDocument; sampleValues: Record<string, unknown> };

const id = () => globalThis.crypto.randomUUID();
function block(type: StudioBlockType, label: string, text = "", rows: StudioRow[] = [], alignment: StudioBlock["alignment"] = "left"): StudioBlock {
  return { id: id(), type, label, text, rows, alignment, enabled: true };
}
function row(label: string, key: string, format: StudioRow["format"] = "plain"): StudioRow {
  return { id: id(), label, key, format, empty: "dash" };
}
function field(key: string, label: string, category: string, order: number, type: StudioFieldType = "text", required = true, source: StudioField["source"] = "custom"): StudioField {
  return { id: id(), key, label, category, order, type, required, enabled: true, options: [], source };
}
const official = (): StudioSigner => ({ id: id(), label: "Kepala Desa", nameKey: "nama_kepala_desa", role: "Pejabat desa" });
const opening = () => block("paragraph", "Pembuka", "Yang bertanda tangan di bawah ini, menerangkan bahwa:");
const closing = () => block("paragraph", "Penutup", "Demikian surat ini dibuat untuk dipergunakan sebagaimana mestinya.");
const sign = () => block("signature", "Tanda tangan", "Sukarami, {{tanggal_surat}}");
const metadata = () => block("metadata", "Nomor surat", "Nomor: {{nomor_surat}}", [], "center");
const header = () => block("header", "Kop surat", "PEMERINTAH KABUPATEN MUSI BANYUASIN\nKECAMATAN SEKAYU\nDESA Sukarami", [], "center");
const title = (name: string) => block("title", "Judul", name.toUpperCase(), [], "center");
const footer = () => block("footer", "Footer", "DOKUMEN RESMI – DESA Sukarami");
function draft(name: string, code: string, content: StudioBlock[], fields: StudioField[], options: { official?: boolean; signers?: StudioSigner[] } = {}): StudioDocument {
  const isOfficial = options.official !== false;
  const parties=content.filter(b=>b.type==="identity").map(b=>{
    const applicant=b.rows.some(r=>r.key==="nama_lengkap");
    const partyId=applicant?"pemohon":b.rows.some(r=>r.key==="nama_anak")?"anak":"almarhum";
    b.partyId=partyId;
    const keys=b.rows.map(r=>r.key);
    if(!applicant){
      for(const r of b.rows){
        const spec=fields.find(f=>f.key===r.key);
        r.key="party_"+partyId+"_"+r.key;
        if(spec)spec.key=r.key;
      }
    }
    return {id:partyId,label:b.label,source:applicant?"pemohon" as const:"isian_khusus" as const,
      fields:keys,required:false,mustDifferFrom:[]};
  });
  return { schemaVersion: 2, name, code, classification: "", parties, fields, signers: options.signers ?? [official()], blocks: [
    ...(isOfficial ? [header()] : []), title(name), ...(isOfficial ? [metadata()] : []), ...content, sign(), ...(isOfficial ? [footer()] : []),
  ] };
}
function death(): StudioDocument {
  return draft("Surat Keterangan Kematian", "CONTOH-KEMATIAN", [
    opening(),
    block("identity", "Identitas almarhum/almarhumah", "", [row("Nama", "nama_almarhum"), row("NIK", "nik_almarhum"), row("Alamat", "alamat_almarhum")]),
    block("table", "Peristiwa kematian", "", [row("Tanggal", "tanggal_peristiwa_kematian", "date"), row("Waktu", "waktu_meninggal","time"), row("Tempat", "tempat_meninggal"), row("Penyebab", "penyebab_kematian"), row("Pemakaman", "tempat_pemakaman")]),
    block("paragraph", "Pengantar pelapor", "Berdasarkan keterangan dari:"),
    block("identity", "Identitas pelapor", "", [row("Nama", "nama_lengkap"), row("NIK", "nik"), row("Alamat", "alamat_lengkap"), row("Hubungan", "hubungan_pelapor")]), closing(),
  ], [
    field("nama_lengkap", "Nama pelapor", "Identitas pelapor", 10, "text", true, "resident"),
    field("nik", "NIK pelapor", "Identitas pelapor", 20, "text", true, "resident"),
    field("alamat_wilayah", "Alamat pelapor", "Identitas pelapor", 30, "address", true, "resident"),
    field("hubungan_pelapor", "Hubungan dengan almarhum", "Identitas pelapor", 40),
    field("nama_almarhum", "Nama almarhum", "Identitas almarhum", 100),
    field("nik_almarhum", "NIK almarhum", "Identitas almarhum", 110, "text", false),
    field("alamat_almarhum", "Alamat almarhum", "Identitas almarhum", 120, "textarea"),
    field("tanggal_peristiwa_kematian", "Tanggal meninggal", "Peristiwa kematian", 200, "date"),
    field("waktu_meninggal", "Waktu", "Peristiwa kematian", 210, "time", false),
    field("tempat_meninggal", "Tempat", "Peristiwa kematian", 220),
    field("penyebab_kematian", "Penyebab", "Peristiwa kematian", 230, "text", false),
    field("tempat_pemakaman", "Pemakaman", "Peristiwa kematian", 240),
  ]);
}
const parentFields = () => [
  field("nama_lengkap", "Nama orang tua/wali", "Orang tua/wali", 10, "text", true, "resident"),
  field("nik", "NIK orang tua/wali", "Orang tua/wali", 20, "text", true, "resident"),
  field("nama_anak", "Nama anak", "Anak", 100),
  field("alamat_anak", "Alamat anak", "Anak", 110, "textarea"),
];
const parentBlock = () => block("identity", "Orang tua/wali", "", [row("Nama", "nama_lengkap"), row("NIK", "nik")]);
const childBlock = () => block("identity", "Identitas anak", "", [row("Nama", "nama_anak"), row("Alamat", "alamat_anak")]);
function domicile(): StudioDocument {
  return draft("Surat Keterangan Domisili", "CONTOH-DOMISILI", [
    opening(), parentBlock(), childBlock(),
    block("table", "Informasi sekolah", "", [row("Sekolah tujuan", "sekolah_tujuan"), row("Jarak (km)", "jarak_sekolah_km", "number")]),
    block("paragraph", "Keterangan", "Anak tersebut berdomisili di {{party_anak_alamat_anak}}."), closing(),
  ], [...parentFields(), field("sekolah_tujuan", "Sekolah tujuan", "Pendidikan", 200), field("jarak_sekolah_km", "Jarak ke sekolah (km)", "Pendidikan", 210, "number", false)]);
}
function lowIncome(): StudioDocument {
  return draft("Surat Keterangan Kurang Mampu", "CONTOH-SKTM", [
    opening(), parentBlock(), childBlock(),
    block("table", "Informasi sosial dan pendidikan", "", [row("Desil kesejahteraan", "desil_kesejahteraan"), row("Asal perguruan tinggi", "asal_perguruan_tinggi"), row("Fakultas", "fakultas"), row("Keperluan", "keperluan_surat")]), closing(),
  ], [...parentFields(), field("desil_kesejahteraan", "Desil kesejahteraan", "Sosial", 200, "number", false),
    field("asal_perguruan_tinggi", "Asal perguruan tinggi", "Pendidikan", 210, "text", false),
    field("fakultas", "Fakultas", "Pendidikan", 220, "text", false),
    field("keperluan_surat", "Keperluan surat", "Permohonan", 230)]);
}
function parentIncome(): StudioDocument {
  return draft("Surat Keterangan Penghasilan Orang Tua/Wali", "CONTOH-PENGHASILAN", [
    block("paragraph", "Pernyataan", "Yang bertanda tangan di bawah ini menyatakan bahwa:"), parentBlock(), childBlock(),
    block("table", "Pendidikan dan penghasilan", "", [row("Program studi", "program_studi"), row("NIM", "nim"), row("Penghasilan per bulan", "penghasilan_bulanan", "currency")]),
    block("paragraph", "Penggunaan", "Surat pernyataan ini dibuat untuk keperluan administrasi pendidikan."), closing(),
  ], [...parentFields(), field("program_studi", "Program studi", "Pendidikan", 200), field("nim", "NIM", "Pendidikan", 210), field("penghasilan_bulanan", "Penghasilan per bulan", "Ekonomi", 220, "number")],
  { official: false, signers: [{ ...official(), label: "Mengetahui", role: "Kepala Desa" }, { id: id(), label: "Yang menyatakan", role: "Orang tua/wali", nameKey: "nama_lengkap" }] });
}
function business(): StudioDocument {
  return draft("Surat Keterangan Usaha", "CONTOH-SKU", [
    opening(), block("identity", "Identitas pemilik usaha", "", [row("Nama", "nama_lengkap"), row("NIK", "nik"), row("Alamat", "alamat_lengkap")]),
    block("table", "Informasi usaha", "", [row("Jenis usaha", "jenis_usaha"), row("Lokasi", "lokasi_usaha"), row("Luas sawit (ha)", "luas_sawit", "number"), row("Luas karet (ha)", "luas_karet", "number"), row("Sejak tahun", "tahun_mulai")]),
    closing(),
  ], [field("nama_lengkap", "Nama pemilik", "Pemilik", 10, "text", true, "resident"), field("nik", "NIK", "Pemilik", 20, "text", true, "resident"),
    field("alamat_wilayah", "Alamat", "Pemilik", 30, "address", true, "resident"), field("jenis_usaha", "Jenis usaha", "Usaha", 100),
    field("lokasi_usaha", "Lokasi usaha", "Usaha", 110), field("luas_sawit", "Luas sawit (ha)", "Usaha", 120, "number", false),
    field("luas_karet", "Luas karet (ha)", "Usaha", 130, "number", false), field("tahun_mulai", "Tahun mulai usaha", "Usaha", 140, "number")]);
}
const commonSamples = { nama_lengkap: "Contoh Pemohon", nik: "0000000000000000", nama_kepala_desa: "Contoh Pejabat", alamat_lengkap: "Alamat fiktif", party_anak_nama_anak: "Contoh Anak", party_anak_alamat_anak: "Alamat anak fiktif", tanggal_surat: "11 Desember 2026", nomor_surat: "CONTOH/001" };
/** Classification intentionally left unset; select the appropriate active master before publication. */
export const STUDIO_PRESETS: StudioPreset[] = [
  { key: "death", label: "Keterangan Kematian", create: death, sampleValues: { ...commonSamples, party_almarhum_nama_almarhum: "Contoh Almarhum", party_almarhum_nik_almarhum: "", party_almarhum_alamat_almarhum: "Alamat fiktif", tanggal_peristiwa_kematian: "2026-12-01", waktu_meninggal: "09:00", tempat_meninggal: "Lokasi fiktif", tempat_pemakaman: "Pemakaman fiktif", hubungan_pelapor: "Anak" } },
  { key: "domicile", label: "Keterangan Domisili", create: domicile, sampleValues: { ...commonSamples, sekolah_tujuan: "Sekolah Contoh", jarak_sekolah_km: 2.5 } },
  { key: "low-income", label: "Keterangan Kurang Mampu", create: lowIncome, sampleValues: { ...commonSamples, desil_kesejahteraan: 2, asal_perguruan_tinggi: "Kampus Contoh", fakultas: "Contoh Fakultas", keperluan_surat: "Administrasi pendidikan" } },
  { key: "parent-income", label: "Penghasilan Orang Tua/Wali", create: parentIncome, sampleValues: { ...commonSamples, program_studi: "Program Contoh", nim: "CONTOH001", penghasilan_bulanan: 2500000 } },
  { key: "business", label: "Keterangan Usaha", create: business, sampleValues: { ...commonSamples, jenis_usaha: "Perkebunan", lokasi_usaha: "Lokasi fiktif", luas_sawit: 1.5, luas_karet: 0.5, tahun_mulai: 2020 } },
];
