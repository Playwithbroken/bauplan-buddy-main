import { Button } from "@/components/ui/button";
import type { TenderAutomaticCalculationPlan } from "@/domain/tenderAutomaticCalculation";

export function TenderAutomaticCalculationPanel({ plan, disabled = false, onApply }: {
  plan: TenderAutomaticCalculationPlan; disabled?: boolean; onApply: () => void;
}) {
  return <section aria-label="Kalkulationsassistent" className="rounded-md border bg-muted/20 p-3 space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h3 className="text-sm font-medium">Kalkulationsassistent</h3>
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {plan.readyCount} vorbereitbar · {plan.reviewCount} offen · {plan.preservedCount} bestehende Ansätze geschützt
        </p>
      </div>
      <Button type="button" size="sm" disabled={disabled || !plan.readyCount} onClick={onApply}>Passende Ansätze vorbereiten</Button>
    </div>
    <p className="text-xs text-muted-foreground">Nur aktuelle, deckungsgleiche Kostenansätze mit gleicher Referenzmenge und mindestens drei Projektquellen. Keine Freigabe und kein Versand.</p>
    {disabled ? <p className="text-xs text-amber-700">Zuerst „Änderungen prüfen“, damit der Assistent mit dem aktuellen Stand rechnet.</p> : null}
    {plan.reviewCount ? <details className="text-xs">
      <summary className="cursor-pointer font-medium">Was noch geprüft werden muss</summary>
      <ul className="mt-2 space-y-2">
        {plan.rows.filter(row => row.status === "review").slice(0, 10).map(row => <li key={row.ordinal}><span className="font-medium">{row.ordinal}: </span>{row.reasons.join(" ")}</li>)}
      </ul>
      {plan.reviewCount > 10 ? <p className="mt-2 text-muted-foreground">Weitere {plan.reviewCount - 10} Positionen in der Tabelle prüfen.</p> : null}
    </details> : null}
  </section>;
}
