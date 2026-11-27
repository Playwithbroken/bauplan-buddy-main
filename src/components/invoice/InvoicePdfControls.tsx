import { useEffect, useRef, useState } from 'react';
import { Download, Eye, MoreHorizontal } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { downloadInvoicePdf } from '@/services/api/invoiceWorkflowApi';
import PdfLetterheadToggle from '@/components/settings/PdfLetterheadToggle';
import { OriginalDocumentPreviewDialog } from '@/components/invoice/OriginalDocumentPreviewDialog';

type InvoiceAction = { label: string; onSelect: () => void; disabled?: boolean };
type Props = { id: string; number: string; actions?: InvoiceAction[]; primary?: boolean };

/** Saved PDF only. Optional page actions retain their existing permission checks and handlers. */
export default function InvoicePdfControls(props: Props) {
  const { user } = useAuth();
  return <SavedInvoicePdfControls key={`${user?.organizationId}:${user?.id}:${user?.role}:${props.id}`} {...props} />;
}

function SavedInvoicePdfControls({ id, number, actions = [], primary = false }: Props) {
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait'); const [paper, setPaper] = useState<'digital' | 'letterhead'>('digital'); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [previewOpen, setPreviewOpen] = useState(false);
  const active = useRef(true), inFlight = useRef(false);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const download = async () => {
    if (inFlight.current) return; inFlight.current = true; setBusy(true); setError('');
    try { const blob = await downloadInvoicePdf(id, orientation, paper); if (!active.current) return; const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = `${number}-${orientation}-${paper}.pdf`; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
    catch { if (active.current) setError('PDF nicht bestätigt. Bitte gespeicherten Belegstand und Berechtigung prüfen.'); }
    finally { inFlight.current = false; if (active.current) setBusy(false); }
  };
  return <div className="space-y-2 border-t pt-3" data-autosave-ignore>
    <div role="group" aria-label={`Aktionen für Rechnung ${number}`} className="flex min-w-0 flex-wrap gap-2 [&>button]:min-h-11 [&>button]:max-w-full [&>button]:whitespace-normal">
      <Button type="button" variant={primary ? 'default' : 'outline'} disabled={busy} aria-label={busy ? 'PDF wird geladen…' : 'Gespeicherten Beleg als PDF laden'} onClick={() => void download()}><Download aria-hidden="true" />{busy ? 'PDF wird geladen…' : 'PDF herunterladen'}</Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button type="button" variant="ghost" disabled={busy} aria-label={`Weitere Aktionen für Rechnung ${number}`}><MoreHorizontal aria-hidden="true" />Mehr</Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64 max-w-[calc(100vw-2rem)] [overflow-wrap:anywhere] [&_[role^=menuitem]]:min-h-11 [&_[role^=menuitem]]:whitespace-normal">
          {actions.length ? <><DropdownMenuLabel>Belegaktionen</DropdownMenuLabel>{actions.map(action => <DropdownMenuItem key={action.label} disabled={action.disabled} onSelect={action.onSelect}>{action.label}</DropdownMenuItem>)}<DropdownMenuSeparator /></> : null}
          <DropdownMenuItem onSelect={() => setPreviewOpen(true)}>
            <Eye aria-hidden="true" className="mr-2 h-4 w-4" />PDF-Vorschau ansehen
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>PDF-Ausrichtung</DropdownMenuLabel>
          <DropdownMenuRadioGroup aria-label={`PDF-Format ${number}`} value={orientation} onValueChange={value => { if (value === 'portrait' || value === 'landscape') setOrientation(value); }}>
            <DropdownMenuRadioItem value="portrait">A4 Hochformat</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="landscape">A4 Querformat</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
    <PdfLetterheadToggle paper={paper} onChange={setPaper} disabled={busy} label={`Mit Briefpapier für Rechnung ${number}`} />
    <p className="text-xs text-muted-foreground">PDF: {orientation === 'portrait' ? 'Hochformat' : 'Querformat'} · {paper === 'digital' ? 'Mit Briefpapier' : 'Ohne Briefpapier'}</p>
    {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
    {previewOpen ? (
      <OriginalDocumentPreviewDialog
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={`Ausgangsrechnung ${number} (PDF-Vorschau)`}
        description={`PDF-Vorschau (${orientation === 'portrait' ? 'A4 Hochformat' : 'A4 Querformat'} · ${paper === 'digital' ? 'Mit Briefpapier' : 'Ohne Briefpapier'})`}
        fileName={`${number}-${orientation}-${paper}.pdf`}
        mimeType="application/pdf"
        loadBlob={() => downloadInvoicePdf(id, orientation, paper)}
      />
    ) : null}
  </div>;
}
