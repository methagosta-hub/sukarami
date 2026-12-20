import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export type LetterPdfOptions = {
  html: string;
  baseUrl: string;
  orientation: "portrait" | "landscape";
  fitOnePage: boolean;
};

const MAX_PDF_BYTES = 15 * 1024 * 1024;

function resolveLocalChromium(): string | null {
  const configured = process.env.PDF_CHROMIUM_PATH?.trim();
  if (configured && existsSync(configured)) return configured;

  if (process.platform === "win32") {
    const candidates = [
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
      "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    ];
    return candidates.find((candidate) => existsSync(candidate)) ?? null;
  }

  return configured && existsSync(configured) ? configured : null;
}

// Liberation Serif 2.1.5, SIL OFL 1.1; assets provisioned at build time.
function licensedFontStyles() {
  const faces = [
    ["Regular", "400", "normal"], ["Bold", "700", "normal"],
    ["Italic", "400", "italic"], ["BoldItalic", "700", "italic"],
  ];
  return faces.map(([name, weight, style]) => {
    const path = join(process.cwd(), "public", "fonts", "liberation-serif", "LiberationSerif-" + name + ".ttf");
    if (!existsSync(path)) throw new Error("Liberation Serif belum tersedia: " + name);
    const data = readFileSync(path);
    return "@font-face{font-family:'BJ Liberation Serif';src:url(data:font/ttf;base64," +
      data.toString("base64") + ") format('truetype');font-weight:" + weight + ";font-style:" + style + ";}";
  }).join("");
}

function addBaseAndPrintStyles(html: string, baseUrl: string, orientation: "portrait" | "landscape") {
  const safeBaseUrl = baseUrl.replaceAll("&", "&amp;").replaceAll('"', "&quot;");
  const baseTag = '<base href="' + safeBaseUrl.replace(/\/?$/, "/") + '">';
  const printStyles = [
    "<style>",
    "@page{size:A4 " + orientation + ";margin:0}",
    "html{-webkit-print-color-adjust:exact;print-color-adjust:exact}",
    "body{-webkit-print-color-adjust:exact;print-color-adjust:exact}",
    "img{max-width:100%;}",
    "</style>",
  ].join("");

  let output = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, "")
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe\s*>/gi, "")
    .replace(/<object\b[^>]*>[\s\S]*?<\/object\s*>/gi, "")
    .replace(/<embed\b[^>]*\/?>/gi, "")
    .replace(/<meta\b[^>]*http-equiv\s*=\s*["']?refresh["']?[^>]*>/gi, "")
    .replace(/\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");

  if (/<head\b[^>]*>/i.test(output)) {
    output = output.replace(/<head\b[^>]*>/i, (head) => head + baseTag + printStyles);
  } else {
    output = "<!doctype html><html><head><meta charset=\"utf-8\">" + baseTag + printStyles +
      "</head><body>" + output + "</body></html>";
  }

  output = output.replace(/<body\b([^>]*)>/i, (_match, attributes: string) => {
    const cleanAttributes = String(attributes).replace(/\s+data-letter-pdf=(["'])[^"']*\1/i, "");
    return '<body' + cleanAttributes + ' data-letter-pdf="true">';
  });

  return output;
}

export async function renderLetterPdf(options: LetterPdfOptions): Promise<Buffer> {
  const fontStyles = licensedFontStyles();
  const localExecutable = resolveLocalChromium();
  const isServerlessLinux = process.platform === "linux" && !localExecutable;

  const executablePath = isServerlessLinux
    ? await chromium.executablePath()
    : localExecutable;

  if (!executablePath) {
    throw new Error(
      "Browser PDF belum tersedia. Atur PDF_CHROMIUM_PATH ke lokasi Chrome/Edge untuk pengembangan lokal.",
    );
  }

  const browser = await puppeteer.launch({
    args: isServerlessLinux
      ? chromium.args
      : ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
    executablePath,
    headless: true,
  });

  try {
    const page = await browser.newPage();
    await page.setJavaScriptEnabled(false);
    await page.setViewport({ width: 1280, height: 1600, deviceScaleFactor: 1 });
    page.setDefaultNavigationTimeout(25_000);
    page.setDefaultTimeout(25_000);

    const allowedOrigin = new URL(options.baseUrl).origin;
    const allowedExternalHosts = new Set(["cdn.sanity.io"]);

    await page.setRequestInterception(true);
    page.on("request", (request) => {
      const requestUrl = request.url();

      if (requestUrl.startsWith("data:") || requestUrl.startsWith("blob:") || requestUrl.startsWith("about:")) {
        void request.continue();
        return;
      }

      try {
        const parsed = new URL(requestUrl);
        if (parsed.origin === allowedOrigin || allowedExternalHosts.has(parsed.hostname)) {
          void request.continue();
        } else {
          void request.abort("blockedbyclient");
        }
      } catch {
        void request.abort("blockedbyclient");
      }
    });

    const html = addBaseAndPrintStyles(options.html, options.baseUrl, options.orientation);
    await page.setContent(html, { waitUntil: "load", timeout: 25_000 });
    await page.evaluate((css) => {
      const style = document.createElement("style");
      style.textContent = css;
      document.head.appendChild(style);
      for (const element of document.querySelectorAll<HTMLElement>("body, body *")) {
        if (element instanceof HTMLElement) element.style.setProperty("font-family", "'BJ Liberation Serif'", "important");
      }
    }, fontStyles);
    await page.evaluate(async () => {
      for (const style of ["normal", "italic"]) {
        for (const weight of [400, 700]) {
          const faces = await document.fonts.load(style + " " + weight + " 12pt 'BJ Liberation Serif'");
          if (!faces.length || faces.some(face => face.status !== "loaded")) {
            throw new Error("Liberation Serif gagal dimuat; PDF tidak dibuat dengan font pengganti.");
          }
        }
      }
      await document.fonts.ready;
    });

    const brokenLogo = await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(
        Array.from(document.images).map((image) => {
          if (image.complete) return Promise.resolve();
          return new Promise<void>((resolve) => {
            image.addEventListener("load", () => resolve(), { once: true });
            image.addEventListener("error", () => resolve(), { once: true });
          });
        }),
      );
      const logo = document.querySelector<HTMLImageElement>(".letterhead-logo,header img");
      return logo && (!logo.complete || logo.naturalWidth === 0)
        ? logo.currentSrc || logo.src
        : null;
    });
    if (brokenLogo) {
      throw new Error("Logo surat gagal dimuat saat membuat PDF. Periksa akses aset: " + brokenLogo);
    }

    if (options.fitOnePage) {
      await page.evaluate((orientation) => {
        const sheet = document.querySelector<HTMLElement>(".letter-page");
        const content = document.querySelector<HTMLElement>(".letter-sheet-content");
        if (!sheet || !content) return;

        sheet.style.minHeight = "0";
        sheet.style.padding = "0";
        sheet.style.maxWidth = "none";
        sheet.style.margin = "0";
        sheet.style.width = (orientation === "portrait" ? 210 : 297) - 32 + "mm";

        // Fit to the actual printable area: 14 mm top + 17 mm bottom margins.
        // Keep a 1% safety reserve so Chromium cannot spill the footer onto page two.
        const availableHeightMm = (orientation === "portrait" ? 297 : 210) - 31;
        const availableHeight = availableHeightMm * 96 / 25.4;
        const naturalHeight = Math.max(
          content.getBoundingClientRect().height,
          content.scrollHeight,
          1,
        );
        const scale = Math.min(1, (availableHeight * 0.99) / naturalHeight);

        if (scale < 0.995) sheet.style.zoom = String(Number(scale.toFixed(3)));
      }, options.orientation);
    }

    await page.emulateMediaType("print");
    const pdf = Buffer.from(await page.pdf({
      format: "A4",
      landscape: options.orientation === "landscape",
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: false,
      margin: { top: "0mm", right: "0mm", bottom: "0mm", left: "0mm" },
    }));

    if (pdf.length === 0 || pdf.length > MAX_PDF_BYTES) {
      throw new Error("Ukuran PDF tidak valid atau melebihi batas 15 MB.");
    }

    return pdf;
  } finally {
    await browser.close();
  }
}
