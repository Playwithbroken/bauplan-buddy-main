import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getAppointmentSummary } from "@/domain/appointments";
import type { WorkspaceItem } from "@/domain/workspace";

type ModuleKind =
  | "projects"
  | "customers"
  | "quotes"
  | "invoices"
  | "appointments"
  | "documents";

type Props = {
  kind: ModuleKind;
  projects?: WorkspaceItem[];
  customers?: WorkspaceItem[];
  quotes?: WorkspaceItem[];
  invoices?: WorkspaceItem[];
  appointments?: WorkspaceItem[];
  documents?: WorkspaceItem[];
  formatAmount: (value?: number) => string | undefined;
  getQuoteDisplayAmount?: (item: WorkspaceItem) => number | null;
  getInvoiceDisplayAmount?: (item: WorkspaceItem) => number | null;
  isInvoiceOverdue?: (item: WorkspaceItem) => boolean;
  isFinalizedInvoice?: (item: WorkspaceItem) => boolean;
};

function StatGrid({ stats }: { stats: [string, number][] }) {
  return (
    <CardContent className="grid gap-3 sm:grid-cols-3">
      {stats.map(([label, value]) => (
        <div key={label} className="rounded-md border bg-background p-3">
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="mt-1 text-2xl font-semibold">{value}</p>
        </div>
      ))}
    </CardContent>
  );
}

