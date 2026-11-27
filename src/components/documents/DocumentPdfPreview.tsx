import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from 'pdfjs-dist/types/src/display/api';
import { Button } from '@/components/ui/button';

export function DocumentPdfPreview({ loadSource, firstPage = 1, lastRequiredPage = firstPage }: {
  loadSource: () => Promise<Blob>; firstPage?: number; lastRequiredPage?: number;
}) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(firstPage);
  const [renderedPage, setRenderedPage] = useState(0);
  const [loadError, setLoadError] = useState('');
  const [renderError, setRenderError] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let active = true;
    let task: PDFDocumentLoadingTask | undefined;
    async function load() {
      try {
        const source = await loadSource();
        if (!active) return;
        const { loadTenderPdf } = await import('@/domain/tenderPdfImport');
        if (!active) return;
        const pending = await loadTenderPdf(source);
        if (!active) { await pending.destroy(); return; }
        task = pending;
        const document = await task.promise;
        if (!active) return;
        if (lastRequiredPage > document.numPages) {
          setLoadError('Die gespeicherte Seitenangabe liegt außerhalb der Originaldatei.');
          return;
        }
        setPdf(document);
      } catch {
        if (active) setLoadError('Die Originaldatei konnte für die Vorschau nicht gelesen werden.');
      }
    }
    void load();
    return () => { active = false; void task?.destroy().catch(() => undefined); };
  }, [loadSource, lastRequiredPage]);

  useEffect(() => {
    if (!pdf) return;
    let active = true;
    let render: RenderTask | undefined;
    const canvas = canvasRef.current;
    async function draw(document: PDFDocumentProxy, target: HTMLCanvasElement) {
      try {
        const pdfPage = await document.getPage(page);
        if (!active) return;
        const base = pdfPage.getViewport({ scale: 1 });
        const viewport = pdfPage.getViewport({ scale: Math.min(3, 2000 / Math.max(base.width, base.height)) });
        target.width = Math.max(1, Math.ceil(viewport.width));
        target.height = Math.max(1, Math.ceil(viewport.height));
        render = pdfPage.render({ canvas: target, viewport, background: '#ffffff' });
        await render.promise;
        if (active) setRenderedPage(page);
      } catch {
        if (active) setRenderError(true);
      }
    }
    if (canvas) void draw(pdf, canvas);
    return () => { active = false; render?.cancel(); };
  }, [pdf, page]);

  function movePage(direction: number) {
    setRenderedPage(0);
    setRenderError(false);
    setPage(value => value + direction);
  }

  if (loadError) return <p role="alert" className="text-destructive">{loadError}</p>;
  if (!pdf) return <p role="status">PDF-Vorschau wird geladen …</p>;
  return <div className="min-w-0 space-y-2 rounded-md border p-2">
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" size="sm" variant="outline" disabled={page === 1} onClick={() => movePage(-1)}>Vorherige Seite</Button>
      <span role="status">Seite {page} von {pdf.numPages}</span>
      <Button type="button" size="sm" variant="outline" disabled={page === pdf.numPages} onClick={() => movePage(1)}>Nächste Seite</Button>
      <Button type="button" size="sm" variant="ghost" aria-pressed={zoomed} onClick={() => setZoomed(value => !value)}>Vergrößern</Button>
    </div>
    {renderError ? <p role="alert" className="text-destructive">Diese PDF-Seite konnte nicht angezeigt werden.</p>
      : renderedPage !== page && <p role="status">Seite wird geladen …</p>}
    <div className="min-w-0 max-w-full overflow-x-auto" role={zoomed ? 'region' : undefined} tabIndex={zoomed ? 0 : undefined}
      aria-label={zoomed ? 'Vergrößerte PDF-Seite' : undefined}>
      <canvas key={page} ref={canvasRef} role="img" aria-label={`Original-PDF Seite ${page}`} hidden={renderedPage !== page}
        className="h-auto w-full max-w-full rounded-sm bg-white" style={zoomed ? { width: 'max(150%, 48rem)', maxWidth: 'none' } : undefined} />
    </div>
  </div>;
}
