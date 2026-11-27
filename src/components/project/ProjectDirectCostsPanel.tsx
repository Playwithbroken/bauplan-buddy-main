import { useMemo, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  buildProjectDirectCostComparison,
  projectDirectCostCategories,
  projectDirectCostCategoryLabels,
} from "@/domain/projectDirectCosts";
import { buildProjectCostControlling } from "@/domain/projectCostControlling";
import { buildProjectBillingControlling } from "@/domain/projectBillingControlling";
import type { PurchaseOrder } from "@/domain/operations";
import type {
  ProjectDirectCostCategory,
  ProjectDirectCostEntry,
  ProjectTimeEntry,
  WorkspaceItem,
} from "@/domain/workspace";

type Props = {
  mode: "entries" | "comparison";
  project: WorkspaceItem;
  invoices?: WorkspaceItem[];
  entries: ProjectDirectCostEntry[];
  timeEntries: ProjectTimeEntry[];
  purchaseOrders?: PurchaseOrder[];
  onSave: (entry: ProjectDirectCostEntry) => boolean;
  onDelete: (entryId: string) => boolean;
};

const currency = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
});

function emptyEntry(project: WorkspaceItem): ProjectDirectCostEntry {
  const now = new Date().toISOString();
  return {
    id: "",
    projectId: project.id,
    phaseId: project.projectPhases?.[0]?.id ?? "",
    category: "material",
    documentDate: now.slice(0, 10),
    netAmount: 0,
    description: "",
    supplier: "",
    reference: "",
    createdAt: now,
    updatedAt: now,
  };
}

