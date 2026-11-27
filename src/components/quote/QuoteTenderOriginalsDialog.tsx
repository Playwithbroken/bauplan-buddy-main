import { useEffect, useState } from 'react';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import { Button } from '@/components/ui/button';
import { quotesApi } from '@/services/api/quotes.api';
import { readQuoteTenderOriginal, readQuoteTenderOrigin, type QuoteTenderOriginal, type TenderPdfPages } from '../../../backend/common/src/quoteTenderOrigin';
import { QuoteTenderOriginalDownload } from './QuoteTenderOriginDetails';
import { QuoteTenderPdfLocation } from './QuoteTenderPdfLocation';

type ArchivedFile = {
  original: QuoteTenderOriginal;
  positionCount: number;
  locations: { id: string; ordinal: string; pages: TenderPdfPages; fromScan?: true }[];
};

export function QuoteTenderOriginalsDialog({ quoteId, quoteNumber, onClose }: { quoteId: string; quoteNumber: string; onClose: () => void }) {
  const [files, setFiles] = useState<ArchivedFile[] | 'error' | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void quotesApi.getById(quoteId).then(quote => {
      if (quote?.id !== quoteId) throw new Error('quote_response_invalid');
      const unique = new Map<string, ArchivedFile>();
      for (const row of quote.positions) {
        const original = readQuoteTenderOriginal(row.tenderOriginal);
        if (!original) continue;
        const file = unique.get(original.id) ?? { original, positionCount: 0, locations: [] };
        file.positionCount += 1;
        const source = readQuoteTenderOrigin(row.tenderOrigin);
        if (source?.pdfPages && source.sourceLabel === original.fileName) {
          file.locations.push({ id: row.id, ordinal: source.ordinal, pages: source.pdfPages, fromScan: source.pdfOcr });
        }
        unique.set(original.id, file);
      }
      if (active) setFiles([...unique.values()]);
    }).catch(() => { if (active) setFiles('error'); });
    return () => { active = false; };
  }, [quoteId, attempt]);

  return <DocumentDialog open dirty={false} onOpenChange={open => { if (!open) onClose(); }} title="LV-Originaldateien"
    description={quoteNumber} cancelLabel="Schließen" footer={null}>
    <div className="space-y-3 text-sm [overflow-wrap:anywhere]">
      {files === null && <p role="status">Originaldateien werden geladen …</p>}
      {files === 'error' && <div role="alert" className="space-y-2">
        <p>Die Originaldateien konnten nicht geladen werden.</p>
        <Button type="button" variant="outline" onClick={() => { setFiles(null); setAttempt(value => value + 1); }}>Erneut laden</Button>
      </div>}
      {Array.isArray(files) && (files.length === 0 ? <p>Für dieses Angebot sind keine Originaldateien hinterlegt.</p> :
        <ul className="space-y-2">{files.map(({ original, positionCount, locations }) => <li key={original.id} className="space-y-2 rounded-md border p-3">
          <p className="font-medium">{original.fileName}</p>
          <p className="text-muted-foreground">{positionCount} {positionCount === 1 ? 'Position' : 'Positionen'} im Angebot</p>
          <QuoteTenderOriginalDownload quoteId={quoteId} original={original} />
          {locations.length > 0 && <details className="space-y-2 border-t pt-2">
            <summary className="min-h-9 cursor-pointer py-2 font-medium">Fundstellen im PDF</summary>
            <ul className="space-y-3 pb-2">{locations.map(location => <li key={location.id} className="space-y-1">
              <p>LV-Position {location.ordinal}{location.fromScan && ' · Aus Scan gelesen'}</p>
              <QuoteTenderPdfLocation quoteId={quoteId} original={original} pages={location.pages} />
            </li>)}</ul>
          </details>}
        </li>)}</ul>)}
    </div>
  </DocumentDialog>;
}
