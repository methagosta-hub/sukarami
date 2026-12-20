export const LETTER_UNIFORM_TYPOGRAPHY_CSS = `
@font-face{font-family:'Liberation Serif';src:url('/fonts/liberation-serif/LiberationSerif-Regular.ttf') format('truetype');font-weight:400;font-style:normal;}@font-face{font-family:'Liberation Serif';src:url('/fonts/liberation-serif/LiberationSerif-Bold.ttf') format('truetype');font-weight:700;font-style:normal;}@font-face{font-family:'Liberation Serif';src:url('/fonts/liberation-serif/LiberationSerif-Italic.ttf') format('truetype');font-weight:400;font-style:italic;}@font-face{font-family:'Liberation Serif';src:url('/fonts/liberation-serif/LiberationSerif-BoldItalic.ttf') format('truetype');font-weight:700;font-style:italic;}
.letter-heading,.letter-heading *,.letter-code,.letter-code *,.letter-meta,.letter-meta *,.legal-document-meta,.legal-document-meta *,.letter-body,.letter-body *,.signature,.signature * {
  font-family:'Liberation Serif','Times New Roman',serif!important;
  font-size:12pt!important;
  line-height:1.2!important;
}
.letter-heading { margin:3mm 0 1.5mm!important; }
.letter-heading h1 { text-transform:none!important; }
.letter-eyebrow,.letter-meta label,.legal-document-meta span,.letter-code label { font-weight:500!important; text-transform:none!important; }
.letter-heading h1,.letter-code strong,.legal-document-meta strong,.signature strong { font-weight:600!important; }
.letter-code { padding:2mm 2.5mm!important; }
.letter-code strong { margin-top:.5mm!important; }
.letter-meta { gap:1.5mm 4mm!important; margin-bottom:4mm!important; padding:2.5mm 3mm!important; }
.letter-meta div { gap:1.5mm!important; }
.legal-document-meta { margin-bottom:4mm!important; padding-bottom:2mm!important; }
.letter-document-info {
  display:grid!important; grid-template-columns:minmax(0,1fr) 29mm!important; gap:3mm!important;
  align-items:center!important; margin:5mm 0 4mm!important; padding:0!important;
  border:0!important; border-radius:0!important; background:transparent!important;
}
.letter-document-lines { display:grid!important; gap:.5mm!important; min-width:0!important; }
.letter-document-row {
  display:grid!important; grid-template-columns:18mm 3mm minmax(0,1fr)!important; gap:1mm!important;
  align-items:baseline!important; min-height:4.1mm!important; font-size:12pt!important; line-height:1.12!important;
}
.letter-document-row span { color:#333!important; font-weight:400!important; text-transform:none!important; }
.letter-document-row b { font-weight:400!important; text-align:center!important; }
.letter-document-row strong { min-width:0!important; color:#111!important; font-weight:650!important; overflow-wrap:anywhere!important; }
.letter-document-row strong.is-regular { font-weight:400!important; }
.letter-verification {
  display:flex!important; min-height:26mm!important; align-items:center!important; justify-content:center!important;
  flex-direction:column!important; gap:0!important; border:0!important; padding:0!important; margin:0!important;
}
.letter-verification-slot { display:flex!important; width:24mm!important; height:24mm!important; align-items:center!important; justify-content:center!important; }
.letter-verification-slot img { display:block!important; width:24mm!important; height:24mm!important; object-fit:contain!important; border:0!important; outline:0!important; box-shadow:none!important; padding:0!important; }
.letter-verification small { display:none!important; }
.letter-verification-placeholder {
  display:flex!important; width:24mm!important; height:24mm!important; align-items:center!important; justify-content:center!important;
  padding:0!important; border:0!important; color:#666!important; font-size:6.5pt!important;
  line-height:1.15!important; text-align:center!important;
}
.letter-body p { margin:0 0 3pt!important; }
.identity-table { margin:1.5mm 0 3mm!important; }
.identity-table th,.identity-table td { padding:.7mm 1mm!important; }
.signature { margin:7mm 0 0 auto!important; }
.signature-place { margin-bottom:1mm!important; }
.signature-space { height:16mm!important; }
.letter-sheet-content {
  display:flex!important;
  flex-direction:column!important;
  min-height:265mm!important;
}
.letter-sheet-content.is-landscape { min-height:178mm!important; }
.letter-body { flex:0 0 auto!important; }
.signature { flex:0 0 auto!important; }
.letter-footer,.letter-footer * {
  font-family:'Liberation Serif','Times New Roman',serif!important;
  font-size:7pt!important;
  line-height:1.1!important;
}
.letter-footer {
  flex-shrink:0!important;
  margin-top:auto!important;
  padding-top:1.5mm!important;
}
@media print {
  /* Sisakan toleransi agar footer tidak terfragmentasi ke halaman kedua. */
  .letter-sheet-content { min-height:263mm!important; }
  .letter-sheet-content.is-landscape { min-height:177mm!important; }
}
body[data-letter-pdf="true"] .letter-sheet-content { min-height:263mm!important; }
body[data-letter-pdf="true"] .letter-sheet-content.is-landscape { min-height:177mm!important; }
@media screen and (max-width:560px) {
  .letter-document-info { grid-template-columns:minmax(0,1fr) 25mm!important; gap:2mm!important; padding:0!important; }
  .letter-document-row { grid-template-columns:16mm 3mm minmax(0,1fr)!important; font-size:11pt!important; }
  .letter-verification { min-height:23mm!important; padding:0!important; border:0!important; }
  .letter-verification-slot,.letter-verification-slot img,.letter-verification-placeholder { width:21mm!important; height:21mm!important; }
}
`.trim();

