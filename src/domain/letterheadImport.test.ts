import { importLetterhead, loadHoefelmeyerLetterhead } from './letterheadImport';

const mockGetDocument = jest.fn();
jest.mock('pdfjs-dist/legacy/build/pdf.mjs', () => ({ GlobalWorkerOptions: { workerSrc: '' }, getDocument: (...args: unknown[]) => mockGetDocument(...args) }));
jest.mock('pdfjs-dist/legacy/build/pdf.worker.mjs?url', () => '/bundled-pdf-worker.mjs', { virtual: true });
jest.mock('../assets/letterheads/mb-hoefelmeyer.jpg?inline', () => 'data:image/jpeg;base64,/9j/2Q==', { virtual: true });
const jpeg = 'data:image/jpeg;base64,/9j/2Q==';
let bitmap: { width: number; height: number; close: jest.Mock };
let context: { fillStyle: string; fillRect: jest.Mock; drawImage: jest.Mock };
let encode: jest.SpyInstance;
beforeEach(() => {
  mockGetDocument.mockReset(); bitmap = { width: 2100, height: 2970, close: jest.fn() };
  Object.defineProperty(globalThis, 'createImageBitmap', { configurable: true, value: jest.fn().mockImplementation(async () => bitmap) });
  context = { fillStyle: '', fillRect: jest.fn(), drawImage: jest.fn() };
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D);
  encode = jest.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(jpeg);
});
afterEach(() => jest.restoreAllMocks());
const image = () => new File(['raster'], 'firma.png', { type: 'image/png' });
const pdfFile = () => { const file = new File(['%PDF-test'], 'firma.pdf', { type: 'application/pdf' }); Object.defineProperty(file, 'arrayBuffer', { value: async () => new Uint8Array([37, 80, 68, 70]).buffer }); return file; };
const pdfTask = (numPages = 1) => {
  const render = jest.fn().mockReturnValue({ promise: Promise.resolve() });
  const getPage = jest.fn().mockResolvedValue({ getViewport: ({ scale }: { scale: number }) => ({ width: 210 * 72 / 25.4 * scale, height: 297 * 72 / 25.4 * scale }), render });
  const destroy = jest.fn().mockResolvedValue(undefined);
  mockGetDocument.mockReturnValue({ promise: Promise.resolve({ numPages, getPage }), destroy });
  return { render, getPage, destroy };
};

