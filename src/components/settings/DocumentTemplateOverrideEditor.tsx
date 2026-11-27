import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { type DocumentKind, type DocumentTemplate, defaultDocumentTemplate } from '@/domain/documentTemplates';
import DocumentTemplateFields from './DocumentTemplateFields';
export default function DocumentTemplateOverrideEditor({ kind, customerId, scopeKey = '', value, onChange, disabled = false }: { kind: DocumentKind; customerId?: string; scopeKey?: string; value?: DocumentTemplate; onChange: (next: DocumentTemplate | undefined) => void; disabled?: boolean }) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const identity = `${scopeKey}:${kind}:${customerId}:${disabled}`; const current = useRef({ identity, active: true });
  if (current.current.identity !== identity) current.current = { identity, active: true };
  useEffect(() => { const scope = current.current; scope.active = true; setBusy(false); setError(''); return () => { scope.active = false; }; }, [identity]);
  const load = async () => {
    if (disabled || busy) return;
    const startedFor = current.current; setBusy(true); setError('');
    try {
      const { getEnvVar } = await import('@/utils/env');
      const next = getEnvVar('VITE_USE_API', 'false') === 'true' ? (await (await import('@/services/api/documentTemplates.api')).documentTemplatesApi.get(kind, customerId)).template : defaultDocumentTemplate(kind);
      if (current.current === startedFor && startedFor.active) onChange(next);
    }
    catch { if (current.current === startedFor && startedFor.active) setError('Vorlage nicht geladen. Bitte die zentrale Verbindung prüfen.'); }
    finally { if (current.current === startedFor && startedFor.active) setBusy(false); }
  };
  return <div className="min-w-0 space-y-3 rounded-md border p-3 [overflow-wrap:anywhere] [&_button]:h-auto [&_button]:min-h-11 [&_button]:whitespace-normal"><p className="text-sm font-medium">Belegtexte und Briefpapier für diesen Beleg</p>
    {value ? <><DocumentTemplateFields scopeKey={identity} value={value} onChange={onChange} disabled={disabled || busy} /><Button type="button" variant="outline" disabled={disabled || busy} onClick={() => onChange(undefined)}>Anpassung verwerfen / zentrale Vorlage verwenden</Button></> : <><p className="text-xs text-muted-foreground">Beim Speichern wird die gültige Firmen-/Kundenvorlage übernommen.</p><Button type="button" variant="outline" disabled={disabled || busy} onClick={() => void load()}>{busy ? 'Vorlage wird geladen…' : 'Texte und Abstände für diesen Beleg anpassen'}</Button></>}
    {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
  </div>;
}
