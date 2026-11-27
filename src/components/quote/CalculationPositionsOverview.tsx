import { useState } from 'react';
import { ArrowDown } from 'lucide-react';
import { badgeVariants } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { buildCalculationAssistantDraft, CalculationAssistantPosition, CalculationPositionField } from '@/domain/calculationAssistantDraft';
import { cn } from '@/lib/utils';

const labels = { all: 'Alle', open: 'Zu prüfen', price: 'Nur Verkaufspreis', cost: 'Mit Kostenbasis' } as const;
type Filter = keyof typeof labels;
const statuses = ['all', 'open', 'price', 'cost'] as const;
const formatMoney = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const searchable = (text: string) => text.normalize('NFC').toLocaleLowerCase('de-DE').trim();

export function CalculationPositionsOverview({ positions, rows, onJump }: {
  positions: CalculationAssistantPosition[];
  rows: ReturnType<typeof buildCalculationAssistantDraft>['rows'];
  onJump: (id: string, field: CalculationPositionField) => void;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const needle = searchable(query);
  const counts = { all: rows.length, open: 0, price: 0, cost: 0 };
  const matches = rows.flatMap((row, index) => {
    const status = row.issues.length ? 'open' : row.costBasisComplete ? 'cost' : 'price';
    counts[status]++;
    const positionNumber = index + 1;
    const ordinal = positions[index].tenderOrigin?.ordinal ?? '';
    const matchesText = !needle || searchable(`${positionNumber} ${ordinal} ${row.item.title}`).includes(needle);
    return matchesText && (filter === 'all' || filter === status) ? [{ row, positionNumber, status }] : [];
  });

  return <details className="min-w-0 rounded-md border bg-muted/10 px-3 text-sm [overflow-wrap:anywhere]">
    <summary className="min-h-11 cursor-pointer py-3 font-medium">
      Positionsübersicht <span className="font-normal text-muted-foreground">· {rows.length} gesamt · {counts.open} zu prüfen</span>
    </summary>
    <div className="space-y-3 pb-3">
      <div role="group" aria-label="Kalkulationsstatus filtern" className="flex flex-wrap gap-1.5">
        {statuses.map(status => <Button key={status} type="button" size="sm" variant={status === filter ? 'default' : 'outline'}
          className="h-auto min-h-9 whitespace-normal" aria-pressed={status === filter} onClick={() => setFilter(status)}>
          {labels[status]} ({counts[status]})
        </Button>)}
      </div>
      <Input aria-label="Kalkulationspositionen suchen" value={query} maxLength={200} placeholder="Position oder Ordnungszahl suchen"
        onChange={event => setQuery(event.target.value)} />
      <p className="sr-only" role="status">{matches.length} Positionen gefunden.</p>
      {matches.length === 0 ? <p className="text-muted-foreground">Keine Positionen für diese Auswahl.</p> :
        <ul className="max-h-80 space-y-1.5 overflow-auto p-0.5">
          {matches.map(({ row, positionNumber, status }) => <li key={row.item.ordinal}>
            <Button type="button" variant="outline" className="h-auto min-h-11 w-full min-w-0 justify-between gap-2 whitespace-normal bg-background px-2.5 py-2 text-left"
              aria-label={`Position ${positionNumber} bearbeiten${row.item.title ? ` · ${row.item.title}` : ''}`}
              onClick={() => onJump(row.item.ordinal, row.issues[0]?.field ?? 'title')}>
              <span className="min-w-0 space-y-1 [overflow-wrap:anywhere]">
                <span className="block">{positionNumber}. {row.item.title || 'Ohne Überschrift'}</span>
                <span className="flex flex-wrap items-center gap-1.5">
                  <span className={cn(badgeVariants({ variant: status === 'open' ? 'outline' : 'secondary' }), status === 'open' && 'text-amber-800 dark:text-amber-300')}>{labels[status]}</span>
                  {status !== 'open' && <span className="text-xs font-normal tabular-nums text-muted-foreground">{formatMoney.format(row.result.totalPrice)} netto</span>}
                </span>
                {status === 'open' && <span className="block text-xs font-normal text-muted-foreground">{row.issues[0].text}{row.issues.length > 1 && ` +${row.issues.length - 1} weitere`}</span>}
              </span>
              <ArrowDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </Button>
          </li>)}
        </ul>}
    </div>
  </details>;
}
