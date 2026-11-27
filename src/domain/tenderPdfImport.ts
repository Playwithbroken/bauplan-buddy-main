import {
  normalizePdfTextItems,
  type PdfTextItem,
} from "@/domain/tenderPdfText";

export type TenderPdfExtractionResult = {
  text: string;
  pages: { pageNumber: number; text: string }[];
  pageCount: number;
  warnings: string[];
};

export async function loadTenderPdf(file: Blob) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/legacy/build/pdf.worker.mjs",
    import.meta.url,
  ).toString();

  const data = new Uint8Array(await file.arrayBuffer());
  return pdfjs.getDocument({
    data,
    useWorkerFetch: false,
  });
}

export async function extractTenderTextFromPdfFile(
  file: File,
  options: { maxPages?: number } = {},
): Promise<TenderPdfExtractionResult> {
  const loadingTask = await loadTenderPdf(file);
  try {
    const pdf = await loadingTask.promise;
    const pages: TenderPdfExtractionResult['pages'] = [];
    const pagesToRead = options.maxPages === undefined ? pdf.numPages : Math.min(pdf.numPages, Math.max(1, Math.floor(options.maxPages)));
    for (let pageNumber = 1; pageNumber <= pagesToRead; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const { items } = await page.getTextContent();
      pages.push({ pageNumber, text: normalizePdfTextItems(items as PdfTextItem[]) });
    }
    const text = pages.map(page => page.text).filter(page => page.trim()).join("\n\n").trim();
    return {
      text, pages, pageCount: pdf.numPages,
      warnings: [
        ...(text ? [] : ["Aus dem PDF wurde kein Text erkannt. Das Dokument ist vermutlich gescannt oder geschützt."]),
        ...(pagesToRead < pdf.numPages ? [`Die Textanalyse wurde auf ${pagesToRead} von ${pdf.numPages} Seiten begrenzt.`] : []),
      ],
    };
  } finally {
    await loadingTask.destroy();
  }
}
