import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import { Button } from '@/components/ui/button';
import { quotesApi, type Quote } from '@/services/api/quotes.api';

export function CentralQuoteProjectDialog({ quoteId, onClose, onChanged, onOrder }: {
  quoteId: string;
  onClose: () => void;
  onChanged: () => void;
  onOrder?: () => void;
}) {
  const navigate = useNavigate();
  const [quote, setQuote] = useState<Quote>();
  const [projectId, setProjectId] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const operation = useRef<AbortController | null>(null);

  useEffect(() => {
    const request = new AbortController();
    setLoading(true); setError(''); setQuote(undefined); setProjectId(undefined);
    void quotesApi.getById(quoteId, { signal: request.signal }).then(current => {
      if (request.signal.aborted) return;
      if (current.id !== quoteId) throw new Error('quote_mismatch');
      setQuote(current);
      if (current.linkedProjectId) setProjectId(current.linkedProjectId);
    }).catch(() => { if (!request.signal.aborted) setError('Das zentrale Angebot konnte nicht geladen werden.'); })
      .finally(() => { if (!request.signal.aborted) setLoading(false); });
    return () => { request.abort(); operation.current?.abort(); };
  }, [quoteId]);

  async function convert() {
    if (busy || operation.current || !quote || quote.id !== quoteId || quote.status !== 'accepted' || quote.superseded || projectId) return;
    const controller = new AbortController();
    operation.current = controller;
    setBusy(true); setError('');
    try {
      const current = await quotesApi.getById(quoteId, { signal: controller.signal });
      if (controller.signal.aborted) return;
      if (current.id !== quoteId || current.status !== 'accepted' || current.superseded) throw new Error('quote_not_accepted');
      if (current.linkedProjectId) {
        setProjectId(current.linkedProjectId); onChanged(); return;
      }
      const started = await quotesApi.convertToProject(quoteId);
      if (!started.jobId) throw new Error('quote_job_missing');
      for (let attempt = 0; attempt < 20; attempt++) {
        if (controller.signal.aborted) return;
        const job = await quotesApi.getConversionJob(started.jobId, { signal: controller.signal });
        if (controller.signal.aborted) return;
        if (job.jobId !== started.jobId || job.status === 'failed') throw new Error('quote_conversion_failed');
        if (job.status === 'completed' && job.projectId) {
          setProjectId(job.projectId); onChanged(); return;
        }
        await new Promise(resolve => setTimeout(resolve, 750));
      }
      throw new Error('quote_conversion_pending');
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(cause instanceof Error && cause.message === 'quote_not_accepted' ? 'Das Angebot ist nicht mehr zur Projektanlage freigegeben.'
          : 'Die Projektanlage wurde noch nicht bestätigt. Beim erneuten Prüfen sucht die App zuerst nach einem bereits angelegten Projekt.');
      }
    } finally {
      if (operation.current === controller) operation.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  const eligible = quote?.status === 'accepted' && !quote.superseded;
  return <DocumentDialog open busy={busy} width="max-w-xl" title="Bauvorhaben aus Angebot" description={quote?.number ?? 'Zentrales Angebot'}
    onOpenChange={open => { if (!open && !operation.current) onClose(); }} cancelLabel="Schließen" footer={projectId
      ? <Button type="button" onClick={() => navigate('/projects', { state: { openProjectId: projectId } })}>Bauvorhaben öffnen</Button>
      : <Button type="button" disabled={!eligible || loading || busy} onClick={() => void convert()}>{busy ? 'Bauvorhaben wird angelegt …' : error ? 'Projektstand prüfen und fortsetzen' : 'Bauvorhaben anlegen'}</Button>}>
    {loading && <p role="status">Angebot wird geladen …</p>}
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {quote && <div className="space-y-2 text-sm [overflow-wrap:anywhere]">
      <p className="font-medium">{quote.projectName}</p>
      <p>{quote.customerName} · {quote.positions.length} Angebotspositionen</p>
      {projectId ? <><p role="status">Ein zentrales Bauvorhaben ist mit dem Angebot verknüpft.</p>
        {onOrder && eligible && <Button type="button" variant="outline" onClick={onOrder}>Zur Auftragsbestätigung</Button>}</>
        : <p>{eligible ? 'Das Bauvorhaben übernimmt den Angebotsbezug und den Kunden.' : 'Nur das aktuelle angenommene Angebot kann in ein Bauvorhaben übernommen werden.'}</p>}
    </div>}
  </DocumentDialog>;
}
