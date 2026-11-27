import type { TenderCalculationSnapshot } from "@/domain/tenderCalculation";

function formatAmount(value: number) {
  return new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "EUR",
  }).format(value);
}

export default function QuoteCalculationSnapshotPreview({
  snapshot,
}: {
  snapshot: TenderCalculationSnapshot;
}) {
  return (
    <details className="mt-3 rounded-md border bg-muted/20 px-3 py-2 text-xs">
      <summary className="cursor-pointer font-medium">
        Interne Kalkulation · {snapshot.items.length} Position
        {snapshot.items.length === 1 ? "" : "en"}
      </summary>
      <div className="mt-2 grid gap-2 text-muted-foreground sm:grid-cols-2 lg:grid-cols-4">
        <span>
          Direkte Kosten <strong className="text-foreground">{formatAmount(snapshot.directCostTotal)}</strong>
        </span>
        <span>
          Plankosten inkl. GK/Risiko{" "}
          <strong className="text-foreground">{formatAmount(snapshot.plannedCostTotal)}</strong>
        </span>
        <span>
          Verkauf <strong className="text-foreground">{formatAmount(snapshot.salesTotal)}</strong>
        </span>
        <span>
          Deckungsbeitrag{" "}
          <strong className="text-foreground">
            {snapshot.contributionMargin === null
              ? "nicht belastbar"
              : `${formatAmount(snapshot.contributionMargin)} (${snapshot.contributionMarginPercent?.toLocaleString("de-DE")} %)`}
          </strong>
        </span>
      </div>
      {!snapshot.costBasisComplete ? (
        <p className="mt-2 font-medium text-amber-700">
          Mindestens ein Direktpreis enthält keine vollständige Kostenbasis. Der
          Deckungsbeitrag wird deshalb nicht ausgewiesen.
        </p>
      ) : null}
    </details>
  );
}
