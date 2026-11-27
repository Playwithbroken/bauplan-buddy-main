import { FolderPlus } from "lucide-react";
import { Link } from "react-router-dom";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  previewQuoteProjectConversion,
} from "@/domain/quoteProjectConversion";
import type { WorkspaceItem } from "@/domain/workspace";

type Props = {
  quote: WorkspaceItem;
  projects: WorkspaceItem[];
  customers: WorkspaceItem[];
  nextProjectId: string;
  today: string;
  formatAmount: (value?: number | null) => string | null;
  onConfirm: (quoteId: string) => boolean;
  blockReason?: string | null;
  disabled?: boolean;
};

export default function QuoteProjectConversionDialog({
  quote,
  projects,
  customers,
  nextProjectId,
  today,
  formatAmount,
  onConfirm,
  blockReason,
  disabled = false,
}: Props) {
  const preview = previewQuoteProjectConversion(
    quote,
    projects,
    nextProjectId,
    today,
  );
  const customer = customers.find((item) => item.id === quote.customerId);

  if (preview.reason === "already_converted") {
    return (
      <Button className="mt-2 h-8" size="sm" variant="outline" asChild>
        <Link to="/projects">Projekt öffnen</Link>
      </Button>
    );
  }
  if (!preview.eligible || !preview.project) return null;

  const project = preview.project;
  const totalHours =
    (project.constructionHours ?? 0) +
    (project.workshopHours ?? 0) +
    (project.assemblyHours ?? 0);

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button className="mt-2 h-8" size="sm" disabled={disabled}>
          <FolderPlus className="mr-2 h-4 w-4" />
          Als Projekt übernehmen
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Angebot als Projekt übernehmen?</AlertDialogTitle>
          <AlertDialogDescription>
            Prüfen Sie die Projektdaten. Das Angebot bleibt danach in der
            Pipeline sichtbar und wird mit dem neuen Projekt verknüpft.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 border-y py-4 text-sm">
          <dt className="text-muted-foreground">Projektnummer</dt>
          <dd className="font-medium">{project.id}</dd>
          <dt className="text-muted-foreground">Projekt</dt>
          <dd className="max-w-64 text-right font-medium">{project.title}</dd>
          <dt className="text-muted-foreground">Kunde</dt>
          <dd className="max-w-64 text-right">{customer?.title ?? "Nicht zugeordnet"}</dd>
          <dt className="text-muted-foreground">Auftragswert</dt>
          <dd>{formatAmount(project.amount) ?? "Nicht angegeben"}</dd>
          <dt className="text-muted-foreground">Ausführung</dt>
          <dd>
            {project.executionStart ?? "offen"} bis{" "}
            {project.executionEnd ?? "offen"}
          </dd>
          <dt className="text-muted-foreground">Kapazität</dt>
          <dd>{totalHours.toLocaleString("de-DE")} h</dd>
          <dt className="text-muted-foreground">Positionen</dt>
          <dd>{project.lineItems?.length ?? 0}</dd>
        </dl>
        {blockReason ? (
          <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            {blockReason}
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel>Abbrechen</AlertDialogCancel>
          <AlertDialogAction
            disabled={disabled || Boolean(blockReason)}
            onClick={() => onConfirm(quote.id)}
          >
            Projekt anlegen
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