function plainText(value: string) {
  return value.replace(/<[^>]*>/g, " ").replace(/&nbsp;/gi, " ").replace(/\s+/g, " ").trim();
}

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

function titleCase(value: string) {
  const abbreviations = new Set([
    "KK", "KTP", "NIK", "NIP", "RT", "RW", "BPD", "PDF", "QR",
    "WNI", "WNA", "PBB", "PKK", "UMKM", "BPJS", "ASN", "PNS",
    "SD", "SMP", "SMA", "SMK", "PAUD", "TK",
  ]);
  return value.replace(/\p{L}[\p{L}\p{M}]*/gu, (word) => {
    const upper = word.toLocaleUpperCase("id-ID");
    if (abbreviations.has(upper)) return upper;
    const lower = word.toLocaleLowerCase("id-ID");
    return lower.replace(/^\p{L}/u, (first) => first.toLocaleUpperCase("id-ID"));
  });
}

function metadataRow(label: string, value: string, bold = true) {
  return "<div class='letter-document-row'><span>" + label + "</span><b>:</b><strong" +
    (bold ? "" : " class='is-regular'") + ">" + value + "</strong></div>";
}

/**
 * Menerapkan susunan metadata ringkas dan QR pada template baru maupun
 * HTML template lama yang masih memakai letter-code dan letter-meta.
 */
