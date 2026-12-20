import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const outputPath = path.join(root, "src/lib/ai-helpdesk/generated-source-index.json");
const allowedRoots = ["src", "studio/schemaTypes", "supabase/migrations", "docs"];
const allowedRootFiles = [
  "README.md", "package.json", "next.config.ts", "eslint.config.mjs",
  "postcss.config.mjs", "tsconfig.json", "studio/sanity.config.ts",
  "studio/structure.ts"
];
const allowedExtensions = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".sql", ".md", ".mdx"]);
const excludedDirectoryNames = new Set([
  "node_modules", ".git", ".next", ".sanity", "dist", "build", "coverage",
  "CAD_WORKSPACE", "_recovery", "public", "assets", "uploads", "backups"
]);
const excludedFilePattern = /(^|\/)(\.env|.*\.(lock|map|log|bak|backup|zip|png|jpg|jpeg|webp|pdf|kml|geojson|xlsx?|docx?|pptx?))$/i;
const secretPattern = /(GROQ_API_KEY|SUPABASE_SERVICE_ROLE_KEY|SUPABASE_SECRET_KEY|SUPABASE_ACCESS_TOKEN|DATABASE_URL|POSTGRES_PASSWORD|PRIVATE_KEY|-----BEGIN [A-Z ]*PRIVATE KEY-----|sb_secret_[A-Za-z0-9_-]{12,}|gh[pousr]_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{20,}|eyJ[A-Za-z0-9_-]{30,})/i;
const personalPattern = /[0-9]{16}/;
const dataWritePattern = /\b(INSERT\s+INTO|COPY\s+\w+|UPDATE\s+(public|private)\.|DELETE\s+FROM)\b/i;

function walk(dir, output) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (excludedDirectoryNames.has(entry.name)) continue;
      walk(path.join(dir, entry.name), output);
      continue;
    }
    if (!entry.isFile()) continue;
    const absolute = path.join(dir, entry.name);
    const relative = path.relative(root, absolute).replace(/\\/g, "/");
    const ext = path.extname(entry.name).toLowerCase();
    if (!allowedExtensions.has(ext) || excludedFilePattern.test(relative)) continue;
    if (/generated-(source|database)-index/i.test(entry.name)) continue;
    if (relative.startsWith("docs/") && ext !== ".md" && ext !== ".mdx") continue;
    output.push(relative);
  }
}

function getRoutePath(relativePath) {
  if (!relativePath.startsWith("src/app/")) return null;
  const fileName = path.posix.basename(relativePath);
  if (!["page.tsx", "page.ts", "route.ts", "route.js"].includes(fileName)) return null;
  const segments = path.posix.dirname(relativePath).split("/");
  const appIndex = segments.indexOf("app");
  const routeSegments = segments.slice(appIndex + 1)
    .filter((segment) => !/^\(.+\)$/.test(segment) && !segment.startsWith("@") && !segment.startsWith("_"));
  return "/" + routeSegments.join("/");
}

function resolveLocalImport(fromFile, specifier, knownFiles) {
  let base;
  if (specifier.startsWith("@/")) {
    base = path.posix.normalize("src/" + specifier.slice(2));
  } else if (specifier.startsWith("~/")) {
    base = path.posix.normalize("src/" + specifier.slice(2));
  } else if (specifier.startsWith(".")) {
    base = path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), specifier));
  } else {
    return null;
  }

  const withoutExtension = base.replace(/\.(tsx?|jsx?|mjs)$/i, "");
  const candidates = [
    base,
    withoutExtension + ".ts",
    withoutExtension + ".tsx",
    withoutExtension + ".js",
    withoutExtension + ".jsx",
    withoutExtension + ".mjs",
    path.posix.join(withoutExtension, "index.ts"),
    path.posix.join(withoutExtension, "index.tsx"),
    path.posix.join(withoutExtension, "index.js"),
    path.posix.join(withoutExtension, "index.jsx")
  ];
  return candidates.find((candidate) => knownFiles.has(candidate)) ?? null;
}

const discovered = new Set();
for (const dir of allowedRoots) {
  const found = [];
  walk(path.join(root, dir), found);
  for (const file of found) discovered.add(file);
}
for (const relative of allowedRootFiles) {
  if (fs.existsSync(path.join(root, relative))) discovered.add(relative);
}
const sortedFiles = [...discovered].sort((a, b) => a.localeCompare(b));
const knownFiles = new Set(sortedFiles);

const documents = [];
const sourceCodeChunks = [];
const fileNodes = [];
let skippedSensitiveChunks = 0;
let skippedDataWriteChunks = 0;
const chunkSize = 36;
const overlap = 10;
const step = chunkSize - overlap;

