import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { invoiceProjectReferences, type InvoiceExtraction } from './documentInboxExtraction';

export const MAX_PDF_PAGES = 20;
export const MAX_OCR_PDF_PAGES = 10;
export const MIN_USEFUL_PDF_TEXT_LENGTH = 80;

export type DocumentTextSource = 'PDF_TEXT' | 'OCR';
export type DocumentTextResult = { text: string; confidence: number; source: DocumentTextSource; pageCount: number };
type ImageRecognizer = (content: Buffer) => Promise<{ text: string; confidence: number }>;

const nodeRequire = createRequire(__filename);
const standardFontDataUrl = `${dirname(nodeRequire.resolve('pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf')).replace(/\\/g, '/')}/`;

const clampConfidence = (value: number) => Math.max(0, Math.min(1, value));
const parseAmount = (value?: string) => {
  if (!value) return undefined;
  const compact = value.replace(/[\s€]/g, '');
  const normalized = compact.includes(',')
    ? compact.replace(/\./g, '').replace(',', '.')
    : compact;
  const amount = Number(normalized);
  return Number.isFinite(amount) ? amount : undefined;
};

const normalizeDate = (value?: string) => {
  if (!value) return undefined;
  const match = /^(\d{1,4})[.\/-](\d{1,2})[.\/-](\d{1,4})$/.exec(value.trim());
  if (!match) return undefined;
  const isoFirst = match[1].length === 4;
  const yearValue = isoFirst ? match[1] : match[3];
  const year = yearValue.length === 2 ? `20${yearValue}` : yearValue;
  const month = (isoFirst ? match[2] : match[2]).padStart(2, '0');
  const day = (isoFirst ? match[3] : match[1]).padStart(2, '0');
  const normalized = `${year}-${month}-${day}`;
  const date = new Date(`${normalized}T00:00:00.000Z`);
  return Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== normalized ? undefined : normalized;
};

const firstCapture = (text: string, patterns: RegExp[]) => {
  for (const pattern of patterns) {
    const value = pattern.exec(text)?.[1]?.trim();
    if (value) return value;
  }
  return undefined;
};

const uniqueCaptures = (text: string, pattern: RegExp) => Array.from(
  new Set(Array.from(text.matchAll(pattern), (match) => match[1]?.trim()).filter((value): value is string => Boolean(value))),
);

