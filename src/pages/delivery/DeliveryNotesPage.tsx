import React from "react";
import { LayoutWithSidebar } from "@/components/LayoutWithSidebar";
import { DeliveryNoteDialog, DeliveryNoteManager } from "@/components/delivery";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Download, FileText, Plus, Printer } from "lucide-react";
import { useDeliveryNotesPageState } from "@/components/delivery/useDeliveryNotesPageState";

const DeliveryNotesPage: React.FC = () => {
  const {
    isDialogOpen,
    setIsDialogOpen,
    deliveryNotes,
    selectedNote,
    selectedNoteId,
    isLoading,
    loadError,
    hasNotes,
    loadDeliveryNotes,
    handleDeliveryNoteSaved,
    openCreateDeliveryNote,
    handleSelectDeliveryNote,
    handleDownloadPdf,
    handlePrintSelected,
  } = useDeliveryNotesPageState();

  return (
    <LayoutWithSidebar
      breadcrumbItems={[
        { label: "Home", href: "/dashboard" },
        { label: "Lieferscheine" },
      ]}
    >
      <div className="mx-auto flex min-h-screen w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-3xl space-y-2">
            <h1 className="text-3xl font-semibold tracking-tight">
              Lieferscheine
            </h1>
            <p className="text-sm text-muted-foreground sm:text-base">
              Verwalten Sie Lieferscheine inklusive Status, Export und Druck.
            </p>
          </div>
          <Button
            size="sm"
            onClick={openCreateDeliveryNote}
            className="w-full sm:w-auto"
          >
            <Plus className="mr-2 h-4 w-4" />
            Neuer Lieferschein
          </Button>
        </header>

        <Card className="border-dashed border-primary/30 bg-primary/5 text-sm dark:border-primary/30 dark:bg-primary/10">
          <CardHeader className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2 text-base">
                <FileText className="h-4 w-4" />
                {selectedNote
                  ? selectedNote.number
                  : "Kein Lieferschein ausgewählt"}
              </CardTitle>
              <CardDescription>
                {selectedNote
                  ? `Zuletzt aktualisiert am ${new Date(
                      selectedNote.updatedAt
                    ).toLocaleDateString("de-DE")} um ${new Date(
                      selectedNote.updatedAt
                    ).toLocaleTimeString("de-DE")}`
                  : "Wählen Sie einen Lieferschein aus der Tabelle, um Details und Aktionen anzuzeigen."}
              </CardDescription>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                variant="outline"
                size="sm"
                onClick={handlePrintSelected}
                disabled={!selectedNote}
                className="w-full sm:w-auto"
              >
                <Printer className="mr-2 h-4 w-4" />
                Drucken
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleDownloadPdf}
                disabled={!selectedNote}
                className="w-full sm:w-auto"
              >
                <Download className="mr-2 h-4 w-4" />
                PDF speichern
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {selectedNote ? (
              <div className="grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Kunde
                  </p>
                  <p className="font-medium">{selectedNote.customerName}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Projekt
                  </p>
                  <p className="font-medium">{selectedNote.projectName || "-"}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Datum
                  </p>
                  <p className="font-medium">
                    {new Date(selectedNote.date).toLocaleDateString("de-DE")}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Positionen
                  </p>
                  <p className="font-medium">{selectedNote.items.length}</p>
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Noch kein Lieferschein ausgewählt. Wählen Sie einen Eintrag aus
                der Liste aus.
              </p>
            )}
          </CardContent>
        </Card>

        {loadError && (
          <Alert variant="destructive">
            <AlertTitle>Fehler beim Laden</AlertTitle>
            <AlertDescription>{loadError}</AlertDescription>
          </Alert>
        )}

        <DeliveryNoteManager
          deliveryNotes={deliveryNotes}
          isLoading={isLoading}
          onCreateDeliveryNote={openCreateDeliveryNote}
          onRefresh={loadDeliveryNotes}
          onSelectDeliveryNote={handleSelectDeliveryNote}
          selectedDeliveryNoteId={selectedNoteId}
        />

        {!hasNotes && !isLoading && (
          <div className="rounded-lg border border-dashed border-muted-foreground/40 bg-muted/20 px-4 py-6 text-center text-sm text-muted-foreground sm:px-6">
            Noch keine Lieferscheine vorhanden. Legen Sie über &quot;Neuer
            Lieferschein&quot; den ersten Datensatz an.
          </div>
        )}
      </div>

      <DeliveryNoteDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        onDeliveryNoteSaved={handleDeliveryNoteSaved}
      />
    </LayoutWithSidebar>
  );
};

export default DeliveryNotesPage;
