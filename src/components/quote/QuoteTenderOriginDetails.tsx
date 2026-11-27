import { useEffect, useRef, useState } from 'react';
import { tenderPdfPageLabel, type QuoteTenderOriginal, type QuoteTenderOrigin } from '../../../backend/common/src/quoteTenderOrigin';
import { tenderPositionQuoteTitle } from '@/domain/calculationTenderImport';
import { normalizeCalculationUnit } from '@/domain/tenderTechnicalMatch';
import { quotesApi } from '@/services/api/quotes.api';
import { Button } from '@/components/ui/button';
import { QuoteTenderPdfLocation } from './QuoteTenderPdfLocation';

const quantityFormat = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 8 });

export function QuoteTenderOriginDetails({ value, current, download }: {
  value: QuoteTenderOrigin;
  current: { title: string; description: string; quantity: number | null; unit: string };
  download?: { quoteId: string; original?: QuoteTenderOriginal };
}) {
  const expectedTitle = tenderPositionQuoteTitle(value);
  const changes = [
    current.title.trim() !== expectedTitle || (current.description.trim() || value.title) !== (value.description.trim() || value.title) ? 'Leistungstext' : '',
    value.quantity !== null && current.quantity !== value.quantity ? 'Menge' : '',
    value.unit && normalizeCalculationUnit(current.unit) !== normalizeCalculationUnit(value.unit) ? 'Einheit' : '',
  ].filter(Boolean);

  return <details className="min-w-0 rounded-md border px-3 text-sm [overflow-wrap:anywhere]">
    <summary className="min-h-9 cursor-pointer py-2 font-medium">LV-Quelle · {value.ordinal}</summary>
    <div className="space-y-2 pb-3">
      <p className="text-muted-foreground">{value.sourceLabel} · {value.method === 'dictation' ? 'Über Diktat zugeordnet' : 'Aus dem LV ausgewählt'}</p>
      {value.pdfPages && <p className="text-muted-foreground">{tenderPdfPageLabel(value.pdfPages)}{value.pdfOcr && ' · Aus Scan gelesen'}</p>}
      <p className="font-medium">{value.title}</p>
      {value.description && value.description !== value.title && <p className="whitespace-pre-wrap">{value.description}</p>}
      <p>{value.quantity === null ? 'LV-Menge nicht erkannt' : `LV-Menge ${quantityFormat.format(value.quantity)}${value.unit ? ` ${value.unit}` : ''}`}
        {value.type === 'optional' ? ' · Bedarfs-/Alternativposition' : ''}</p>
      {changes.length > 0 && <p className="font-medium text-amber-700 dark:text-amber-300">Abweichend vom LV · {changes.join(', ')}</p>}
      {download?.original ? <QuoteTenderOriginalDownload quoteId={download.quoteId} original={download.original} />
        : download && value.sourceLabel !== 'Eingefügter LV-Text' ? <p className="text-muted-foreground">Originaldatei nicht hinterlegt.</p> : null}
      {download?.original && value.pdfPages && <QuoteTenderPdfLocation quoteId={download.quoteId} original={download.original} pages={value.pdfPages} />}
    </div>
  </details>;
}

export function QuoteTenderOriginalDownload({ quoteId, original }: { quoteId: string; original: QuoteTenderOriginal }) {
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  async function download() {
    setLoading(true);
    setFailed(false);
    try {
      const file = await quotesApi.downloadTenderOriginal(quoteId, original);
      if (!active.current) return;
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = original.fileName;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      if (active.current) setFailed(true);
    } finally {
      if (active.current) setLoading(false);
    }
  }
  return <div className="space-y-2">
    <Button type="button" size="sm" variant="outline" className="h-auto min-h-9 whitespace-normal" disabled={loading} onClick={() => void download()}>
      {loading ? 'Original wird geladen …' : 'Originaldatei herunterladen'}
    </Button>
    {failed && <p role="alert" className="text-destructive">Die Originaldatei konnte nicht vollständig geladen werden.</p>}
  </div>;
}
