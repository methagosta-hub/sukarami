import { buildStudioDraftEnvelope } from "./document-studio-adapter";
import { synchronizeStudioPartyFields, type StudioDocument } from "./document-studio";

/** Server-side preflight. Publication is deliberately not part of this contract. */
export function prepareStudioPersistence(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Konfigurasi tidak valid.");
  const source = input as StudioDocument;
  if (source.schemaVersion !== 2 || typeof source.name !== "string" || typeof source.code !== "string" ||
      typeof source.classification !== "string" || !Array.isArray(source.blocks) ||
      !Array.isArray(source.fields) || !Array.isArray(source.signers)) throw new Error("Struktur dokumen tidak valid.");
  const doc = synchronizeStudioPartyFields(source);
  if (JSON.stringify(doc).length > 1_000_000 || doc.blocks.length > 200 || doc.fields.length > 300 || doc.signers.length > 6)
    throw new Error("Konfigurasi melebihi batas penyimpanan.");
  if (!/^[A-Z0-9]+([.-][A-Z0-9]+)*$/.test(doc.classification) || doc.classification.length > 12)
    throw new Error("Kode klasifikasi tidak valid.");
  const envelope = buildStudioDraftEnvelope(doc);
  if (!envelope.eligibility.validStructure) throw new Error(envelope.eligibility.issues.filter(i => i.severity === "error").map(i => i.message).join("; "));
  return {
    master: { nama_templat: doc.name.trim(), kode_templat: doc.code.trim(), kode_klasifikasi: doc.classification, aktif: false, jenis_layanan_id: null },
    version: { ...envelope.versionDraft, diterbitkan: false as const },
  };
}
