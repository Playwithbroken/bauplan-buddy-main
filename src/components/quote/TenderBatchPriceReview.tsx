import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { TenderPriceSuggestion } from '@/domain/tenderLearning';

export interface TenderBatchPriceRow {
  key: string;
  positionId: string;
  title: string;
  unit: string;
  quantity: number;
  suggestion: TenderPriceSuggestion;
}

const money = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 4 });
const quantity = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 8 });
const date = new Intl.DateTimeFormat('de-DE');

export function TenderBatchPriceReview({ rows, loading, partialHistory, onApply }: {
  rows: TenderBatchPriceRow[];
  loading: boolean;
  partialHistory: boolean;
  onApply: (keys: string[]) => boolean;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [applied, setApplied] = useState(0);
  const checked = rows.filter(row => selected.includes(row.key)).map(row => row.key);

  useEffect(() => {
    setSelected(current => {
      const available = new Set(rows.map(row => row.key));
      const valid = current.filter(key => available.has(key));
      return valid.length === current.length ? current : valid;
    });
  }, [rows]);

  return <>
    {rows.length > 0 && <details className="min-w-0 rounded-md border bg-muted/10 px-3 text-sm [overflow-wrap:anywhere]">
    <summary className="min-h-11 cursor-pointer py-3 font-medium">LV-Preisvorschläge prüfen ({rows.length})</summary>
    <div className="space-y-3 pb-3">
      <p className="text-muted-foreground">Die früheren Angebote haben denselben Leistungstext, dieselbe Menge und Einheit. Prüfe, ob der Verkaufspreis heute passt.</p>
      {partialHistory && <p className="text-muted-foreground">Die Vorschläge basieren auf den bisher geladenen Angeboten.</p>}
      <ul className="max-h-80 space-y-2 overflow-auto p-0.5">
        {rows.map(({ key, title, unit, quantity: amount, suggestion }) => <li key={key}>
          <label className="flex min-w-0 cursor-pointer items-start gap-2 rounded-md border bg-background p-3">
            <input type="checkbox" aria-label={`Preisvorschlag für ${title} auswählen`} className="mt-0.5 size-4 shrink-0"
              checked={selected.includes(key)} disabled={loading} onChange={event => {
                const checked = event.target.checked;
                setSelected(current => checked ? [...current, key] : current.filter(value => value !== key));
                setApplied(0);
              }} />
            <span className="min-w-0 flex-1 space-y-1">
              <span className="block font-medium">{title}</span>
              <span className="block text-xs text-muted-foreground">{suggestion.sourceProjectName} · {date.format(new Date(suggestion.sourceAcceptedAt))} · {quantity.format(amount)} {unit}</span>
              <span className="block tabular-nums">{money.format(suggestion.suggestedUnitPrice)} je {unit} netto</span>
            </span>
          </label>
        </li>)}
      </ul>
      <Button type="button" size="sm" className="h-auto min-h-9 whitespace-normal" disabled={loading || checked.length === 0}
        onClick={() => {
          if (!onApply(checked)) return;
          setApplied(checked.length);
          setSelected([]);
        }}>Ausgewählte Preise übernehmen ({checked.length})</Button>
    </div>
    </details>}
    {applied > 0 && <p role="status" className="text-sm">{applied === 1 ? '1 Preisreferenz übernommen.' : `${applied} Preisreferenzen übernommen.`}</p>}
  </>;
}
