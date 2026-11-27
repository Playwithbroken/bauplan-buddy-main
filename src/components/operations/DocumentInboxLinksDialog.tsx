import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import CentralProjectCostView from '@/components/project/CentralProjectCostView';
import { getDocumentInboxLinks, type DocumentInboxLinks, type InboxProjectLink } from '@/services/api/documentInboxLinks.api';

const kinds = { PurchaseOrder: 'Bestellung', SupplierInvoice: 'Eingangsrechnung', SupplierOrderConfirmation: 'Lieferanten-AB', GoodsReceipt: 'Wareneingang', GoodsReceiptBatch: 'Sammel-Wareneingang' };
const statuses: Record<string, string> = { DRAFT: 'Entwurf', PENDING_APPROVAL: 'Zur Freigabe', APPROVED: 'Freigegeben', REJECTED: 'Abgelehnt', ORDERED: 'Bestellt', PARTIALLY_RECEIVED: 'Teilweise geliefert', RECEIVED: 'Vollständig geliefert', CANCELLED: 'Storniert', PENDING_REVIEW: 'In Prüfung', PAID: 'Als bezahlt markiert', CONFIRMED: 'Bestätigt', DEVIATION: 'Abweichung', PENDING: 'Ausstehend', COMPLETED: 'Abgeschlossen' };
type Props = { documentId: string; fileName: string; onClose: () => void };
export default function DocumentInboxLinksDialog(props: Props) {
  const { user, isAuthenticated } = useAuth();
  const allowed = isAuthenticated && user?.status === 'ACTIVE' && user.organizationId && ['ADMIN', 'MANAGER', 'USER'].includes(user.role);
  if (!allowed || !user?.organizationId) return <DocumentDialog open title="Beleg & Projektbezug" description="Gespeicherte Zuordnungen aus dem zentralen Firmeneingang." onOpenChange={open => { if (!open) props.onClose(); }} footer={null} cancelLabel="Schließen"><p role="alert">Für diese Ansicht ist ein aktiver Firmenzugang erforderlich.</p></DocumentDialog>;
  return <Content key={JSON.stringify([user.organizationId, user.id, user.role, props.documentId])} {...props} organizationId={user.organizationId} canReadCosts={['ADMIN', 'MANAGER'].includes(user.role)} />;
}
function Content({ documentId, fileName, onClose, organizationId, canReadCosts }: Props & { organizationId: string; canReadCosts: boolean }) {
  const [data, setData] = useState<DocumentInboxLinks | null>(null);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [project, setProject] = useState<InboxProjectLink | null>(null);
  useEffect(() => {
    let active = true; const controller = new AbortController();
    setData(null); setFailed(false); setProject(null);
    void getDocumentInboxLinks(documentId, organizationId, { signal: controller.signal }).then(next => { if (active) setData(next); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; controller.abort(); };
  }, [documentId, organizationId, revision]);
  const projects = data?.directProject ? [data.directProject]
    : data?.orders.flatMap(order => order.project ? [order.project] : []).filter((item, index, all) => all.findIndex(other => other.id === item.id) === index) ?? [];
  const target = data?.target;
  return <DocumentDialog open title={project ? 'Einkaufs-Nachkalkulation' : 'Beleg & Projektbezug'} description={fileName} onOpenChange={open => { if (!open) onClose(); }} footer={null} cancelLabel="Schließen" className={project ? 'max-w-5xl' : undefined}>
    {project ? <><Button type="button" variant="outline" onClick={() => setProject(null)}>Zurück zum Belegbezug</Button><CentralProjectCostView projectId={project.id} organizationId={organizationId} /></>
      : failed ? <div role="alert" className="space-y-3"><p>Der Belegbezug konnte nicht verlässlich geladen werden. Das bedeutet nicht, dass keine Zuordnung vorhanden ist.</p><Button type="button" variant="outline" onClick={() => setRevision(value => value + 1)}>Belegbezug erneut laden</Button></div>
        : !data ? <p role="status">Beleg und Bauvorhaben werden geladen…</p>
          : data.state !== 'RESOLVED' || !target ? <p role="status" className="rounded-lg border p-4 text-sm">{data.state === 'UNLINKED' ? 'Dieses Dokument wurde noch nicht in einen Beleg übernommen. Erkannte Zuordnungsvorschläge sind noch keine bestätigte Projektzuordnung.' : data.state === 'UNSUPPORTED' ? 'Für diese ältere oder andere Verknüpfungsart ist noch kein verlässlicher Projektbezug verfügbar.' : 'Die gespeicherte Verknüpfung ist derzeit nicht vollständig auflösbar. Bitte den Beleg und seine Zuordnungen prüfen; es werden keine Ersatzzuordnungen angenommen.'}</p>
            : <div className="dialog-container min-w-0 space-y-5 text-sm [overflow-wrap:anywhere]">
              <section className="space-y-2 rounded-lg border bg-muted/20 p-4" aria-label="Übernommener Beleg"><h3 className="text-base font-semibold">{kinds[target.kind]}{target.number ? ` · ${target.number}` : ''}</h3>{target.reference && <p>{target.kind === 'SupplierInvoice' ? 'Lieferanten-Rechnungsnummer' : 'Lieferanten-Lieferscheinnummer'}: {target.reference}</p>}{target.status && <p>Stand: {statuses[target.status]}</p>}{target.isCurrentRevision === false && <p className="text-amber-700 dark:text-amber-400">Diese AB bezieht sich auf eine frühere Bestellrevision, nicht auf den aktuellen Bestellstand.</p>}</section>
              {data.directProject ? <section className="rounded-lg border p-3" aria-label="Direktes Bauvorhaben">
                <h3 className="font-semibold">{data.directProject.number} · {data.directProject.name}</h3>
                <p className="mt-1 text-muted-foreground">Direkt zugeordnet · ohne Bestellung</p>
              </section> : <section className="space-y-3" aria-label="Zugeordnete Bestellungen"><h3 className="text-base font-semibold">Bestellungen & Bauvorhaben</h3><p className="text-xs text-muted-foreground">Gespeicherte Belegbezüge, keine automatische Neuzuordnung. Bei Sammelbelegen werden alle betroffenen Bestellungen gezeigt.</p>{data.orders.map(order => <div key={order.id} className="rounded-lg border p-3"><p className="font-medium">{order.number}</p><p className="mt-1 text-muted-foreground">{order.project ? `${order.project.number} · ${order.project.name}` : order.projectAssignment === 'COMPANY' ? 'Firmenbestellung · keinem Bauvorhaben zugeordnet' : 'Gespeicherter Projektbezug nicht verfügbar · bitte prüfen'}</p></div>)}</section>}
              {data.receipts.length > 0 && <section className="space-y-2" aria-label="Verknüpfte Wareneingänge"><h3 className="text-base font-semibold">Wareneingänge</h3>{data.receipts.map(receipt => <p key={receipt.number}>{receipt.number} · {statuses[receipt.status]}{receipt.supplierDeliveryNoteNumber ? ` · Lieferschein ${receipt.supplierDeliveryNoteNumber}` : ''}</p>)}</section>}
              <section className="space-y-3 rounded-lg border p-4" aria-label="Kostenbezug"><h3 className="text-base font-semibold">Bezug zur Nachkalkulation</h3><p className="leading-relaxed">{target.kind === 'SupplierInvoice' ? target.status === 'REJECTED' ? 'Diese Rechnung ist abgelehnt und wird nicht als Istkosten berücksichtigt.' : target.status === 'PENDING_REVIEW' ? 'Diese Rechnung ist noch in Prüfung. Sie zählt nicht zu den freigegebenen Istkosten.' : 'Freigegebene oder als bezahlt markierte Rechnungen können mit ihren zugeordneten Anteilen in die Einkaufs-Nachkalkulation eingehen. Maßgeblich ist der dort geprüfte Belegbestand.' : 'Bestellungen, Auftragsbestätigungen und Wareneingänge sind keine zusätzlichen Istkosten. Diese entstehen aus freigegebenen Eingangsrechnungen; so werden Kosten nicht doppelt gezählt.'}</p>
                {projects.length > 0 && (canReadCosts ? <div className="space-y-2">{projects.map(project => <Button key={project.id} type="button" variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal text-left" onClick={() => setProject(project)}>Einkaufs-Nachkalkulation · {project.number}</Button>)}<p className="text-xs text-muted-foreground">Öffnet die gesamte Einkaufs-Nachkalkulation des Bauvorhabens, nicht nur diesen Beleg. Keine vollständige Projekt-Gewinnrechnung.</p></div> : <p className="text-xs text-muted-foreground">Projektkosten sind nur für Admin und Projektleitung freigegeben.</p>)}
                <p className="text-xs text-muted-foreground">Das Öffnen dieser Ansicht ändert, genehmigt oder bucht nichts. Fehlende und widersprüchliche Zuordnungen werden nicht automatisch ersetzt.</p>
              </section>
              <Button type="button" variant="outline" onClick={() => setRevision(value => value + 1)}>Belegbezug aktualisieren</Button>
            </div>}
  </DocumentDialog>;
}
