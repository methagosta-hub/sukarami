import databaseIndex from "./generated-database-index.json";

type Column = {
  name: string;
  type: string;
  format?: string;
  nullable: boolean;
  defaultValue?: string;
  comment?: string;
};

type Table = {
  name: string;
  schema: string;
  rlsEnabled: boolean;
  primaryKeys: string[];
  columns: Column[];
};

type ForeignKey = {
  name: string;
  from: string;
  columns: string[];
  to: string;
  targetColumns: string[];
};

type DatabaseIndexPayload = {
  version: number;
  generatedAt: string;
  source: { projectRef: string; databaseVersion: string };
  summary: Record<string, number>;
  tables: Table[];
  foreignKeys: ForeignKey[];
  functions: Array<Record<string, unknown>>;
  policies: Array<Record<string, unknown>>;
  views: Array<Record<string, unknown>>;
  triggers: Array<Record<string, unknown>>;
};

const index = databaseIndex as DatabaseIndexPayload;

const STOP_WORDS = new Set([
  "apa", "apakah", "bagaimana", "mengapa", "kenapa", "siapa", "dimana",
  "mana", "kapan", "berapa", "saya", "aku", "kami", "kita", "anda",
  "tolong", "mohon", "bisa", "dapat", "ingin", "mau", "cara", "untuk",
  "dari", "dengan", "pada", "dalam", "yang", "dan", "atau", "ke",
  "di", "ini", "itu", "nya", "adalah", "sudah", "belum", "setelah",
  "sebelum", "ketika", "kalau", "jika", "agar", "supaya"
]);

const ALIASES: Record<string, string[]> = {
  penduduk: ["penduduk", "warga", "kependudukan", "penghuni", "nik"],
  keluarga: ["keluarga", "kk", "kartu keluarga", "rumah tangga"],
  bangunan: ["bangunan", "rumah", "polygon", "poligon", "peta"],
  permohonan: ["permohonan", "pengajuan", "pelayanan", "layanan"],
  surat: ["surat", "template", "templat", "dokumen", "arsip"],
  peta: ["peta", "maps", "map", "polygon", "poligon", "layer"],
  wilayah: ["wilayah", "dusun", "rt", "rw", "alamat"],
  keuangan: ["keuangan", "anggaran", "realisasi", "pembayaran", "pbb"],
};

