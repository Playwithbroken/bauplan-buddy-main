import { parseDocumentLetterhead, type DocumentLetterhead } from '@/domain/documentTemplates';
import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.mjs?url';

class LetterheadValidationError extends Error {}

export async function importLetterhead(file: File): Promise<DocumentLetterhead> {
  if (!file.size) throw new LetterheadValidationError('Die Datei ist leer. Bitte ein vollständiges Briefpapier wählen.');
  if (file.size > 5 * 1024 * 1024) throw new LetterheadValidationError('Bitte eine Datei mit höchstens 5 MB wählen.');
  const canvas = document.createElement('canvas');
  let widthMm = 210; let heightMm = 297;
  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), useWorkerFetch: false, stopAtErrors: true });
    try {
      const pdf = await task.promise;
      if (pdf.numPages !== 1) throw new LetterheadValidationError('Bitte ein einseitiges, leeres Briefpapier wählen.');
      const page = await pdf.getPage(1); const size = page.getViewport({ scale: 1 });
      widthMm = size.width * 25.4 / 72; heightMm = size.height * 25.4 / 72;
      const viewport = page.getViewport({ scale: 2200 / Math.max(size.width, size.height) });
      canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
      await page.render({ canvas, viewport, background: 'rgb(255,255,255)' }).promise;
    } catch (reason) {
      if (reason instanceof LetterheadValidationError) throw reason;
      throw new Error(reason instanceof Error && reason.name === 'PasswordException' ? 'Bitte ein PDF ohne Passwortschutz wählen.' : 'Das PDF konnte nicht gelesen werden. Bitte eine unbeschädigte Datei wählen.');
    } finally { await task.destroy(); }
  } else if (['image/png', 'image/jpeg'].includes(file.type)) {
    try {
      const bitmap = await createImageBitmap(file);
      try {
        if (bitmap.width > bitmap.height) { widthMm = 297; heightMm = 210; }
        if (Math.abs(bitmap.width / bitmap.height - widthMm / heightMm) > 0.04) throw new LetterheadValidationError('Bitte ein vollständiges A4-Briefpapier wählen.');
        const scale = Math.min(1, 2200 / Math.max(bitmap.width, bitmap.height));
        canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
        const context = canvas.getContext('2d'); if (!context) throw new LetterheadValidationError('Briefpapier konnte nicht gelesen werden.');
        context.fillStyle = '#fff'; context.fillRect(0, 0, canvas.width, canvas.height); context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      } finally { bitmap.close(); }
    } catch (reason) {
      if (reason instanceof LetterheadValidationError) throw reason;
      throw new Error('Das Bild konnte nicht gelesen werden. Bitte eine unbeschädigte PNG- oder JPG-Datei wählen.');
    }
  } else throw new Error('Bitte PDF, PNG oder JPG wählen.');
  for (const quality of [0.92, 0.82, 0.72]) {
    const result = parseDocumentLetterhead({ name: file.name.slice(0, 160), dataUrl: canvas.toDataURL('image/jpeg', quality), widthMm, heightMm });
    if (result) return result;
  }
  throw new Error('Das Briefpapier ist zu groß oder hat kein unterstütztes Seitenformat.');
}

export async function loadHoefelmeyerLetterhead(): Promise<DocumentLetterhead> {
  const { default: hoefelmeyerDataUrl } = await import('../assets/letterheads/mb-hoefelmeyer.jpg?inline');
  const result = parseDocumentLetterhead({ name: 'MB Metallbau Höfelmeyer GmbH', dataUrl: hoefelmeyerDataUrl, widthMm: 210, heightMm: 297 });
  if (!result) throw new Error('Die Briefpapier-Vorlage ist ungültig.');
  return result;
}