export default function ProjectDirectCostsPanel({
  mode,
  project,
  invoices = [],
  entries,
  timeEntries,
  purchaseOrders = [],
  onSave,
  onDelete,
}: Props) {
  const phases = project.projectPhases ?? [];
  const projectEntries = useMemo(
    () => entries.filter((entry) => entry.projectId === project.id),
    [entries, project.id],
  );
  const comparison = useMemo(
    () => buildProjectDirectCostComparison(project, projectEntries),
    [project, projectEntries],
  );
  const controlling = useMemo(
    () => buildProjectCostControlling(project, timeEntries, projectEntries, purchaseOrders),
    [project, projectEntries, purchaseOrders, timeEntries],
  );
  const billing = useMemo(
    () => buildProjectBillingControlling(project, invoices),
    [invoices, project],
  );
  const [draft, setDraft] = useState<ProjectDirectCostEntry | null>(null);
  const [deleteEntry, setDeleteEntry] =
    useState<ProjectDirectCostEntry | null>(null);

  if (mode === "comparison") {
    return (
      <section className="mt-4 space-y-3" aria-labelledby="direct-cost-comparison">
        <div>
          <h3 id="direct-cost-comparison" className="font-semibold">
            Direktkosten Plan/Ist
          </h3>
          <p className="text-sm text-muted-foreground">
            Nettowerte für Material, Geräte und Fremdleistungen. Eine Abweichung
            wird erst bei vollständig gepflegten Phasenbudgets berechnet.
          </p>
        </div>
        <div className="space-y-2 rounded-md border bg-muted/20 p-4 text-sm">
          <p className="font-medium">Projektdeckungsrechnung</p>
          <p className="text-muted-foreground">
            Der Auftragswert ist netto. Laufende Projekte zeigen Ist-Kosten
            bisher, aber noch keinen endgültigen Ist-Deckungsbeitrag.
          </p>
          {!controlling.plannedCostComplete ? (
            <p role="alert">
              Planwerte sind unvollständig. Fehlende Stundensätze oder
              Phasenbudgets werden nicht als 0 Euro gewertet.
            </p>
          ) : null}
        </div>
        <div className="grid border-y bg-muted/10 sm:grid-cols-2 xl:grid-cols-3">
          <div className="p-3">
            <p className="text-xs text-muted-foreground">Auftragswert netto</p>
            <p className="text-xl font-semibold">
              {controlling.contractNet === null
                ? "Nicht angegeben"
                : currency.format(controlling.contractNet)}
            </p>
          </div>
          <div className="p-3">
            <p className="text-xs text-muted-foreground">Plankosten</p>
            <p className="text-xl font-semibold">
              {currency.format(controlling.plannedCostRecorded)}
            </p>
            {!controlling.plannedCostComplete ? (
              <p className="text-xs text-muted-foreground">Teilbewertet</p>
            ) : null}
          </div>
          <div className="p-3">
            <p className="text-xs text-muted-foreground">Plan-Deckungsbeitrag</p>
            <p className="text-xl font-semibold">
              {controlling.plannedContributionNet === null
                ? "Nicht verfügbar"
                : currency.format(controlling.plannedContributionNet)}
            </p>
            {controlling.plannedMarginPercent !== null ? (
              <p className="text-xs text-muted-foreground">
                {controlling.plannedMarginPercent.toLocaleString("de-DE")} % Marge
              </p>
            ) : null}
          </div>
          <div className="p-3">
            <p className="text-xs text-muted-foreground">Ist-Kosten bisher</p>
            <p className="text-xl font-semibold">
              {currency.format(controlling.actualCostRecorded)}
            </p>
            {!controlling.actualCostComplete ? (
              <p className="text-xs text-muted-foreground">Teilbewertet</p>
            ) : null}
          </div>
          <div className="p-3">
            <p className="text-xs text-muted-foreground">Kostenverbrauch</p>
            <p className="text-xl font-semibold">
              {controlling.costConsumptionPercent === null
                ? "Nicht verfügbar"
                : `${controlling.costConsumptionPercent.toLocaleString("de-DE")} %`}
            </p>
          </div>
          <div className="p-3">
            <p className="text-xs text-muted-foreground">Ist-Deckungsbeitrag</p>
            <p className="text-xl font-semibold">
              {controlling.actualContributionNet === null
                ? controlling.projectComplete
                  ? "Nicht verfügbar"
                  : "Nach Projektabschluss"
                : currency.format(controlling.actualContributionNet)}
            </p>
            {controlling.actualMarginPercent !== null ? (
              <p className="text-xs text-muted-foreground">
                {controlling.actualMarginPercent.toLocaleString("de-DE")} % Marge
              </p>
            ) : null}
          </div>
        </div>
        <section className="space-y-2 rounded-md border bg-muted/20 p-4 text-sm" aria-labelledby="procurement-forecast">
          <h3 id="procurement-forecast" className="font-medium">Beschaffung und Kostenprognose</h3>
          <p className="text-muted-foreground">
            Gebuchte Wareneingänge werden über ihre Bestellreferenz mit den
            Direktkosten abgeglichen. Das offene Obligo erhöht die Prognose,
            sobald eine Bestellung freigegeben ist.
          </p>
          {controlling.procurementUnpostedReceivedNet > 0 ? (
            <p role="alert">
              {currency.format(controlling.procurementUnpostedReceivedNet)} aus
              Wareneingängen sind noch keiner Direktkostenbuchung mit
              Bestellreferenz zugeordnet.
            </p>
          ) : null}
        </section>
        <div className="grid border-y bg-muted/10 sm:grid-cols-2 xl:grid-cols-4" aria-label="Projekt-Kostenprognose aus Beschaffung">
          <div className="p-3">
            <p className="text-xs text-muted-foreground">Wareneingang netto</p>
            <p className="text-xl font-semibold">{currency.format(controlling.procurementReceivedNet)}</p>
          </div>
          <div className="p-3">
            <p className="text-xs text-muted-foreground">Offenes Bestellobligo</p>
            <p className="text-xl font-semibold">{currency.format(controlling.procurementCommitmentNet)}</p>
            {controlling.procurementPendingApprovalNet > 0 ? (
              <p className="text-xs text-muted-foreground">
                Zusätzlich {currency.format(controlling.procurementPendingApprovalNet)} zur Freigabe
              </p>
            ) : null}
          </div>
          <div className="p-3">
            <p className="text-xs text-muted-foreground">Kostenprognose netto</p>
            <p className="text-xl font-semibold">{currency.format(controlling.forecastCostRecorded)}</p>
          </div>
          <div className="p-3">
            <p className="text-xs text-muted-foreground">Prognose-Deckungsbeitrag</p>
            <p className="text-xl font-semibold">
              {controlling.forecastContributionNet === null
                ? "Nicht verfügbar"
                : currency.format(controlling.forecastContributionNet)}
            </p>
            {controlling.forecastMarginPercent !== null ? (
              <p className="text-xs text-muted-foreground">
                {controlling.forecastMarginPercent.toLocaleString("de-DE")} % Prognosemarge
              </p>
            ) : null}
          </div>
        </div>
        <section
          className="space-y-2 rounded-md border bg-muted/20 p-4 text-sm"
          aria-labelledby="project-billing-status"
        >
          <h3 id="project-billing-status" className="font-medium">
            Abrechnungsstand
          </h3>
          <p className="text-muted-foreground">
            Nur finalisierte, diesem Projekt zugeordnete Rechnungen werden
            netto berücksichtigt. Gutschriften mindern den Rechnungsstand.
          </p>
          {billing.incompleteInvoiceCount > 0 ? (
            <p role="alert">
              {billing.incompleteInvoiceCount} finalisierte Rechnung(en) haben
              keinen belastbaren Nettobetrag und fehlen in dieser Auswertung.
            </p>
          ) : null}
        </section>
        <div
          className="grid border-y bg-muted/10 sm:grid-cols-2 xl:grid-cols-4"
          aria-label="Projekt-Abrechnungsstand"
        >
          <div className="p-3">
            <p className="text-xs text-muted-foreground">Fakturiert netto</p>
            <p className="text-xl font-semibold">
              {currency.format(billing.billedNet)}
            </p>
            <p className="text-xs text-muted-foreground">
              {billing.finalizedInvoiceCount} finalisierte Rechnung(en)
              {billing.billingPercent === null
                ? ""
                : ` · ${billing.billingPercent.toLocaleString("de-DE")} % des Auftragswerts`}
            </p>
          </div>
          <div className="p-3">
            <p className="text-xs text-muted-foreground">Bezahlt netto</p>
            <p className="text-xl font-semibold">
              {currency.format(billing.paidNet)}
            </p>
            <p className="text-xs text-muted-foreground">
              Lokale Zahlungsbestätigungen
            </p>
          </div>
          <div className="p-3">
            <p className="text-xs text-muted-foreground">Offen netto</p>
            <p className="text-xl font-semibold">
              {currency.format(billing.openNet)}
            </p>
            <p className="text-xs text-muted-foreground">
              {billing.openInvoiceCount} offene Rechnung(en)
            </p>
          </div>
          <div className="p-3">
            <p className="text-xs text-muted-foreground">
              {billing.overbilledNet > 0
                ? "Überfakturiert netto"
                : "Noch nicht fakturiert netto"}
            </p>
            <p className="text-xl font-semibold">
              {billing.unbilledNet === null
                ? "Nicht verfügbar"
                : currency.format(
                    billing.overbilledNet > 0
                      ? billing.overbilledNet
                      : billing.unbilledNet,
                  )}
            </p>
            {billing.overpaidNet > 0 ? (
              <p className="text-xs text-muted-foreground">
                Überzahlung/Guthaben: {currency.format(billing.overpaidNet)}
              </p>
            ) : null}
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          Der Abrechnungsstand ist lokales Projektcontrolling und ersetzt keine
          Buchhaltung. Teilzahlungen und ausgezahlte Gutschriften werden im
          aktuellen Datenmodell noch nicht getrennt geführt.
        </p>
        <div className="overflow-x-auto rounded-md border">
          <table
            className="w-full min-w-[650px] text-sm"
            aria-label="Plan-Ist-Direktkosten"
          >
            <thead className="bg-muted text-left">
              <tr>
                <th className="p-3">Kostenart</th>
                <th className="p-3 text-right">Plan netto</th>
                <th className="p-3 text-right">Ist netto</th>
                <th className="p-3 text-right">Abweichung</th>
                <th className="p-3">Budgetabdeckung</th>
              </tr>
            </thead>
            <tbody>
              {comparison.map((row) => (
                <tr key={row.category} className="border-t">
                  <td className="p-3 font-medium">
                    {projectDirectCostCategoryLabels[row.category]}
                  </td>
                  <td className="p-3 text-right">{currency.format(row.plannedNet)}</td>
                  <td className="p-3 text-right">{currency.format(row.actualNet)}</td>
                  <td className="p-3 text-right">
                    {row.varianceNet === null
                      ? "Noch offen"
                      : currency.format(row.varianceNet)}
                  </td>
                  <td className="p-3">
                    <Badge
                      variant={
                        row.budgetedPhaseCount === row.phaseCount
                          ? "outline"
                          : "secondary"
                      }
                    >
                      {row.budgetedPhaseCount} von {row.phaseCount} Phasen
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  const submit = () => {
    if (!draft) return;
    if (onSave(draft)) setDraft(null);
  };

  return (
    <section className="mt-4 space-y-3" aria-labelledby="direct-cost-entries">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id="direct-cost-entries" className="font-semibold">
            Material, Geräte und Fremdleistungen
          </h3>
          <p className="max-w-3xl text-sm text-muted-foreground">
            Nettokosten zur Projektnachkalkulation erfassen. Diese Einträge
            ersetzen keine Buchhaltung und kein revisionssicheres Belegarchiv.
          </p>
        </div>
        <Button type="button" onClick={() => setDraft(emptyEntry(project))}>
          <Plus className="mr-2 h-4 w-4" />
          Kosten erfassen
        </Button>
      </div>
      {!projectEntries.length ? (
        <p className="rounded-md border border-dashed p-5 text-sm text-muted-foreground">
          Noch keine Material-, Geräte- oder Fremdleistungskosten erfasst.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-md border">
          <table
            className="w-full min-w-[760px] text-sm"
            aria-label="Erfasste Direktkosten"
          >
            <thead className="bg-muted text-left">
              <tr>
                <th className="p-3">Datum</th>
                <th className="p-3">Kostenart</th>
                <th className="p-3">Beschreibung</th>
                <th className="p-3">Phase</th>
                <th className="p-3 text-right">Netto</th>
                <th className="p-3 text-right">Aktionen</th>
              </tr>
            </thead>
            <tbody>
              {projectEntries.map((entry) => (
                <tr key={entry.id} className="border-t align-top">
                  <td className="p-3">{entry.documentDate}</td>
                  <td className="p-3">
                    {projectDirectCostCategoryLabels[entry.category]}
                  </td>
                  <td className="p-3">
                    <span className="block font-medium">{entry.description}</span>
                    {entry.supplier || entry.reference ? (
                      <span className="block text-xs text-muted-foreground">
                        {[entry.supplier, entry.reference].filter(Boolean).join(" · ")}
                      </span>
                    ) : null}
                  </td>
                  <td className="p-3">
                    {phases.find((phase) => phase.id === entry.phaseId)?.name ??
                      entry.phaseId}
                  </td>
                  <td className="p-3 text-right font-medium">
                    {currency.format(entry.netAmount)}
                  </td>
                  <td className="p-3">
                    <div className="flex justify-end gap-1">
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label={`${entry.description} bearbeiten`}
                        onClick={() => setDraft(entry)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label={`${entry.description} löschen`}
                        onClick={() => setDeleteEntry(entry)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={Boolean(draft)} onOpenChange={(open) => !open && setDraft(null)}>
        <DialogContent
          autosave={false}
          disableMotionTransform
          draggable={false}
          resizable={false}
          className="min-w-0 max-h-[calc(100dvh-1rem)]"
          style={{ width: "calc(100vw - 16px)", maxWidth: "36rem" }}
        >
          <DialogHeader>
            <DialogTitle>
              {draft?.id ? "Direktkosten bearbeiten" : "Direktkosten erfassen"}
            </DialogTitle>
            <DialogDescription>
              Kostenart, Projektphase, Leistungsdatum und Nettobetrag dokumentieren.
            </DialogDescription>
          </DialogHeader>
          {draft ? (
            <div className="grid gap-4 overflow-y-auto px-1 sm:grid-cols-2">
              <label className="space-y-1 text-sm font-medium">
                Kostenart
                <select
                  aria-label="Kostenart"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  value={draft.category}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      category: event.target.value as ProjectDirectCostCategory,
                    })
                  }
                >
                  {projectDirectCostCategories.map((category) => (
                    <option key={category} value={category}>
                      {projectDirectCostCategoryLabels[category]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-sm font-medium">
                Leistungsdatum
                <Input
                  type="date"
                  value={draft.documentDate}
                  onChange={(event) =>
                    setDraft({ ...draft, documentDate: event.target.value })
                  }
                />
              </label>
              <label className="space-y-1 text-sm font-medium sm:col-span-2">
                Projektphase
                <select
                  aria-label="Projektphase für Direktkosten"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  value={draft.phaseId}
                  onChange={(event) =>
                    setDraft({ ...draft, phaseId: event.target.value })
                  }
                >
                  {phases.map((phase) => (
                    <option key={phase.id} value={phase.id}>{phase.name}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-sm font-medium sm:col-span-2">
                Beschreibung
                <Input
                  required
                  maxLength={200}
                  value={draft.description}
                  onChange={(event) =>
                    setDraft({ ...draft, description: event.target.value })
                  }
                  placeholder="z. B. Stahlprofile für Treppengeländer"
                />
              </label>
              <label className="space-y-1 text-sm font-medium">
                Nettobetrag
                <Input
                  aria-label="Nettobetrag"
                  type="number"
                  min={0.01}
                  max={1_000_000_000}
                  step={0.01}
                  value={draft.netAmount || ""}
                  onChange={(event) =>
                    setDraft({ ...draft, netAmount: Number(event.target.value) })
                  }
                />
              </label>
              <label className="space-y-1 text-sm font-medium">
                Lieferant
                <Input
                  maxLength={120}
                  value={draft.supplier ?? ""}
                  onChange={(event) =>
                    setDraft({ ...draft, supplier: event.target.value })
                  }
                />
              </label>
              <label className="space-y-1 text-sm font-medium sm:col-span-2">
                Referenz oder Belegnummer
                <Input
                  maxLength={80}
                  value={draft.reference ?? ""}
                  onChange={(event) =>
                    setDraft({ ...draft, reference: event.target.value })
                  }
                />
              </label>
            </div>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDraft(null)}>
              Abbrechen
            </Button>
            <Button
              type="button"
              onClick={submit}
              disabled={
                !draft?.phaseId ||
                !draft.documentDate ||
                !draft.description.trim() ||
                !(draft.netAmount > 0)
              }
            >
              Speichern
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(deleteEntry)}
        onOpenChange={(open) => !open && setDeleteEntry(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Direktkosten löschen?</DialogTitle>
            <DialogDescription>
              Der Eintrag wird dauerhaft aus den lokalen Projektdaten entfernt.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDeleteEntry(null)}>
              Abbrechen
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                if (deleteEntry && onDelete(deleteEntry.id)) setDeleteEntry(null);
              }}
            >
              Löschen
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