const positionPattern = /^(?:([0-9]{1,4})\s+)?(.{3,}?)\s+([0-9]+(?:[.,][0-9]+)?)\s+(Stk?\.?|Stück|Std\.?|h|m|m2|m²|m3|m³|kg|t)\s+([0-9.]+(?:,[0-9]{1,4})?|[0-9]+(?:\.[0-9]{1,4})?)\s+([0-9.]+(?:,[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)(?:\s*(?:EUR|€))?$/i;
const projectLabel = '(?:ihre? +)?(?:bauvorhaben|bauprojekt|projekt|b\\.?[ ]*v\\.?)';
const projectNumberLabel = projectLabel + '(?:[ ]*[-–—]?[ ]*)(?:nummer|nr\\.?)';
const labelledProject = new RegExp(`^[ ]*(?:${projectNumberLabel}|${projectLabel})[ ]*(?::|[ ]+[-–—])[ ]*([^\\n]{1,160})$`, 'i');
const labelledProjectNumber = new RegExp(`^[ ]*${projectNumberLabel}[ ]+([^\\n]{1,160})$`, 'i');

export const extractInvoiceFromText = (textInput: string, source: DocumentTextSource, sourceConfidence: number): InvoiceExtraction | null => {
  const text = textInput.replace(/\r/g, '').replace(/[\t\u00a0]+/g, ' ').replace(/ {2,}/g, ' ').trim();
  if (!/(?:rechnung|invoice|gutschrift|invoice\s*no\.?|rechnungsnummer|rechnungsnr\.?)/i.test(text)) return null;

  const invoiceNumber = firstCapture(text, [
    /(?:rechnungs(?:nummer|nr\.?|\s*nr\.?)|rechnung\s*nr\.?|invoice\s*(?:number|no\.?))\s*[:#-]?\s*([A-Z0-9][A-Z0-9/._-]{1,39})/i,
    /\b((?:RE|RG|INV)[-_/][A-Z0-9][A-Z0-9/._-]{1,35})\b/i,
  ]);
  const invoiceDate = normalizeDate(firstCapture(text, [/(?:rechnungsdatum|datum|invoice\s*date)\s*:?\s*(\d{1,4}[.\/-]\d{1,2}[.\/-]\d{1,4})/i]));
  const dueDate = normalizeDate(firstCapture(text, [/(?:fällig(?:keitsdatum)?|zahlbar\s+bis|due\s*date)\s*:?\s*(\d{1,4}[.\/-]\d{1,2}[.\/-]\d{1,4})/i]));
  const supplierName = firstCapture(text, [
    /(?:lieferant|rechnungsteller|vendor)\s*:\s*([^\n]{3,120})/i,
    /^([^\n]{3,120}\b(?:GmbH(?:\s*&\s*Co\.\s*KG)?|AG|KG|UG(?:\s*\(haftungsbeschränkt\))?|e\.K\.))\s*$/im,
  ]);
  const currency = /(?:\bEUR\b|€)/i.test(text) ? 'EUR' : firstCapture(text, [/(?:währung|currency)\s*:?\s*([A-Z]{3})/i]);
  const netAmount = parseAmount(firstCapture(text, [/(?:nettobetrag|netto(?:summe)?|subtotal)\s*:?\s*(?:EUR|€)?\s*([0-9][0-9., ]*)/i]));
  const grossAmount = parseAmount(firstCapture(text, [/(?:gesamtbetrag|bruttobetrag|rechnungsbetrag|zahlbetrag|grand\s*total)\s*:?\s*(?:EUR|€)?\s*([0-9][0-9., ]*)/i]));
  const taxMatch = /(?:mwst\.?|umsatzsteuer|ust\.?|vat)\s*(?:\()?\s*([0-9]{1,2}(?:[.,][0-9]+)?)\s*%[^\n0-9]*(?:EUR|€)?\s*([0-9][0-9., ]*)/i.exec(text)
    ?? /([0-9]{1,2}(?:[.,][0-9]+)?)\s*%\s*(?:mwst\.?|umsatzsteuer|ust\.?|vat)[^\n0-9]*(?:EUR|€)?\s*([0-9][0-9., ]*)/i.exec(text);
  const taxRate = parseAmount(taxMatch?.[1]);
  const taxAmount = parseAmount(taxMatch?.[2]);
  const orderReferences = uniqueCaptures(text, /(?:bestell(?:nummer|nr\.?)|bestellung|auftragsnummer|order\s*(?:number|no\.?))\s*[:#-]?\s*([A-Z0-9][A-Z0-9/._-]{1,39})/gi);
  const projectReferences = invoiceProjectReferences(text.split('\n').map(line =>
    labelledProject.exec(line)?.[1] ?? labelledProjectNumber.exec(line)?.[1]));
  const positions = text.split('\n').map((line, index) => {
    const match = positionPattern.exec(line.trim());
    if (!match) return null;
    const quantity = parseAmount(match[3]);
    const unitPrice = parseAmount(match[5]);
    const net = parseAmount(match[6]);
    if (!quantity || quantity <= 0 || unitPrice === undefined || net === undefined || net <= 0) return null;
    if (Math.abs(quantity * unitPrice - net) > Math.max(0.03, net * 0.01)) return null;
    return { lineNumber: Number(match[1]) || index + 1, description: match[2].trim(), quantity, unit: match[4], unitPrice, netAmount: net };
  }).filter((position): position is NonNullable<typeof position> => Boolean(position));

  const required = [invoiceNumber, invoiceDate, supplierName, currency, netAmount, grossAmount];
  const names = ['invoiceNumber', 'invoiceDate', 'supplierName', 'currency', 'netAmount', 'grossAmount'];
  const missingFields = required.flatMap((value, index) => value === undefined || value === '' ? [names[index]] : []);
  if (!positions.length) missingFields.push('positions');
  const fieldConfidence = (7 - missingFields.length) / 7;
  return {
    format: source,
    invoiceNumber,
    invoiceDate,
    dueDate,
    supplierName,
    currency,
    netAmount,
    taxAmount,
    grossAmount,
    taxRate,
    orderReferences,
    ...(projectReferences.length ? { projectReferences } : {}),
    positions,
    missingFields,
    confidence: Math.round(clampConfidence(fieldConfidence * clampConfidence(sourceConfidence)) * 10000) / 10000,
  };
};

const createLocalImageRecognizer = async () => {
  const [{ createWorker, OEM }, languageData] = await Promise.all([
    import('tesseract.js'),
    Promise.resolve(nodeRequire('@tesseract.js-data/deu') as { langPath: string; gzip: boolean }),
  ]);
  const worker = await createWorker('deu', OEM.LSTM_ONLY, { langPath: languageData.langPath, gzip: languageData.gzip, cacheMethod: 'none' });
  await worker.setParameters({ preserve_interword_spaces: '1', user_defined_dpi: '300' });
  return {
    recognize: async (content: Buffer) => {
    const result = await worker.recognize(content);
    return { text: result.data.text.trim(), confidence: clampConfidence(result.data.confidence / 100) };
    },
    terminate: () => worker.terminate(),
  };
};

const recognizeImageLocally: ImageRecognizer = async (content) => {
  const recognizer = await createLocalImageRecognizer();
  try { return await recognizer.recognize(content); }
  finally { await recognizer.terminate(); }
};

const pdfLineText = (items: Array<Record<string, unknown>>) => {
  const rows = new Map<number, Array<{ x: number; text: string }>>();
  for (const item of items) {
    const text = typeof item.str === 'string' ? item.str.trim() : '';
    const transform = Array.isArray(item.transform) ? item.transform : [];
    if (!text || typeof transform[4] !== 'number' || typeof transform[5] !== 'number') continue;
    const rowKey = Math.round(transform[5] / 2) * 2;
    const row = rows.get(rowKey) ?? [];
    row.push({ x: transform[4], text }); rows.set(rowKey, row);
  }
  return Array.from(rows.entries()).sort(([a], [b]) => b - a)
    .map(([, row]) => row.sort((a, b) => a.x - b.x).map(({ text }) => text).join(' ')).join('\n');
};

export const extractDocumentText = async (content: Buffer, mimeType: string, recognizeImage: ImageRecognizer = recognizeImageLocally): Promise<DocumentTextResult> => {
  if (mimeType === 'application/pdf') {
    const canvasApi = await import('@napi-rs/canvas');
    const globals = globalThis as unknown as Record<string, unknown>;
    globals.DOMMatrix ??= canvasApi.DOMMatrix;
    globals.ImageData ??= canvasApi.ImageData;
    globals.Path2D ??= canvasApi.Path2D;
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const loadingTask = pdfjs.getDocument({ data: new Uint8Array(content), useWorkerFetch: false, standardFontDataUrl });
    const pdf = await loadingTask.promise;
    try {
    if (pdf.numPages > MAX_PDF_PAGES) throw new Error('document_text_pdf_page_limit');
    const pages: string[] = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const pageContent = await page.getTextContent();
      pages.push(pdfLineText(pageContent.items as Array<Record<string, unknown>>));
    }
    const text = pages.join('\n\n').trim();
    // Decide per page: a text-rich cover must not hide scanned invoice pages.
    if (pages.every((page) => page.trim().length >= MIN_USEFUL_PDF_TEXT_LENGTH)) return { text, confidence: 1, source: 'PDF_TEXT', pageCount: pdf.numPages };
    if (pdf.numPages > MAX_OCR_PDF_PAGES) throw new Error('document_text_ocr_pdf_page_limit');
    const recognizedPages: Array<{ text: string; confidence: number }> = [];
    const localRecognizer = recognizeImage === recognizeImageLocally ? await createLocalImageRecognizer() : null;
    const pageRecognizer = localRecognizer?.recognize ?? recognizeImage;
    try {
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        const embeddedText = pages[pageNumber - 1].trim();
        if (embeddedText.length >= MIN_USEFUL_PDF_TEXT_LENGTH) {
          recognizedPages.push({ text: embeddedText, confidence: 1 });
          continue;
        }
        const page = await pdf.getPage(pageNumber);
        const natural = page.getViewport({ scale: 2 });
        const reduction = Math.min(1, 2600 / Math.max(natural.width, natural.height));
        const viewport = page.getViewport({ scale: 2 * reduction });
        const canvas = canvasApi.createCanvas(Math.max(1, Math.round(viewport.width)), Math.max(1, Math.round(viewport.height)));
        const context = canvas.getContext('2d');
        await page.render({ canvas: canvas as never, canvasContext: context as never, viewport }).promise;
        const recognized = await pageRecognizer(canvas.toBuffer('image/png'));
        // Use one representation per page, never concatenate overlapping text layers.
        if (!recognized.text.trim()) throw new Error('document_text_empty');
        recognizedPages.push(recognized);
      }
    } finally {
      await localRecognizer?.terminate();
    }
    const recognizedText = recognizedPages.map((page) => page.text).filter(Boolean).join('\n\n').trim();
    if (!recognizedText) throw new Error('document_text_empty');
    const confidence = recognizedPages.reduce((sum, page) => sum + clampConfidence(page.confidence), 0) / recognizedPages.length;
    return { text: recognizedText, confidence, source: 'OCR', pageCount: pdf.numPages };
    } finally {
      await loadingTask.destroy();
    }
  }
  if (!['image/png', 'image/jpeg', 'image/tiff'].includes(mimeType)) throw new Error('document_text_type_unsupported');
  const result = await recognizeImage(content);
  if (!result.text.trim()) throw new Error('document_text_empty');
  return { text: result.text.trim(), confidence: clampConfidence(result.confidence), source: 'OCR', pageCount: 1 };
};
