import { Download, FileCheck2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PublicInvoiceValidatorLink } from "@/components/invoice/PublicInvoiceValidatorLink";
import type { WorkspaceItem } from "@/domain/workspace";

type Props = {
  item: WorkspaceItem;
  amountLabel?: string | null;
  statusOptions?: readonly string[];
  customers?: WorkspaceItem[];
  projects?: WorkspaceItem[];
  onStatusChange?: (status: string) => void;
  onCustomerChange?: (customerId: string) => void;
  onProjectChange?: (projectId: string) => void;
  onEdit?: () => void;
  onExport?: () => void;
  onDownloadPdf?: () => void;
  onValidateEInvoice?: () => void;
  onOpenEInvoiceXml?: () => void;
  onDownloadEInvoiceXml?: () => void;
  onOpenEInvoiceReport?: () => void;
  onPrint?: () => void;
  onCreateInvoice?: () => void;
  onCreateCorrection?: () => void;
  onRecordReminder?: () => void;
  onOpenDocument?: () => void;
  onRelinkDocument?: () => void;
  onDelete?: () => void;
};

export default function EntityItemControls({
  item,
  amountLabel,
  statusOptions,
  customers = [],
  projects = [],
  onStatusChange,
  onCustomerChange,
  onProjectChange,
  onEdit,
  onExport,
  onDownloadPdf,
  onValidateEInvoice,
  onOpenEInvoiceXml,
  onDownloadEInvoiceXml,
  onOpenEInvoiceReport,
  onPrint,
  onCreateInvoice,
  onCreateCorrection,
  onRecordReminder,
  onOpenDocument,
  onRelinkDocument,
  onDelete,
}: Props) {
  return (
    <div className="flex flex-col gap-3 lg:items-end">
      <div className="flex flex-wrap items-center gap-2 lg:justify-end">
        {amountLabel ? (
          <p className="mr-2 font-semibold">{amountLabel}</p>
        ) : null}
        {statusOptions && onStatusChange ? (
          <select
            aria-label={`Status für ${item.title}`}
            className="h-9 rounded-md border bg-background px-2 text-sm"
            value={item.status}
            onChange={(event) => onStatusChange(event.target.value)}
          >
            {statusOptions.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        ) : null}
        {customers.length > 0 && onCustomerChange ? (
          <select
            aria-label={`Kunde für ${item.title}`}
            className="h-9 rounded-md border bg-background px-2 text-sm"
            value={item.customerId ?? ""}
            onChange={(event) => onCustomerChange(event.target.value)}
          >
            <option value="">Kein Kunde</option>
            {customers.map((customer) => (
              <option key={customer.id} value={customer.id}>
                {customer.title}
              </option>
            ))}
          </select>
        ) : null}
        {projects.length > 0 && onProjectChange ? (
          <select
            aria-label={`Projekt für ${item.title}`}
            className="h-9 rounded-md border bg-background px-2 text-sm"
            value={item.projectId ?? ""}
            onChange={(event) => onProjectChange(event.target.value)}
          >
            <option value="">Kein Projekt</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.title}
              </option>
            ))}
          </select>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2 lg:justify-end">
        {onEdit ? (
          <Button
            variant="outline"
            size="sm"
            aria-label={`Eintrag ${item.title} bearbeiten`}
            onClick={onEdit}
          >
            Bearbeiten
          </Button>
        ) : null}
        {onExport ? (
          <Button
            variant="outline"
            size="sm"
            aria-label={`Eintrag ${item.title} exportieren`}
            onClick={onExport}
          >
            <Download className="h-4 w-4" />
            Exportieren
          </Button>
        ) : null}
        {onDownloadPdf ? (
          <Button
            variant="outline"
            size="sm"
            aria-label={`PDF für ${item.title} herunterladen`}
            onClick={onDownloadPdf}
          >
            <Download className="h-4 w-4" />
            PDF herunterladen
          </Button>
        ) : null}
        {onValidateEInvoice ? (
          <Button
            variant="outline"
            size="sm"
            aria-label={`E-Rechnung ${item.title} prüfen`}
            onClick={onValidateEInvoice}
          >
            <FileCheck2 className="h-4 w-4" />
            E-Rechnung prüfen
          </Button>
        ) : null}
        {onOpenEInvoiceXml ? (
          <Button
            variant="outline"
            size="sm"
            aria-label={`E-Rechnungs-XML ${item.title} öffnen`}
            onClick={onOpenEInvoiceXml}
          >
            E-Rechnungs-XML
          </Button>
        ) : null}
        {onDownloadEInvoiceXml ? <>
          <Button variant="outline" size="sm" onClick={onDownloadEInvoiceXml}>
            <Download className="h-4 w-4" />
            XML herunterladen
          </Button>
          <PublicInvoiceValidatorLink size="sm" />
        </> : null}
        {onOpenEInvoiceReport ? (
          <Button
            variant="outline"
            size="sm"
            aria-label={`Prüfbericht für ${item.title} öffnen`}
            onClick={onOpenEInvoiceReport}
          >
            Prüfbericht
          </Button>
        ) : null}
        {onPrint ? (
          <Button
            variant="outline"
            size="sm"
            aria-label={`Eintrag ${item.title} Druckansicht öffnen`}
            onClick={onPrint}
          >
            <Printer className="h-4 w-4" />
            Druckansicht
          </Button>
        ) : null}
        {onCreateInvoice ? (
          <Button
            variant="outline"
            size="sm"
            aria-label={`Rechnung aus ${item.title} anlegen`}
            onClick={onCreateInvoice}
          >
            Rechnung anlegen
          </Button>
        ) : null}
        {onCreateCorrection ? (
          <Button
            variant="outline"
            size="sm"
            aria-label={`Gutschrift für ${item.title} anlegen`}
            onClick={onCreateCorrection}
          >
            Gutschrift anlegen
          </Button>
        ) : null}
        {onRecordReminder ? (
          <Button
            variant="outline"
            size="sm"
            aria-label={`Mahnung für ${item.title} erfassen`}
            onClick={onRecordReminder}
          >
            Mahnung erfassen
          </Button>
        ) : null}
        {onOpenDocument ? (
          <Button
            variant="outline"
            size="sm"
            aria-label={`Datei ${item.title} öffnen`}
            onClick={onOpenDocument}
          >
            Öffnen
          </Button>
        ) : null}
        {onRelinkDocument ? (
          <Button
            variant="outline"
            size="sm"
            aria-label={`Datei ${item.title} neu zuordnen`}
            onClick={onRelinkDocument}
          >
            Neu zuordnen
          </Button>
        ) : null}
        {onDelete ? (
          <Button
            variant="outline"
            size="sm"
            aria-label={`Eintrag ${item.title} löschen`}
            onClick={() => {
              if (window.confirm(`"${item.title}" wirklich löschen?`)) {
                onDelete();
              }
            }}
          >
            Löschen
          </Button>
        ) : null}
      </div>
    </div>
  );
}
