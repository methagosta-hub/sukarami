/** Bind the office address in generated Hybrid draft headers, including legacy headers. */
export function bindDraftOfficeAddress(html: string, address: string): string {
  const escaped = address.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
  const token = "{{alamat_kantor_desa}}";
  const marker = /(<(span|small)\b[^>]*\bdata-field-key\s*=\s*["']alamat_kantor_desa["'][^>]*>)[\s\S]*?<\/\2\s*>/gi;
  return html.replace(/(<section\b[^>]*\bdata-block-id\s*=[^>]*>\s*<header\b[^>]*>)([\s\S]*?)(<\/header>)/gi,
    (_, opening: string, body: string, closing: string) => {
      // A manually configured address is literal template content, not a system field.
      if (/<small\b[^>]*\bdata-office-address-source\s*=\s*["']manual["'][^>]*>/i.test(body)) {
        return opening + body + closing;
      }
      if (!address.trim()) return opening + body + closing;
      let bound = false;
      let header = body.replace(marker, (_match, tag: string, element: string) => {
        bound = true;
        return tag + escaped + `</${element}>`;
      });
      if (header.includes(token)) {
        bound = true;
        // Mark legacy token slots so subsequent edits can update them too.
        header = header.replaceAll(token, () => `<span data-field-key="alamat_kantor_desa">${escaped}</span>`);
      }
      if (!bound) {
        // Preserve the legacy trailing small element only when it is empty.
        header = header.replace(/(<small\b[^>]*>)(?:\s|&nbsp;|<br\s*\/?>)*<\/small>(?=\s*<\/div>\s*$)/i,
          (_match, tag: string) => {
            bound = true;
            return tag.slice(0, -1) + ` data-field-key="alamat_kantor_desa">${escaped}</small>`;
          });
      }
      if (!bound && address.trim()) {
        const slot = `<small data-field-key="alamat_kantor_desa" style="display:block">${escaped}</small>`;
        // Prefer the existing trailing text container; otherwise append to the header.
        header = /<\/div>\s*$/i.test(header)
          ? header.replace(/<\/div>(\s*)$/i, (_match, whitespace: string) => slot + "</div>" + whitespace)
          : header + slot;
      }
      return opening + header + closing;
    }).replaceAll(token, () => escaped);
}
