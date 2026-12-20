export type LetterPrintOrientation = "portrait" | "landscape";

export type LetterPrintOptions = {
  html: string;
  title: string;
  fitOnePage: boolean;
  orientation: LetterPrintOrientation;
  baseUrl?: string;
  onStarted?: () => void;
  onError?: (error: Error) => void;
};

/**
 * Shared PDF/print pipeline for both the template preview and the
 * transaction preview. It deliberately uses the same A4 scaling logic.
 * Call synchronously from a user gesture so the browser allows the popup.
 */
export function printLetterDocument(options: LetterPrintOptions): void {
  const { html, title, fitOnePage, orientation, onStarted, onError } = options;
  const baseUrl = (options.baseUrl ?? window.location.origin).replace(/\/?$/, "/");
  const safeTitle = title.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;");

  let printDocument = html.replace("<head>", '<head><base href="' + baseUrl + '">');
  printDocument = printDocument.replace(/<title>[\s\S]*?<\/title>/i, "<title>" + safeTitle + "</title>");

  const blobUrl = URL.createObjectURL(new Blob([printDocument], { type: "text/html;charset=utf-8" }));
  const printWindow = window.open(blobUrl, "_blank");

  if (!printWindow) {
    URL.revokeObjectURL(blobUrl);
    throw new Error("Jendela ekspor diblokir browser. Izinkan pop-up untuk dashboard, lalu ulangi.");
  }

  let started = false;
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if (!printWindow.closed) printWindow.close();
    URL.revokeObjectURL(blobUrl);
  };

  const startPrint = async () => {
    if (started || printWindow.closed) return;
    started = true;
    try {
      await printWindow.document.fonts.ready.catch(() => undefined);

      const page = printWindow.document.querySelector<HTMLElement>(".letter-page");
      const contentBlock = printWindow.document.querySelector<HTMLElement>(".letter-sheet-content");

      if (page && contentBlock && fitOnePage) {
        page.style.minHeight = "0";
        page.style.padding = "0";
        page.style.maxWidth = "none";
        page.style.margin = "0";

        // Same printable A4 dimensions and vertical fit calculation used by
        // the original template PDF exporter. Do not widen the page after zoom.
        const printableWidthMm = (orientation === "portrait" ? 210 : 297) - 32;
        page.style.width = printableWidthMm + "mm";
        const availableHeightMm = (orientation === "portrait" ? 297 : 210) - 31;
        const availableHeight = availableHeightMm * 96 / 25.4;
        const naturalHeight = Math.max(
          contentBlock.getBoundingClientRect().height,
          contentBlock.scrollHeight,
          1,
        );
        const scale = Math.min(1, (availableHeight * 0.99) / naturalHeight);

        if (scale < 0.995) {
          page.style.zoom = String(Number(scale.toFixed(3)));
        }
      }

      await new Promise<void>((resolve) => printWindow.requestAnimationFrame(() => resolve()));
      if (!printWindow.closed) {
        printWindow.focus();
        printWindow.print();
        onStarted?.();
      }
    } catch (cause) {
      const error = cause instanceof Error ? cause : new Error("PDF belum dapat disiapkan.");
      onError?.(error);
      cleanup();
    }
  };

  printWindow.onload = () => window.setTimeout(() => void startPrint(), 250);
  printWindow.onafterprint = cleanup;
  printWindow.addEventListener("pagehide", cleanup, { once: true });
  window.setTimeout(() => void startPrint(), 1200);
}