export default function DesktopModuleSummary({
  kind,
  projects = [],
  customers = [],
  quotes = [],
  invoices = [],
  appointments = [],
  documents = [],
  formatAmount,
  getQuoteDisplayAmount,
  getInvoiceDisplayAmount,
  isInvoiceOverdue,
  isFinalizedInvoice,
}: Props) {
  if (kind === "projects") {
    const active = projects.filter((item) => item.status === "Aktiv").length;
    const paused = projects.filter((item) => item.status === "Pausiert").length;
    const completed = projects.filter(
      (item) => item.status === "Abgeschlossen",
    ).length;
    const projectVolume = projects.reduce(
      (sum, item) => sum + (item.amount ?? 0),
      0,
    );
    const newestProject = projects[0];
    const linkedProjects = projects.filter((item) => item.customerId).length;

    return (
      <section className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Projektstatus</CardTitle>
            <p className="text-sm text-muted-foreground">
              Lokaler Überblick über aktive, pausierte und abgeschlossene
              Projekte.
            </p>
          </CardHeader>
          <StatGrid
            stats={[
              ["Aktiv", active],
              ["Pausiert", paused],
              ["Abgeschlossen", completed],
            ]}
          />
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Projektkontext</CardTitle>
            <p className="text-sm text-muted-foreground">
              Projektvolumen, Kundenzuordnung und letzter Bearbeitungsstand.
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="rounded-md border bg-background p-3">
              <p className="text-sm text-muted-foreground">
                Lokales Projektvolumen
              </p>
              <p className="mt-1 text-2xl font-semibold">
                {formatAmount(projectVolume) ?? "0 €"}
              </p>
            </div>
            <div className="rounded-md border bg-background p-3">
              <p className="text-sm text-muted-foreground">
                Mit Kunde verknüpft
              </p>
              <p className="mt-1 text-2xl font-semibold">{linkedProjects}</p>
              <p className="text-xs text-muted-foreground">
                {customers.length} Kunden lokal verfügbar
              </p>
            </div>
            {newestProject ? (
              <div className="rounded-md bg-muted p-3 text-sm">
                <p className="font-medium">Zuletzt oben in der Liste</p>
                <p className="text-muted-foreground">
                  {newestProject.id} - Status {newestProject.status}
                </p>
              </div>
            ) : (
              <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
                Noch kein Projekt vorhanden.
              </p>
            )}
          </CardContent>
        </Card>
      </section>
    );
  }

  if (kind === "customers") {
    const active = customers.filter((item) => item.status === "Aktiv").length;
    const prospects = customers.filter(
      (item) => item.status === "Interessent",
    ).length;
    const archived = customers.filter(
      (item) => item.status === "Archiviert",
    ).length;
    const linkedProjects = projects.filter((item) => item.customerId).length;
    const linkedQuotes = quotes.filter((item) => item.customerId).length;

    return (
      <section className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Kundenstatus</CardTitle>
            <p className="text-sm text-muted-foreground">
              Lokale Kundenbasis für Projekte und Angebote.
            </p>
          </CardHeader>
          <StatGrid
            stats={[
              ["Aktiv", active],
              ["Interessent", prospects],
              ["Archiviert", archived],
            ]}
          />
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Beziehungen</CardTitle>
            <p className="text-sm text-muted-foreground">
              Verknüpfte Projekte und Angebote bleiben lokal nachvollziehbar.
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
              <div className="rounded-md border bg-background p-3">
                <p className="text-sm text-muted-foreground">
                  Lokale Projekte
                </p>
                <p className="mt-1 text-2xl font-semibold">
                  {linkedProjects}
                </p>
              </div>
              <div className="rounded-md border bg-background p-3">
                <p className="text-sm text-muted-foreground">
                  Lokale Angebote
                </p>
                <p className="mt-1 text-2xl font-semibold">{linkedQuotes}</p>
              </div>
            </div>
            <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">
              Kundendaten bleiben lokal gespeichert und sind nach Reload oder
              Desktop-Neustart weiter verfügbar.
            </p>
          </CardContent>
        </Card>
      </section>
    );
  }

  if (kind === "quotes") {
    const draft = quotes.filter((item) => item.status === "Entwurf").length;
    const sent = quotes.filter((item) => item.status === "Gesendet").length;
    const accepted = quotes.filter(
      (item) => item.status === "Angenommen",
    ).length;
    const quoteVolume = quotes.reduce(
      (sum, item) => sum + (getQuoteDisplayAmount?.(item) ?? 0),
      0,
    );
    const linkedQuotes = quotes.filter(
      (item) => item.customerId || item.projectId,
    ).length;

    return (
      <section className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Angebotspipeline</CardTitle>
            <p className="text-sm text-muted-foreground">
              Lokale Angebotsstände von Entwurf bis Annahme.
            </p>
          </CardHeader>
          <StatGrid
            stats={[
              ["Entwurf", draft],
              ["Gesendet", sent],
              ["Angenommen", accepted],
            ]}
          />
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Ausgabe & Kontext</CardTitle>
            <p className="text-sm text-muted-foreground">
              Angebote können lokal als Exportdatei gesichert werden.
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="rounded-md border bg-background p-3">
              <p className="text-sm text-muted-foreground">
                Lokales Angebotsvolumen
              </p>
              <p className="mt-1 text-2xl font-semibold">
                {formatAmount(quoteVolume) ?? "0 €"}
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
              <div className="rounded-md bg-muted p-3 text-sm">
                <p className="font-medium">Verknüpfte Angebote</p>
                <p className="text-muted-foreground">
                  {linkedQuotes} mit Kunde oder Projekt. Basis:{" "}
                  {customers.length} Kunden, {projects.length} Projekte.
                </p>
              </div>
              <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">
                Die lokale Druckansicht und Exportdatei sind für die
                Vorabprüfung verfügbar.
              </p>
            </div>
          </CardContent>
        </Card>
      </section>
    );
  }

  if (kind === "invoices") {
    const open = invoices.filter((item) => item.status === "Offen");
    const paid = invoices.filter((item) => item.status === "Bezahlt").length;
    const exported = invoices.filter(
      (item) => item.status === "Exportiert",
    ).length;
    const finalized = invoices.filter(
      (item) => isFinalizedInvoice?.(item),
    ).length;
    const overdue = invoices.filter((item) => isInvoiceOverdue?.(item)).length;
    const openVolume = open.reduce(
      (sum, item) => sum + (getInvoiceDisplayAmount?.(item) ?? 0),
      0,
    );
    const totalVolume = invoices.reduce(
      (sum, item) => sum + (getInvoiceDisplayAmount?.(item) ?? 0),
      0,
    );
    const linkedInvoices = invoices.filter(
      (item) => item.customerId || item.projectId,
    ).length;

    return (
      <section className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Rechnungsstatus</CardTitle>
            <p className="text-sm text-muted-foreground">
              Lokale Ausgangsrechnungen mit Status, Summen und Kontext.
            </p>
          </CardHeader>
          <StatGrid
            stats={[
              ["Offen", open.length],
              ["Bezahlt", paid],
              ["Exportiert", exported],
              ["Finalisiert", finalized],
              ["Überfällig", overdue],
            ]}
          />
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Druck & Summen</CardTitle>
            <p className="text-sm text-muted-foreground">
              Rechnungen nutzen das lokale Drucklayout mit Briefkopf und
              Brieffuß.
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
              <div className="rounded-md border bg-background p-3">
                <p className="text-sm text-muted-foreground">Offene Summe</p>
                <p className="mt-1 text-2xl font-semibold">
                  {formatAmount(openVolume) ?? "0 €"}
                </p>
              </div>
              <div className="rounded-md border bg-background p-3">
                <p className="text-sm text-muted-foreground">
                  Rechnungsvolumen
                </p>
                <p className="mt-1 text-2xl font-semibold">
                  {formatAmount(totalVolume) ?? "0 €"}
                </p>
              </div>
            </div>
            <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">
              Verknüpft: {linkedInvoices} Rechnungen. Grundlage lokal
              verfügbar: {customers.length} Kunden, {quotes.length} Angebote und{" "}
              {projects.length} Projekte. Die lokale Druckansicht nutzt das
              gespeicherte Drucklayout.
            </p>
          </CardContent>
        </Card>
      </section>
    );
  }

  if (kind === "appointments") {
    const appointmentSummary = getAppointmentSummary(appointments);
    const planned = appointments.filter((item) => item.status === "Geplant");
    const nextAppointment = planned
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date))[0];

    return (
      <section className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Terminstatus</CardTitle>
            <p className="text-sm text-muted-foreground">
              Lokale Terminplanung mit Projekt- und Kundenbezug.
            </p>
          </CardHeader>
          <StatGrid
            stats={[
              ["Geplant", appointmentSummary.planned],
              ["Erledigt", appointmentSummary.completed],
              ["Abgesagt", appointmentSummary.canceled],
            ]}
          />
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Nächster Termin</CardTitle>
            <p className="text-sm text-muted-foreground">
              Der nächste geplante Termin bleibt direkt sichtbar.
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            {nextAppointment ? (
              <div className="rounded-md border bg-background p-3">
                <p className="text-sm text-muted-foreground">
                  Als nächstes geplant
                </p>
                <p className="mt-1 font-semibold">{nextAppointment.title}</p>
                <p className="text-sm text-muted-foreground">
                  {nextAppointment.date} - {nextAppointment.subtitle}
                </p>
              </div>
            ) : (
              <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
                Kein geplanter Termin vorhanden.
              </p>
            )}
            <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">
              Verknüpft: {appointmentSummary.linked} Termine. Basis:{" "}
              {projects.length} Projekte und {customers.length} Kunden.
            </p>
          </CardContent>
        </Card>
      </section>
    );
  }

  const available = documents.filter(
    (item) => item.status === "Verfügbar",
  ).length;
  const checked = documents.filter((item) => item.status === "Geprüft").length;
  const archived = documents.filter(
    (item) => item.status === "Archiviert",
  ).length;
  const imported = documents.filter(
    (item) => item.documentSource === "imported",
  ).length;
  const linked = documents.filter(
    (item) => item.documentSource === "linked",
  ).length;
  const missing = documents.filter((item) => item.missing).length;
  const assigned = documents.filter(
    (item) => item.projectId || item.customerId,
  ).length;

  return (
    <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Dokumentenstatus</CardTitle>
          <p className="text-sm text-muted-foreground">
            Lokale Dokumenteinträge. Dateien können importiert oder mit ihrem
            bestehenden Speicherort verlinkt werden.
          </p>
        </CardHeader>
        <StatGrid
          stats={[
            ["Verfügbar", available],
            ["Geprüft", checked],
            ["Archiviert", archived],
          ]}
        />
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Lokale Dateien</CardTitle>
          <p className="text-sm text-muted-foreground">
            Importierte Dateien werden in den Bauplan-Buddy-Ordner kopiert;
            verlinkte Dateien bleiben am Originalspeicherort.
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            <div className="rounded-md border bg-background p-3">
              <p className="text-sm text-muted-foreground">Importiert</p>
              <p className="mt-1 text-2xl font-semibold">{imported}</p>
            </div>
            <div className="rounded-md border bg-background p-3">
              <p className="text-sm text-muted-foreground">Verlinkt</p>
              <p className="mt-1 text-2xl font-semibold">{linked}</p>
            </div>
          </div>
          <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">
            Datei fehlt: {missing}. Zugeordnet: {assigned}. Backups sichern
            verfügbare lokale Datei-Inhalte mit.
          </p>
        </CardContent>
      </Card>
    </section>
  );
}
