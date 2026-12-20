/**
 * Export-only bridge to the existing form registry contract.
 *
 * Do not insert this envelope into Supabase. Its HTML is intended for
 * review, not the current automatic draft/final PDF pipeline.
 */
import {
  projectLegacyFields,
  renderStudioHtml,
  validateStudioDocument,
  type StudioDocument,
  type StudioField,
  type StudioIssue,
} from "./document-studio";

export type StudioFieldConflict = {
  key: string;
  firstDocument: string;
  secondDocument: string;
  differences: Array<"source" | "type" | "required" | "options" | "autoFrom" | "validation" | "defaultValue">;
};

/**
 * Existing form synchronization deduplicates same keys, keeping the first
 * template's metadata. Fail closed for semantic differences instead.
 * Only enabled fields participate; order/category/label do not define values.
 */
export function findStudioFieldConflicts(documents: readonly StudioDocument[]): StudioFieldConflict[] {
  const first = new Map<string, { field: StudioField; document: string }>();
  const conflicts: StudioFieldConflict[] = [];
  for (const doc of documents) {
    const name = doc.code || doc.name || "(tanpa kode)";
    for (const field of doc.fields) {
      if (!field.enabled) continue;
      const previous = first.get(field.key);
      if (!previous) {
        first.set(field.key, { field, document: name });
        continue;
      }
      const differences: StudioFieldConflict["differences"] = [];
      if (previous.field.source !== field.source) differences.push("source");
      if (previous.field.type !== field.type) differences.push("type");
      if (previous.field.required !== field.required) differences.push("required");
      if (JSON.stringify(previous.field.options) !== JSON.stringify(field.options)) differences.push("options");
      if ((previous.field.autoFrom ?? "") !== (field.autoFrom ?? "")) differences.push("autoFrom");
      if (JSON.stringify(previous.field.validation??{})!==JSON.stringify(field.validation??{})) differences.push("validation");
      if (JSON.stringify(previous.field.defaultValue)!==JSON.stringify(field.defaultValue)) differences.push("defaultValue");
      if (differences.length) {
        conflicts.push({ key: field.key, firstDocument: previous.document, secondDocument: name, differences });
      }
    }
  }
  return conflicts;
}

export function buildStudioDraftEnvelope(doc: StudioDocument, linkedDocuments: readonly StudioDocument[] = []) {
  const legacyProjection = projectLegacyFields(doc);
  const issues: StudioIssue[] = validateStudioDocument(doc);
  const conflicts = findStudioFieldConflicts([doc, ...linkedDocuments]);
  for (const conflict of conflicts) {
    issues.push({
      severity: "error",
      fieldKey: conflict.key,
      message: "Definisi field konflik antara " + conflict.firstDocument + " dan " + conflict.secondDocument +
        ": " + conflict.key + " (" + conflict.differences.join(", ") + ").",
    });
  }

  if (!doc.classification.trim()) {
    issues.push({ severity: "error", message: "Klasifikasi wajib diverifikasi di master sebelum penyimpanan database." });
  }

  const previewOnlyFeatures = new Set<string>();
  for (const block of doc.blocks) {
    if (!block.enabled) continue;
    if (["identity", "table"].includes(block.type)) {
      for (const row of block.rows) {
        if (row.format !== "plain") previewOnlyFeatures.add("Format nilai: " + row.format);
        if (row.empty === "hide") previewOnlyFeatures.add("Sembunyikan baris kosong");
      }
    }
  }
  if (!doc.blocks.some(block => block.enabled && block.text.includes("{{qr_verifikasi}}"))) {
    previewOnlyFeatures.add("QR tidak ditampilkan");
  }
  if (!doc.blocks.some(block => block.enabled && block.text.includes("{{nomor_surat}}"))) {
    previewOnlyFeatures.add("Nomor surat tidak ditampilkan");
  }
  for (const feature of previewOnlyFeatures) {
    issues.push({ severity: "warning", message: feature + " memerlukan verifikasi renderer dokumen final." });
  }

  const layout = { ...legacyProjection, orientation: "portrait" as const, fitOnePage: false };
  return {
    schemaVersion: 2 as const,
    document: doc,
    legacyProjection,
    versionDraft: {
      isi_templat: renderStudioHtml(doc),
      konfigurasi_tampilan: {
        schemaVersion: 2 as const,
        studio: doc,
        ...layout,
        // Both paths are retained for the existing template-field readers.
        editor: { layout },
      },
      diterbitkan: false as const,
    },
    eligibility: {
      status: "DRAFT_REVIEW_ONLY" as const,
      validStructure: !issues.some(issue => issue.severity === "error"),
      mayPublish: false as const,
      mayPersistToDatabase: false as const,
      issues,
      conflicts,
      blockers: [
        "Belum diverifikasi terhadap trigger sinkronisasi field dan katalog layanan.",
        "Belum diverifikasi terhadap renderer draft SQL, workflow penandatanganan dan PDF final.",
        "Editor V1 belum dijamin menolak versi V2.",
      ],
    },
  };
}