for (const relativePath of sortedFiles) {
  const absolutePath = path.join(root, relativePath);
  const sourceText = fs.readFileSync(absolutePath, "utf8");
  const lines = sourceText.split(/\r?\n/);
  const extension = path.extname(relativePath).toLowerCase();
  const isSql = extension === ".sql";
  const isDocumentation = extension === ".md" || extension === ".mdx";
  const title = relativePath;
  const terms = new Set();

  const addTerms = (value) => {
    const clean = value.replace(/\s+/g, " ").trim();
    if (clean.length < 4 || clean.length > 500 || secretPattern.test(clean) || personalPattern.test(clean)) return;
    for (const word of clean.toLocaleLowerCase("id-ID").match(/[a-z0-9_]{3,}/g) || []) terms.add(word);
  };

  for (let start = 0; start < lines.length; start += step) {
    const code = lines.slice(start, start + chunkSize).join("\n");
    if (code.trim().length < 90) continue;
    if (secretPattern.test(code) || personalPattern.test(code)) {
      skippedSensitiveChunks++;
      continue;
    }
    if (isSql && dataWritePattern.test(code)) {
      skippedDataWriteChunks++;
      continue;
    }
    sourceCodeChunks.push({
      title,
      filePath: relativePath,
      kind: isSql ? "sql-schema" : isDocumentation ? "documentation" : "source-code",
      lineStart: start + 1,
      lineEnd: Math.min(start + chunkSize, lines.length),
      code: code.slice(0, 4200)
    });

    if (!isSql) addTerms(code);
  }

  if (terms.size) {
    documents.push({
      title,
      filePath: relativePath,
      terms: [...terms].slice(0, 2200)
    });
  }

  if (!isSql && !isDocumentation) {
    const importSpecifiers = [];
    const importPattern = /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*)["']([^"']+)["']/g;
    for (const match of sourceText.matchAll(importPattern)) {
      if (!importSpecifiers.includes(match[1])) importSpecifiers.push(match[1]);
    }
    const imports = importSpecifiers
      .map((specifier) => resolveLocalImport(relativePath, specifier, knownFiles))
      .filter(Boolean);

    const exports = [...new Set(
      [...sourceText.matchAll(/\bexport\s+(?:(?:async|default|declare)\s+)*(?:function|class|const|let|var|type|interface|enum)\s+([A-Za-z_$][\w$]*)/g)]
        .map((match) => match[1])
    )].slice(0, 40);
    const apiReferences = [...new Set(
      [...sourceText.matchAll(/["'](\/api\/[^"'?\s]+)["']/g)].map((match) => match[1])
    )].slice(0, 30);
    const supabaseTables = [...new Set(
      [...sourceText.matchAll(/\.from\s*\(\s*["']([A-Za-z0-9_]+)["']/g)].map((match) => match[1])
    )].slice(0, 40);
    const routeMethods = relativePath.endsWith("/route.ts") || relativePath.endsWith("/route.js")
      ? [...new Set([...sourceText.matchAll(/\bexport\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE)\b|\bexport\s+const\s+(GET|POST|PUT|PATCH|DELETE)\s*=/g)]
          .map((match) => match[1] || match[2]))]
      : [];

    const role = relativePath.includes("/api/") && /\/route\.[jt]s$/.test(relativePath)
      ? "api-route"
      : /\/page\.[jt]sx?$/.test(relativePath)
        ? "page"
        : relativePath.startsWith("src/components/")
          ? "component"
          : relativePath.startsWith("src/lib/")
            ? "library"
            : relativePath.startsWith("src/")
              ? "application-source"
              : "project-config";

    fileNodes.push({
      path: relativePath,
      role,
      routePath: getRoutePath(relativePath),
      imports: [...new Set(imports)],
      importedBy: [],
      exports,
      apiReferences,
      supabaseTables,
      routeMethods
    });
  }
}

const nodeByPath = new Map(fileNodes.map((node) => [node.path, node]));
for (const node of fileNodes) {
  for (const importedPath of node.imports) {
    const importedNode = nodeByPath.get(importedPath);
    if (importedNode && importedNode.importedBy.length < 30) importedNode.importedBy.push(node.path);
  }
}
const routeLookup = new Map(
  fileNodes.filter((node) => node.role === "api-route" && node.routePath)
    .map((node) => [node.routePath, node.path])
);
for (const node of fileNodes) {
  node.apiRouteFiles = [...new Set(node.apiReferences.map((route) => routeLookup.get(route)).filter(Boolean))];
}

const architectureEdges = fileNodes.flatMap((node) =>
  node.imports.map((target) => ({ from: node.path, to: target, type: "imports" }))
);
const apiEdges = fileNodes.flatMap((node) =>
  (node.apiRouteFiles || []).map((target) => ({ from: node.path, to: target, type: "calls-api" }))
);

const payload = {
  version: 4,
  generatedAt: new Date().toISOString(),
  summary: {
    scannedFiles: sortedFiles.length,
    searchableDocuments: documents.length,
    sourceCodeChunks: sourceCodeChunks.length,
    architectureFiles: fileNodes.length,
    importEdges: architectureEdges.length,
    apiCallEdges: apiEdges.length,
    apiRoutes: fileNodes.filter((node) => node.role === "api-route").length,
    skippedSensitiveChunks,
    skippedDataWriteChunks
  },
  architecture: {
    files: fileNodes,
    edges: [...architectureEdges, ...apiEdges]
  },
  documents,
  sourceCodeChunks
};

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, JSON.stringify(payload) + "\n", "utf8");
process.stdout.write(
  "Repository index generated: " + sortedFiles.length + " files, " +
  documents.length + " searchable documents, " + sourceCodeChunks.length +
  " source chunks; architecture: " + fileNodes.length + " files, " +
  architectureEdges.length + " import edges, " + apiEdges.length +
  " API links, " + payload.summary.apiRoutes + " API routes. Sensitive chunks skipped: " +
  skippedSensitiveChunks + "; SQL data-write chunks skipped: " + skippedDataWriteChunks + ".\n"
);
