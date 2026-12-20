type Field = {
  nama_kolom: string;
  label_kolom: string;
  tipe_input: string;
  wajib_diisi: boolean;
  aturan_validasi?: Record<string, unknown>;
  pilihan?: unknown;
  petunjuk?: string | null;
};
type Requirement = { id: string; nama_persyaratan: string; wajib: boolean };
const aliases: Record<string, string> = {
  tanggal: "date",
  waktu: "time",
  jam: "time",
  angka: "number",
  teks: "text",
  area_teks: "textarea",
  paragraf: "textarea",
  address: "alamat",
  wilayah: "alamat",
  boolean: "centang",
  checkbox: "centang",
  select: "pilihan",
  scroll_select: "pilihan",
  radio: "radio_check",
  upload: "unggah",
  file: "unggah",
};
const canonical = (name: string) => aliases[name] ?? name;
export function kind(field: Field) {
  const base = canonical(field.tipe_input.toLowerCase());
  const meta = canonical(
    String(field.aturan_validasi?.template_type ?? "").toLowerCase(),
  );
  return meta && meta !== "text" && ["text", "pilihan"].includes(base)
    ? meta
    : base;
}
export function numericFieldConstraints(field: Field) {
  const rules = field.aturan_validasi ?? {};
  const parse = (raw: unknown) => {
    if (typeof raw !== "number" && (typeof raw !== "string" || !raw.trim())) return undefined;
    const value = Number(raw);
    return Number.isFinite(value) ? value : undefined;
  };
  const step = parse(rules.step);
  return { min: parse(rules.min ?? rules.minimum), max: parse(rules.max ?? rules.maximum),
    step: step !== undefined && step > 0 ? step : undefined };
}

export function uploadLink(field: Field, requirements: Requirement[]) {
  const id = field.aturan_validasi?.persyaratan_id;
  const matches = requirements.filter((r) =>
    id
      ? r.id === id
      : r.nama_persyaratan.trim().toLowerCase() ===
        field.label_kolom.trim().toLowerCase(),
  );
  return matches.length === 1 ? matches[0] : undefined;
}
export function normalizeService<
  S extends { kolom_formulir?: Field[]; persyaratan?: Requirement[] },
>(service: S): S {
  const requirements = (service.persyaratan ?? []).map((r) => ({ ...r }));
  const fields = (service.kolom_formulir ?? []).map((field) => {
    const type = kind(field);
    const rules = { ...field.aturan_validasi };
    if (type === "unggah") {
      const link = uploadLink(field, requirements);
      if (link) {
        link.wajib ||= field.wajib_diisi;
        rules.persyaratan_id = link.id;
      }
    }
    if (["checkbox_group", "radio_check"].includes(type))
      rules.template_type = type;
    return {
      ...field,
      tipe_input: ["checkbox_group", "radio_check"].includes(type)
        ? "pilihan"
        : type,
      aturan_validasi: rules,
      petunjuk: field.petunjuk?.replace(/\{\{[^}]*\}\}/g, "").trim() || null,
    };
  });
  return { ...service, kolom_formulir: fields, persyaratan: requirements };
}
export function displayAnswer(value: unknown) {
  if (Array.isArray(value)) return value.join(", ");
  if (typeof value === "boolean") return value ? "Ya" : "Tidak";
  if (value && typeof value === "object")
    return String((value as Record<string, unknown>).alamat_lengkap ?? "—");
  return String(value ?? "—").replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3/$2/$1");
}
export function validateAnswers(
  fields: Field[],
  answers: Record<string, unknown>,
) {
  for (const field of fields) {
    const type = kind(field),
      rules = field.aturan_validasi ?? {};
    const raw = answers[field.nama_kolom],
      v = String(raw ?? "");
    const error = field.label_kolom + " tidak valid.";
    if (type === "unggah") continue; // Verified against private attachments after the ticket exists.
    if (!v.trim() || (Array.isArray(raw) && !raw.length)) {
      if (field.wajib_diisi) return field.label_kolom + " wajib diisi.";
      continue;
    }
    if (type === "alamat") {
      if (!raw || typeof raw !== "object" || !("alamat_wilayah" in raw))
        return error;
      const region = raw.alamat_wilayah as Record<string, unknown> | null;
      if (
        ![
          "province_code",
          "regency_code",
          "district_code",
          "village_code",
        ].every((key) => region?.[key])
      )
        return error;
      continue;
    }
    if (type === "centang") {
      if (typeof raw !== "boolean" || (field.wajib_diisi && !raw)) return error;
      continue;
    }
    if (
      type === "checkbox_group"
        ? !Array.isArray(raw)
        : typeof raw !== "string" && typeof raw !== "number"
    )
      return error;
    if (
      type === "date" &&
      (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(v) ||
        !Number.isFinite(Date.parse(v)) ||
        new Date(v).toISOString().slice(0, 10) !== v)
    )
      return error;
    if (type === "time" && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) return error;
    if (type === "number") {
      const { min, max, step } = numericFieldConstraints(field);
      const value = Number(v);
      if (!/^-?\d+(\.\d+)?$/.test(v) || !Number.isFinite(value)
        || value < (min ?? -Infinity) || value > (max ?? Infinity)) return error;
      if (step !== undefined) {
        const offset = (value - (min ?? 0)) / step;
        if (!Number.isFinite(offset) || Math.abs(offset - Math.round(offset)) > 1e-8) return error;
      }
    }
    if (["pilihan", "radio_check", "checkbox_group"].includes(type)) {
      const options = Array.isArray(field.pilihan)
        ? field.pilihan.map((o) =>
            String(o?.label ?? o?.nama ?? o?.value ?? o?.id ?? o),
          )
        : [];
      if (
        !(Array.isArray(raw) ? raw : [raw]).every(
          (x) => typeof x === "string" && options.includes(x),
        )
      )
        return error;
    }
    if (
      v.length < Number(rules.min_length ?? rules.minLength ?? 0) ||
      v.length > Number(rules.max_length ?? rules.maxLength ?? Infinity)
    )
      return error;
    if (rules.pattern) {
      try {
        if (!new RegExp(String(rules.pattern)).test(v)) return error;
      } catch {
        return error;
      }
    }
  }
  return "";
}
