import sourceIndex from "./generated-source-index.json";

type SourceCodeChunk = {
  title: string;
  filePath: string;
  kind: "source-code" | "sql-schema" | "documentation";
  lineStart: number;
  lineEnd: number;
  code: string;
};

type ArchitectureFile = {
  path: string;
  role: string;
  routePath: string | null;
  imports: string[];
  importedBy: string[];
  exports: string[];
  apiReferences: string[];
  apiRouteFiles: string[];
  supabaseTables: string[];
  routeMethods: string[];
};

type SourceIndexPayload = {
  version: number;
  generatedAt: string;
  summary: {
    scannedFiles: number;
    searchableDocuments: number;
    sourceCodeChunks: number;
    architectureFiles?: number;
    importEdges?: number;
    apiCallEdges?: number;
    apiRoutes?: number;
    skippedSensitiveChunks: number;
    skippedDataWriteChunks: number;
  };
  architecture?: {
    files: ArchitectureFile[];
    edges: Array<{ from: string; to: string; type: string }>;
  };
  sourceCodeChunks: SourceCodeChunk[];
};

type RankedChunk = { chunk: SourceCodeChunk; score: number };

const index = sourceIndex as SourceIndexPayload;
const architectureFiles = index.architecture?.files ?? [];
const architectureByPath = new Map(architectureFiles.map((file) => [file.path, file]));

const STOP_WORDS = new Set([
  "apa", "apakah", "bagaimana", "mengapa", "kenapa", "siapa", "dimana",
  "mana", "kapan", "berapa", "saya", "aku", "kami", "kita", "anda",
  "tolong", "mohon", "bisa", "dapat", "ingin", "mau", "cara", "untuk",
  "dari", "dengan", "pada", "dalam", "yang", "dan", "atau", "ke",
  "di", "ini", "itu", "nya", "adalah", "sudah", "belum", "setelah",
  "sebelum", "ketika", "kalau", "jika", "agar", "supaya", "saja",
  "bagian", "menu", "fitur", "sistem", "tolong"
]);

const TOKEN_ALIASES: Record<string, string> = {
  kependudukan: "population",
  penduduk: "population",
  warga: "population",
  penghuni: "population",
  rumah: "building",
  rumahnya: "building",
  bangunan: "building",
  peta: "map",
  maps: "map",
  poligon: "polygon",
  polygon: "polygon",
  kk: "keluarga",
  keluarga: "keluarga",
  "kartu": "kartu",
  "template": "templat",
  "templat": "templat",
  "mencetak": "cetak",
  "dicetak": "cetak",
  "mengubah": "ubah",
  "diubah": "ubah",
  "berubah": "ubah",
  "perubahan": "ubah",
  "memindahkan": "pindah",
  "dipindahkan": "pindah",
  "pemindahan": "pindah",
  "memperbarui": "perbarui",
  "diperbarui": "perbarui",
  "pembaruan": "perbarui",
  "memuat": "muat",
  "dimuat": "muat",
  "menghubungkan": "relasi",
  "terhubung": "relasi",
  "keterkaitan": "relasi",
  "hubungan": "relasi",
  "menyimpan": "simpan",
  "disimpan": "simpan",
  "tersimpan": "simpan",
  "penyimpanan": "simpan",
  "menghapus": "hapus",
  "dihapus": "hapus",
  "mengimpor": "impor",
  "diimpor": "impor",
  "import": "impor",
  "unggah": "upload",
  "mengunggah": "upload",
  "diunggah": "upload"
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
    .filter((word) => (word.length > 2 || word === "kk") && !STOP_WORDS.has(word))
    .map((word) => TOKEN_ALIASES[word] ?? word);
}

function rankSourceChunks(query: string): RankedChunk[] {
  const queryTokens = [...new Set(tokens(query))];
  if (!queryTokens.length) return [];

  return index.sourceCodeChunks
    .map((chunk) => {
      const normalizedCode = normalizeText(chunk.code);
      const pathTokens = tokens(chunk.filePath);
      let score = 0;

      for (const token of queryTokens) {
        if (pathTokens.includes(token)) score += 4;
        if (normalizedCode.includes(token)) {
          const occurrences = normalizedCode.split(token).length - 1;
          score += 1 + Math.min(occurrences, 5) * 0.12;
        }
      }

      const filePath = chunk.filePath.toLowerCase();
      const isRepositorySource = filePath.startsWith("src/app/") || filePath.startsWith("src/components/");
      if (chunk.kind === "source-code") score += 1.4;
      if (isRepositorySource) score += 2.2;
      if (chunk.kind === "sql-schema" && !/(database|schema|tabel|kolom|relasi|sql|migrasi)/i.test(query)) score -= 2.5;

      if (/(peta|map|polygon|poligon|rumah|bangunan|dusun|population)/i.test(query) && filePath.includes("population-map")) score += 7;
      if (/(template|templat|surat|field)/i.test(query) && filePath.includes("letter-template-manager")) score += 7;
      if (/(kml|google earth|geojson|data persil)/i.test(query) && filePath.includes("google-geospatial-workspace")) score += 8;
      if (/(permohonan|pengajuan|pelayanan)/i.test(query) && (filePath.includes("module-workspace") || filePath.includes("central-workspace"))) score += 5;

      const normalizedQuery = normalizeText(query);
      if (normalizedQuery.length > 8 && normalizedCode.includes(normalizedQuery)) score += 4;

      return { chunk, score };
    })
    .filter((entry) => entry.score >= 2.2)
    .sort((a, b) => b.score - a.score);
}