export function applyLetterVerificationLayout(html: string, qrMarkup: string) {
  const qr = qrMarkup || '<div class="letter-verification-placeholder">QR dibuat saat surat disimpan</div>';
  if (/class=["'][^"']*letter-document-info/i.test(html)) {
    return html
      .replace(/\{\{qr_verifikasi\}\}/gi, qr)
      .replace(/(<aside\b[^>]*class=["'][^"']*letter-verification[^"']*["'][^>]*>)([\s\S]*?)(<\/aside>)/i, (_match, open: string, body: string, close: string) =>
        open + body.replace(/<small\b[^>]*>[\s\S]*?<\/small>/gi, "") + close)
      .replace(/<section\b[^>]*class=["'][^"']*letter-heading[^"']*["'][^>]*>[\s\S]*?<\/section>/i, "")
      .replace(/<section\b[^>]*class=["'][^"']*letter-meta[^"']*["'][^>]*>[\s\S]*?<\/section>/i, "")
      .replace(/<section\b[^>]*class=["'][^"']*legal-document-meta[^"']*["'][^>]*>[\s\S]*?<\/section>/i, "")
      .replace(/<div\b[^>]*class=["'][^"']*letter-code[^"']*["'][^>]*>[\s\S]*?<\/div>/i, "");
  }

  const legacyNumber = html.match(/<div\b[^>]*class=["'][^"']*letter-code[^"']*["'][^>]*>[\s\S]*?<strong\b[^>]*>([\s\S]*?)<\/strong>/i)?.[1] ?? "—";
  const rows: string[] = [metadataRow("Nomor", legacyNumber)];
  const standardMeta = html.match(/<section\b[^>]*class=["'][^"']*letter-meta[^"']*["'][^>]*>([\s\S]*?)<\/section>/i);
  const legalMeta = html.match(/<section\b[^>]*class=["'][^"']*legal-document-meta[^"']*["'][^>]*>([\s\S]*?)<\/section>/i);
  const fields = new Map<string, string>();

  if (standardMeta) {
    const pattern = /<div\b[^>]*>\s*<label\b[^>]*>([\s\S]*?)<\/label>\s*<strong\b[^>]*>([\s\S]*?)<\/strong>\s*<\/div>/gi;
    for (const match of standardMeta[1].matchAll(pattern)) {
      fields.set(plainText(match[1]).toLocaleLowerCase("id-ID"), match[2]);
    }
  }

  const perihal = fields.get("perihal");
  const lampiran = fields.get("lampiran");
  const sifat = fields.get("sifat");
  if (perihal) rows.push(metadataRow("Perihal", escapeHtml(titleCase(plainText(perihal)))));
  if (lampiran) rows.push(metadataRow("Lampiran", plainText(lampiran) === "-" ? "--" : lampiran, false));
  if (sifat && ["penting", "rahasia", "segera"].includes(plainText(sifat).toLocaleLowerCase("id-ID"))) {
    rows.push(metadataRow("Sifat", escapeHtml(titleCase(plainText(sifat)))));
  }
  if (legalMeta) {
    const year = legalMeta[1].match(/<strong\b[^>]*>([\s\S]*?)<\/strong>/i)?.[1];
    if (year) rows.push(metadataRow("Tahun penetapan", year));
  }

  const documentInfo = '<section class="letter-document-info"><div class="letter-document-lines">' +
    rows.join("") + '</div><aside class="letter-verification"><div class="letter-verification-slot">' +
    qr + '</div></aside></section>';

  let transformed = html;
  if (standardMeta) {
    transformed = transformed.replace(standardMeta[0], documentInfo);
  } else if (legalMeta) {
    transformed = transformed.replace(legalMeta[0], documentInfo);
  } else {
    const heading = transformed.match(/<section\b[^>]*class=["'][^"']*letter-heading[^"']*["'][^>]*>[\s\S]*?<\/section>/i);
    if (heading) transformed = transformed.replace(heading[0], documentInfo);
    else transformed = transformed.replace(/<main\b/i, documentInfo + "<main");
  }
  transformed = transformed.replace(/<section\b[^>]*class=["'][^"']*letter-heading[^"']*["'][^>]*>[\s\S]*?<\/section>/i, "");
  return transformed;
}

export function applyLetterUniformTypography(html: string) {
  const style = '<style id="bj-letter-uniform-typography">' + LETTER_UNIFORM_TYPOGRAPHY_CSS + '</style>';
  let normalizedHtml = html.replace(
    /<style id="bj-letter-uniform-typography">[\s\S]*?<\/style>/i,
    "",
  );
  const isLandscape = /@page\s*\{\s*size\s*:\s*A4\s+landscape/i.test(normalizedHtml);
  if (isLandscape) {
    normalizedHtml = normalizedHtml.replace(
      /class=["']letter-sheet-content["']/i,
      'class="letter-sheet-content is-landscape"',
    );
  }
  if (/<\/head\s*>/i.test(normalizedHtml)) {
    return normalizedHtml.replace(/<\/head\s*>/i, style + '</head>');
  }
  return style + normalizedHtml;
}


export const LETTER_PREVIEW_QR_MARKUP = '<img src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAKAAAACgCAYAAACLz2ctAAAAAklEQVR4AewaftIAAAYVSURBVO3BUWpkOxYAwUxR+99yTn8KYbh2UW69Hk6E/cEYlyzGuGgxxkWLMS5ajHHRiy+o3FRxUtlVnFR+quKkcqr4W1TeUfFE5aaK3WKMixZjXLQY46LFGBe9+KaK36DyDpUnFb9F5UnFE5V3VHxCxW9RebIY46LFGBctxrjoxZtU3lHxjoqdyqniiconVDxROVXsKk4q71DZVbxD5R0VP7UY46LFGBctxrhoMcZFL/4RKruKJyqnin9RxU7l/8FijIsWY1y0GOOiF/+Iiicqu4onKqeKJyo3VZxU/jWLMS5ajHHRYoyLFmNc9OJNFTepnCqeqOwqvkPlJpUnFZ9Q8bcsxrhoMcZFizEuevFNKjep7CpOKruKd6icKnYqp4qdyhOVU8VJZVdxUtlVPFG5aTHGRYsxLlqMcdFijItefKHiv07lVPFTKqeKk8onqOwqTipPVN5R8V+yGOOixRgXLca4aDHGRS++oHKq2Kk8qTipvKNip/JE5VTxROUTKp6onCpOKp+gsqv4DpVdxUnlScVuMcZFizEuWoxx0YsvVJxUfkrlVHGTyidUnFR2FSeVXcVJ5R0VP6XyHRU7lScVTxZjXLQY46LFGBctxrjoxRdUThW/QeU7Kv6WindU7FTeUXFS+YSKJyqfoHKq2C3GuGgxxkWLMS568SaVU8VO5UnFSeVJxTsq3qHyUxVPVE4Vp4qdyhOVJxWnir9lMcZFizEuWoxx0WKMi158kMqu4qSyUzlVnFR+quIdKqeKncqp4onKruIdFSeVJxU7lXdUnFR2FU8WY1y0GOOixRgX2R8cVH5LxROVJxXvUHlHxW9QeUfFSeVvqXiicqrYLca4aDHGRYsxLlqMcdGLb6r4DSqnipPKE5UnFU9UPkHlScVJ5YnKqeKnVN6h8qTiyWKMixZjXLQY46LFGBctxrhoMcZF9gcHlVPFTuUTKk4qTyreobKr+A6Vn6o4qewqTipPKp6onCr+SxZjXLQY46LFGBctxrjoxRcqnlQ8UXmicqp4h8qu4lSxUzlVPKl4R8VvUfkElU+oeLIY46LFGBctxrjoxTep7CpOKj9VcVL5BJV/UcUTlScVJ5VdxXdUPFH5qcUYFy3GuGgxxkWLMS6yPzionCp2KqeKncqpYqdyqvgtKruKd6icKn5K5Tsqdir/dRVPFmNctBjjosUYF9kf/ANUdhUnlScVO5XvqNipnCp2Kk8qvkNlV3FS2VW8Q+VJxROVU8VuMcZFizEuWoxx0WKMi158QeWmindU7FROKruK71DZVZxUfkrlOyo+QWVX8R0Vv2ExxkWLMS5ajHHRi2+q+A0qN6n8TRVPVE4qn1DxDpWfqniyGOOixRgXLca4aDHGRS/epPKOindU/IaKk8qpYqdyU8VJZafyKRW/YTHGRYsxLlqMcdFijIte/CNUdhUnlZsqfkrlHSqniicqu4qTykllV3FSeVKxW4xx0WKMixZjXPTi/1jFSeVJxUnlicqu4qTypOKJyhOVU8VO5VRxUtmpnCp+ajHGRYsxLlqMcdFijItevKnib6p4UrFTOVW8o+I3VPzXqDyp+ITFGBctxrhoMcZFL75J5SaVJxWfoHKqeKKyq3iHyqniicqu4qSyq/gOlZ3Kk4onizEuWoxx0WKMixZjXGR/MMYlizEuWoxx0WKMi/4HiizZhf08XyYAAAAASUVORK5CYII=" alt="Contoh QR verifikasi — bukan QR dokumen terbit" />';
