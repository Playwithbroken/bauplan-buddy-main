import { Input } from "@/components/ui/input";
import { useId } from "react";

export type QuoteConditionEditField =
  | "quoteValidUntil"
  | "paymentTermsDays"
  | "discountPercent";

type Props = {
  values: Record<QuoteConditionEditField, string>;
  error: string;
  errorId?: string;
  onChange: (field: QuoteConditionEditField, value: string) => void;
};

export default function QuoteConditionsEditFields({
  values,
  error,
  errorId,
  onChange,
}: Props) {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <fieldset className="grid min-w-0 gap-3 rounded-md border bg-muted/40 p-3 lg:col-span-full" aria-label="Angebotskonditionen" aria-describedby={[hintId, error && errorId].filter(Boolean).join(' ')}>
      <legend className="px-1 text-sm font-semibold">Konditionen</legend>
      <p id={hintId} className="text-xs text-muted-foreground">
        Diese Werte werden in Export und Druckansicht gespeichert.
      </p>
      <div data-quote-condition-fields className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] items-end gap-3">
        <div className="min-w-0 space-y-2">
          <label htmlFor={`${id}-valid-until`} className="block text-sm font-medium [overflow-wrap:anywhere]">Angebot gültig bis</label>
          <Input
            id={`${id}-valid-until`}
            aria-label="Angebot gültig bis"
            type="date"
            value={values.quoteValidUntil}
            onChange={(event) => onChange("quoteValidUntil", event.target.value)}
          />
        </div>
        <div className="min-w-0 space-y-2">
          <label htmlFor={`${id}-payment-days`} className="block text-sm font-medium [overflow-wrap:anywhere]">Zahlungsziel nach Rechnung in Tagen</label>
          <Input
            id={`${id}-payment-days`}
            aria-label="Zahlungsziel nach Rechnung in Tagen"
            inputMode="numeric"
            value={values.paymentTermsDays}
            placeholder="Zahlungsziel nach Rechnung"
            onChange={(event) => onChange("paymentTermsDays", event.target.value)}
          />
        </div>
        <div className="min-w-0 space-y-2">
          <label htmlFor={`${id}-discount`} className="block text-sm font-medium [overflow-wrap:anywhere]">Angebotsrabatt in Prozent</label>
          <Input
            id={`${id}-discount`}
            aria-label="Angebotsrabatt in Prozent"
            inputMode="decimal"
            value={values.discountPercent}
            placeholder="Rabatt in Prozent"
            onChange={(event) => onChange("discountPercent", event.target.value)}
          />
        </div>
      </div>
      {error ? (
        <p id={errorId} className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