function getArchitectureSelection(ranked: RankedChunk[], fileLimit: number) {
  if (!architectureFiles.length) return { files: [] as ArchitectureFile[], priorities: new Map<string, number>() };

  const priorities = new Map<string, number>();
  const add = (path: string, priority: number) => {
    if (!architectureByPath.has(path)) return;
    priorities.set(path, Math.max(priorities.get(path) ?? 0, priority));
  };

  const seedPaths: string[] = [];
  for (const { chunk } of ranked) {
    if (seedPaths.includes(chunk.filePath)) continue;
    seedPaths.push(chunk.filePath);
    add(chunk.filePath, 100 - seedPaths.length);
    if (seedPaths.length >= 4) break;
  }

  // Expand each matched file through its real import and API relationships.
  for (const seedPath of seedPaths) {
    const node = architectureByPath.get(seedPath);
    if (!node) continue;

    for (const imported of node.imports) add(imported, 72);
    for (const parent of node.importedBy) {
      const parentNode = architectureByPath.get(parent);
      add(parent, parentNode?.role === "page" ? 82 : 66);
    }
    for (const apiFile of node.apiRouteFiles) add(apiFile, 94);
  }

  // When a page/component uses a Supabase table through a linked API route,
  // make the route implementation visible in the architecture trace.
  const initiallySelected = [...priorities.keys()];
  for (const path of initiallySelected) {
    const node = architectureByPath.get(path);
    if (!node) continue;
    if (node.role === "api-route") {
      for (const parent of node.importedBy) add(parent, 64);
    }
  }

  const orderedPaths = [...priorities.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, Math.max(1, fileLimit))
    .map(([path]) => path);

  return {
    files: orderedPaths
      .map((path) => architectureByPath.get(path))
      .filter((file): file is ArchitectureFile => Boolean(file)),
    priorities
  };
}

export function getRepositoryIndexSummary() {
  return {
    ...index.summary,
    generatedAt: index.generatedAt,
    architectureAvailable: architectureFiles.length > 0
  };
}

export function getRelevantArchitectureContext(query: string, fileLimit = 7) {
  const ranked = rankSourceChunks(query);
  const selection = getArchitectureSelection(ranked, fileLimit);
  if (!selection.files.length) return null;

  const selectedPaths = new Set(selection.files.map((file) => file.path));
  const relationships = (index.architecture?.edges ?? [])
    .filter((edge) => selectedPaths.has(edge.from) && selectedPaths.has(edge.to))
    .slice(0, 18);

  return {
    model: "static repository dependency graph",
    files: selection.files.map((file) => ({
      path: file.path,
      role: file.role,
      route: file.routePath,
      imports: file.imports.filter((path) => selectedPaths.has(path)).slice(0, 8),
      usedBy: file.importedBy.filter((path) => selectedPaths.has(path)).slice(0, 8),
      apiReferences: file.apiReferences.slice(0, 8),
      apiRouteFiles: file.apiRouteFiles.filter((path) => selectedPaths.has(path)).slice(0, 4),
      supabaseTables: file.supabaseTables.slice(0, 12),
      exports: file.exports.slice(0, 12),
      routeMethods: file.routeMethods
    })),
    relationships
  };
}

export function findRelevantSourceCode(query: string, limit = 5) {
  const ranked = rankSourceChunks(query);
  if (!ranked.length) return [];

  const selection = getArchitectureSelection(ranked, Math.max(limit + 2, 7));
  const filePriorities = selection.priorities;

  // Include the best chunk from graph-linked files too, even when their
  // identifiers do not repeat the user's wording (for example, a page's API route).
  const queryTokens = [...new Set(tokens(query))];
  const eligible = index.sourceCodeChunks
    .filter((chunk) => (filePriorities.get(chunk.filePath) ?? 0) > 0)
    .map((chunk) => {
      const normalizedCode = normalizeText(chunk.code);
      let score = 0;
      for (const token of queryTokens) {
        if (normalizedCode.includes(token)) score += 1 + Math.min(normalizedCode.split(token).length - 1, 4) * 0.1;
      }
      const priority = filePriorities.get(chunk.filePath) ?? 0;
      return { chunk, score, priority };
    })
    .sort((a, b) => {
      const directA = a.priority >= 90 ? 1 : 0;
      const directB = b.priority >= 90 ? 1 : 0;
      return directB - directA || b.priority - a.priority || b.score - a.score ||
        a.chunk.lineStart - b.chunk.lineStart;
    });

  const selected: Array<{ chunk: SourceCodeChunk; score: number }> = [];
  const perFile = new Map<string, number>();

  for (const entry of eligible) {
    const count = perFile.get(entry.chunk.filePath) ?? 0;
    if (count >= 1) continue;
    selected.push(entry);
    perFile.set(entry.chunk.filePath, count + 1);
    if (selected.length >= limit) break;
  }

  // If the graph has no usable node for a query, retain lexical retrieval.
  if (!selected.length) {
    const fallbackFiles = new Set<string>();
    for (const entry of ranked) {
      if (fallbackFiles.has(entry.chunk.filePath)) continue;
      selected.push(entry);
      fallbackFiles.add(entry.chunk.filePath);
      if (selected.length >= limit) break;
    }
  }

  return selected.map(({ chunk }) => ({
    title: chunk.title,
    filePath: chunk.filePath,
    kind: chunk.kind,
    lineStart: chunk.lineStart,
    lineEnd: chunk.lineEnd,
    code: chunk.code.slice(0, 1700)
  }));
}
