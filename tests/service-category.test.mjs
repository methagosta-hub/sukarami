import assert from "node:assert/strict";
import test from "node:test";
import { serviceInitials } from "../src/lib/perangkat/service-category.ts";

test("judul singkat mempertahankan negasi dan mengabaikan kata penghubung", () => {
  for (const [name, expected] of [
    ["Surat Keterangan Kematian", "SKK"],
    ["Surat Keterangan Tidak Mampu", "SKTM"],
    ["Surat Keterangan Usaha", "SKU"],
    ["Surat Keterangan Wali Murid", "SKWM"],
    ["Berita Acara Kesepakatan", "BAK"],
    ["Rekomendasi Bantuan Sosial", "RBS"],
    [" Surat untuk Anak dan Ibu ", "SAI"],
  ]) assert.equal(serviceInitials(name), expected);
});