function normalizeText(value: string) {
  return value
    .toLocaleLowerCase("id-ID")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokens(value: string) {
  return normalizeText(value)
    .split(" ")
    .filter((word) => (word.length > 2 || word === "kk") && !STOP_WORDS.has(word));
}

function expandQueryTokens(query: string) {
  const output = new Set(tokens(query));
  const normalized = normalizeText(query);
  for (const [canonical, aliases] of Object.entries(ALIASES)) {
    if (aliases.some((alias) => normalized.includes(normalizeText(alias)))) output.add(canonical);
  }
  if (normalized.includes("master template")) output.add("templat_surat");
  if (normalized.includes("nomor adm")) output.add("permohonan_layanan");
  if (normalized.includes("relasi rumah")) output.add("bangunan_rumah_kartu_keluarga");
  return [...output];
}

function tableScore(table: Table, queryTokens: string[]) {
  const name = normalizeText(table.name.split(".").pop() ?? table.name);
  const columns = table.columns.map((column) => normalizeText(column.name + " " + column.comment)).join(" ");
  let score = 0;
  for (const token of queryTokens) {
    if (name.includes(token)) score += 4;
    if (columns.includes(token)) score += 0.9;
  }
  return score;
}

export function getDatabaseIndexSummary() {
  return {
    ...index.summary,
    generatedAt: index.generatedAt,
    projectRef: index.source.projectRef,
    databaseVersion: index.source.databaseVersion
  };
}

export function findRelevantDatabaseContext(query: string, limit = 5) {
  const queryTokens = expandQueryTokens(query);
  if (!queryTokens.length) return null;

  const rankedTables = index.tables
    .map((table) => ({ table, score: tableScore(table, queryTokens) }))
    .filter((entry) => entry.score >= 1)
    .sort((a, b) => b.score - a.score);

  if (!rankedTables.length) return null;

  const preferredTableNames: string[] = [];
  const normalizedQuestion = normalizeText(query);
  const addPreferred = (...names: string[]) => {
    for (const name of names) {
      if (index.tables.some((table) => table.name === name) && !preferredTableNames.includes(name)) {
        preferredTableNames.push(name);
      }
    }
  };

  if (/(peta kependudukan|polygon rumah|poligon rumah|rumah di peta|layer rumah)/i.test(normalizedQuestion)) {
    addPreferred("public.peta_layer", "public.bangunan_rumah", "public.bangunan_rumah_kartu_keluarga", "public.kartu_keluarga", "public.penduduk");
  }
  if (/(kml|geojson|google earth|data persil)/i.test(normalizedQuestion)) {
    addPreferred("public.peta_google_geometri", "public.peta_layer");
  }
  if (/(master template|master templat|template surat|templat surat)/i.test(normalizedQuestion)) {
    addPreferred("public.templat_surat", "public.versi_templat_surat", "public.layanan_template_surat", "public.jenis_layanan");
  }
  if (/(permohonan|pengajuan warga|pelayanan warga)/i.test(normalizedQuestion)) {
    addPreferred("public.permohonan_layanan", "public.jenis_layanan", "public.versi_jenis_layanan", "public.tindakan_persetujuan", "public.riwayat_status_permohonan");
  }

  const primaryNames = [...preferredTableNames, ...rankedTables.map((entry) => entry.table.name)]
    .filter((name, position, values) => values.indexOf(name) === position)
    .slice(0, Math.max(limit, preferredTableNames.length));
  const selectedNames = new Set(primaryNames);

  const relatedForeignKeys = index.foreignKeys.filter(
    (foreignKey) => selectedNames.has(foreignKey.from) || selectedNames.has(foreignKey.to)
  );
  for (const foreignKey of relatedForeignKeys) {
    if (selectedNames.size >= limit + 4) break;
    selectedNames.add(foreignKey.from);
    selectedNames.add(foreignKey.to);
  }

  const allTables = new Map(index.tables.map((table) => [table.name, table]));
  const selectedTables = [...selectedNames]
    .map((name) => allTables.get(name))
    .filter((table): table is Table => Boolean(table))
    .slice(0, limit + 4);

  const relevantPolicies = index.policies
    .filter((policy) => selectedNames.has(String(policy.schema) + "." + String(policy.table)))
    .slice(0, 10)
    .map((policy) => ({
      table: policy.schema + "." + policy.table,
      name: policy.name,
      command: policy.command,
      roles: policy.roles,
      using: typeof policy.using === "string" ? policy.using.slice(0, 900) : undefined,
      withCheck: typeof policy.withCheck === "string" ? policy.withCheck.slice(0, 900) : undefined
    }));

  const relevantFunctions = index.functions
    .map((fn) => {
      const text = normalizeText([fn.schema, fn.name, fn.arguments, fn.description].join(" "));
      const score = queryTokens.reduce((total, token) => total + (text.includes(token) ? 1 : 0), 0);
      return { fn, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map(({ fn }) => ({
      schema: fn.schema,
      name: fn.name,
      arguments: fn.arguments,
      returns: fn.returns,
      securityDefiner: fn.securityDefiner
    }));

  const relevantTriggers = index.triggers
    .filter((trigger) => selectedNames.has(String(trigger.schema) + "." + String(trigger.table)))
    .slice(0, 12)
    .map((trigger) => ({
      table: trigger.schema + "." + trigger.table,
      name: trigger.name,
      event: trigger.event,
      timing: trigger.timing,
      action: trigger.action
    }));

  const relevantViews = index.views
    .filter((view) => queryTokens.some((token) => normalizeText(String(view.name) + " " + String(view.definition)).includes(token)))
    .slice(0, 3);

  return {
    source: "metadata-only Supabase PostgreSQL catalog snapshot",
    generatedAt: index.generatedAt,
    tables: selectedTables.slice(0, 4).map((table) => ({
      name: table.name,
      rlsEnabled: table.rlsEnabled,
      primaryKeys: table.primaryKeys,
      columns: table.columns.slice(0, 10).map((column) => ({
        name: column.name,
        type: column.type,
        nullable: column.nullable
      }))
    })),
    relationships: relatedForeignKeys.slice(0, 10).map((foreignKey) => ({
      from: foreignKey.from,
      columns: foreignKey.columns,
      to: foreignKey.to,
      targetColumns: foreignKey.targetColumns
    })),
    policies: relevantPolicies.slice(0, 3).map((policy) => ({
      table: policy.table,
      name: policy.name,
      command: policy.command,
      roles: policy.roles
    })),
    functions: relevantFunctions.slice(0, 3).map((fn) => ({
      schema: fn.schema,
      name: fn.name,
      arguments: fn.arguments,
      returns: fn.returns
    })),
    triggers: relevantTriggers.slice(0, 4).map((trigger) => ({
      table: trigger.table,
      name: trigger.name,
      event: trigger.event
    })),
    views: relevantViews.slice(0, 1).map((view) => ({
      schema: view.schema,
      name: view.name,
      definition: String(view.definition).slice(0, 500)
    }))
  };
}