it('rejects empty files before decoding', async () => { await expect(importLetterhead(new File([], 'leer.pdf', { type: 'application/pdf' }))).rejects.toThrow('Datei ist leer'); expect(mockGetDocument).not.toHaveBeenCalled(); });
it('keeps the five MiB input limit before decoding', async () => { const file = image(); Object.defineProperty(file, 'size', { value: 5 * 1024 * 1024 + 1 }); await expect(importLetterhead(file)).rejects.toThrow('höchstens 5 MB'); expect(createImageBitmap).not.toHaveBeenCalled(); });
it('rejects unsupported image types', async () => { await expect(importLetterhead(new File(['gif'], 'firma.gif', { type: 'image/gif' }))).rejects.toThrow('PDF, PNG oder JPG'); expect(createImageBitmap).not.toHaveBeenCalled(); });
it.each([[2100, 2970, 210, 297], [2970, 2100, 297, 210]])('preserves A4 proportions for a %s by %s image', async (width, height, widthMm, heightMm) => {
  bitmap.width = width; bitmap.height = height; expect(await importLetterhead(image())).toEqual({ name: 'firma.png', dataUrl: jpeg, widthMm, heightMm });
  const canvas = encode.mock.instances[0] as HTMLCanvasElement; expect(Math.max(canvas.width, canvas.height)).toBe(2200); expect(context.fillStyle).toBe('#fff'); expect(context.drawImage).toHaveBeenCalledTimes(1); expect(bitmap.close).toHaveBeenCalledTimes(1);
});
it('rejects a partial or square sheet and releases its bitmap', async () => { bitmap.width = bitmap.height = 1000; await expect(importLetterhead(image())).rejects.toThrow('vollständiges A4'); expect(bitmap.close).toHaveBeenCalledTimes(1); expect(encode).not.toHaveBeenCalled(); });
it('reports a corrupt raster without exposing decoder details', async () => { jest.mocked(createImageBitmap).mockRejectedValue(new Error('private_decoder_detail')); await expect(importLetterhead(image())).rejects.toThrow('unbeschädigte PNG- oder JPG-Datei'); });
it('releases its bitmap when no canvas context is available', async () => { jest.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null); await expect(importLetterhead(image())).rejects.toThrow('nicht gelesen'); expect(bitmap.close).toHaveBeenCalledTimes(1); });
it('tries a bounded smaller JPEG encoding before rejecting an otherwise valid sheet', async () => { encode.mockReturnValueOnce('data:image/jpeg;base64,' + 'A'.repeat(1_400_000)); expect((await importLetterhead(image())).dataUrl).toBe(jpeg); expect(encode.mock.calls.map(call => call[1])).toEqual([0.92, 0.82]); });
it('rejects a sheet that still exceeds the stored-image limit', async () => { encode.mockReturnValue('data:image/jpeg;base64,' + 'A'.repeat(1_400_000)); await expect(importLetterhead(image())).rejects.toThrow('zu groß'); expect(encode).toHaveBeenCalledTimes(3); });
it('renders one PDF page with the bundled worker and keeps physical dimensions', async () => {
  const task = pdfTask(); const result = await importLetterhead(pdfFile()); expect(result.widthMm).toBeCloseTo(210); expect(result.heightMm).toBeCloseTo(297); expect(task.render).toHaveBeenCalledTimes(1); expect(task.destroy).toHaveBeenCalledTimes(1);
  expect(mockGetDocument).toHaveBeenCalledWith(expect.objectContaining({ data: expect.any(Uint8Array), useWorkerFetch: false, stopAtErrors: true }));
});
it('rejects multi-page PDFs before rendering and destroys the loading task', async () => { const task = pdfTask(2); await expect(importLetterhead(pdfFile())).rejects.toThrow('einseitiges'); expect(task.getPage).not.toHaveBeenCalled(); expect(task.destroy).toHaveBeenCalledTimes(1); });
it('destroys the PDF task after a render failure', async () => { const task = pdfTask(); task.render.mockImplementation(() => ({ get promise() { return Promise.reject(new Error('private_pdf_detail')); } })); await expect(importLetterhead(pdfFile())).rejects.toThrow('PDF konnte nicht gelesen'); expect(task.destroy).toHaveBeenCalledTimes(1); });
it('explains password protection and destroys the PDF task', async () => { const destroy = jest.fn().mockResolvedValue(undefined); const error = new Error('private_password_detail'); error.name = 'PasswordException'; mockGetDocument.mockReturnValue({ get promise() { return Promise.reject(error); }, destroy }); await expect(importLetterhead(pdfFile())).rejects.toThrow('ohne Passwortschutz'); expect(destroy).toHaveBeenCalledTimes(1); });
it('keeps a failed PDF load out of the completed profile', async () => { const destroy = jest.fn().mockResolvedValue(undefined); mockGetDocument.mockReturnValue({ get promise() { return Promise.reject(new Error('private_pdf_detail')); }, destroy }); await expect(importLetterhead(pdfFile())).rejects.toThrow('unbeschädigte Datei'); expect(encode).not.toHaveBeenCalled(); expect(destroy).toHaveBeenCalledTimes(1); });
it('loads the explicit existing company preset only when requested', async () => { expect(await loadHoefelmeyerLetterhead()).toMatchObject({ name: 'MB Metallbau Höfelmeyer GmbH', dataUrl: jpeg, widthMm: 210, heightMm: 297 }); expect(mockGetDocument).not.toHaveBeenCalled(); });
