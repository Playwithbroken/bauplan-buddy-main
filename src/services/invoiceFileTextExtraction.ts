import { normalizePdfTextItems, type PdfTextItem } from "@/domain/tenderPdfText";
import { parseStructuredInvoice, type StructuredInvoiceFields } from "@/services/invoiceStructuredXml";
import { createLocalDocumentOcr } from './localDocumentOcr';

export type InvoiceTextSource = "structured-xml" | "pdf-text" | "ocr" | "hybrid";

export type InvoiceFileTextExtraction = {
  text: string;
  confidence: number;
  source: InvoiceTextSource;
  pageCount: number;
  warnings: string[];
  structured?: StructuredInvoiceFields;
};

const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_PDF_PAGES = 20;
const MIN_USEFUL_TEXT_LENGTH = 80;

const validateFile = (file: File) => {
  const name = file.name.toLowerCase();
  const supportedImage = ["image/png", "image/jpeg", "image/tiff"].includes(file.type) || /\.(png|jpe?g|tiff?)$/.test(name);
  const supported = supportedImage || file.type === "application/pdf" || name.endsWith(".pdf") ||
    ["application/xml", "text/xml"].includes(file.type) || name.endsWith(".xml");
  if (!supported) throw new Error("Unterstützt werden XML-, PDF-, PNG-, JPG- und TIFF-Rechnungen.");
  if (file.size <= 0 || file.size > MAX_FILE_BYTES) throw new Error("Die Rechnungsdatei muss zwischen 1 Byte und 20 MB groß sein.");
};

const recognizeImage = async (file: File) => {
  const worker = await createLocalDocumentOcr();
  try {
    const result = await worker.recognize(file);
    const text = result.data.text.trim();
    if (!text) throw new Error("Auf dem Rechnungsbild wurde kein Text erkannt.");
    return {
      text,
      confidence: Math.max(0, Math.min(1, result.data.confidence / 100)),
    };
  } finally {
    await worker.terminate();
  }
};

const canvasFile = (canvas: HTMLCanvasElement, fileName: string) => new Promise<File>((resolve, reject) => {
  canvas.toBlob((blob) => blob
    ? resolve(new File([blob], fileName, { type: "image/png" }))
    : reject(new Error("PDF-Seite konnte nicht für OCR vorbereitet werden.")), "image/png");
});

export async function extractInvoiceFileText(file: File): Promise<InvoiceFileTextExtraction> {
  validateFile(file);
  if (file.name.toLowerCase().endsWith(".xml") || ["application/xml", "text/xml"].includes(file.type)) {
    const xmlText = await file.text();
    const structured = parseStructuredInvoice(xmlText);
    return {
      text: xmlText,
      confidence: 1,
      source: "structured-xml",
      pageCount: 1,
      structured,
      warnings: ["Strukturierte E-Rechnung gelesen. Inhalt und Pflichtfelder müssen vor der Buchung validiert werden."],
    };
  }
  if (!file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf") {
    const recognized = await recognizeImage(file);
    return { ...recognized, source: "ocr", pageCount: 1, warnings: ["OCR-Ergebnis muss vor der Übernahme vollständig geprüft werden."] };
  }

  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.mjs", import.meta.url).toString();
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), useWorkerFetch: false }).promise;
  if (pdf.numPages > MAX_PDF_PAGES) throw new Error(`Rechnungen mit mehr als ${MAX_PDF_PAGES} Seiten müssen aufgeteilt werden.`);

  const pageTexts: string[] = [];
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    pageTexts.push(normalizePdfTextItems(content.items as PdfTextItem[]));
  }
  const embeddedText = pageTexts.join("\n\n").trim();
  if (embeddedText.length >= MIN_USEFUL_TEXT_LENGTH) {
    return { text: embeddedText, confidence: 1, source: "pdf-text", pageCount: pdf.numPages, warnings: [] };
  }

  const recognizedPages: Array<{ text: string; confidence: number }> = [];
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const natural = page.getViewport({ scale: 2 });
    const reduction = Math.min(1, 2600 / Math.max(natural.width, natural.height));
    const viewport = page.getViewport({ scale: 2 * reduction });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("OCR-Zeichenfläche ist nicht verfügbar.");
    await page.render({ canvas, canvasContext: context, viewport }).promise;
    recognizedPages.push(await recognizeImage(await canvasFile(canvas, `${file.name}-seite-${pageNumber}.png`)));
  }
  const ocrText = recognizedPages.map((page) => page.text).join("\n\n").trim();
  const confidence = recognizedPages.reduce((sum, page) => sum + page.confidence, 0) / Math.max(1, recognizedPages.length);
  return {
    text: [embeddedText, ocrText].filter(Boolean).join("\n\n"),
    confidence,
    source: embeddedText ? "hybrid" : "ocr",
    pageCount: pdf.numPages,
    warnings: ["Gescannte PDF per OCR erkannt. Alle Pflichtfelder und Beträge müssen am Originalbeleg geprüft werden."],
  };
}
