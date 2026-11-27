import type { PDFDocumentLoadingTask, RenderTask } from 'pdfjs-dist/types/src/display/api';
import type { Worker } from 'tesseract.js';
import { createLocalDocumentOcr } from '@/services/localDocumentOcr';
import { loadTenderPdf } from './tenderPdfImport';

export type TenderOcrProgress = { page: number; completed: number; total: number };

// The browser adapter accepts byte arrays. Its published input type lists only Node's Buffer for binary data.
type WorkerWithImageBytes = Worker & {
  recognize(image: Uint8Array, options: Parameters<Worker['recognize']>[1], output: Parameters<Worker['recognize']>[2]): ReturnType<Worker['recognize']>;
};

async function rasterBytes(canvas: HTMLCanvasElement) {
  const image = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PDF-Seite konnte nicht für die Texterkennung vorbereitet werden.')), 'image/png');
  });
  return new Uint8Array(await image.arrayBuffer());
}

export async function recognizeTenderPdfPages(file: File, selected: number[], signal: AbortSignal,
  onProgress: (progress: TenderOcrProgress) => void) {
  signal.throwIfAborted();
  let loadingTask: PDFDocumentLoadingTask | undefined;
  let worker: Worker | undefined;
  let render: RenderTask | undefined;
  const canvas = document.createElement('canvas');
  let stop = () => {};
  const aborted = new Promise<never>((_, reject) => {
    stop = () => reject(signal.reason);
    signal.addEventListener('abort', stop, { once: true });
  });

  async function run() {
    const task = await loadTenderPdf(file);
    if (signal.aborted) { await task.destroy(); signal.throwIfAborted(); }
    loadingTask = task;
    const pdf = await task.promise;
    signal.throwIfAborted();
    if (!selected.length || selected.some(page => !Number.isSafeInteger(page) || page < 1 || page > pdf.numPages)) throw new Error('Ungültige PDF-Seitenauswahl.');
    onProgress({ page: selected[0], completed: 0, total: selected.length });
    const recognizer = await createLocalDocumentOcr() as WorkerWithImageBytes;
    if (signal.aborted) { await recognizer.terminate(); signal.throwIfAborted(); }
    worker = recognizer;
    const results: { pageNumber: number; text: string }[] = [];
    for (const pageNumber of selected) {
      signal.throwIfAborted();
      onProgress({ page: pageNumber, completed: results.length, total: selected.length });
      const page = await pdf.getPage(pageNumber);
      signal.throwIfAborted();
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(3.2, 2600 / Math.max(size.width, size.height)) });
      canvas.width = Math.max(1, Math.ceil(viewport.width));
      canvas.height = Math.max(1, Math.ceil(viewport.height));
      render = page.render({ canvas, viewport, background: '#ffffff' });
      await render.promise;
      render = undefined;
      const image = await rasterBytes(canvas);
      signal.throwIfAborted();
      // Prepare bytes before handing off so cancel cannot terminate the worker during its canvas conversion.
      const { data } = await recognizer.recognize(image, {}, { text: true });
      signal.throwIfAborted();
      results.push({ pageNumber, text: data.text.trim() });
      page.cleanup();
    }
    return results;
  }

  try { return await Promise.race([run(), aborted]); }
  finally {
    signal.removeEventListener('abort', stop);
    render?.cancel();
    canvas.width = canvas.height = 0;
    await Promise.allSettled([worker?.terminate(), loadingTask?.destroy()]);
  }
}
