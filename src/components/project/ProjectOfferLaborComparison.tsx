import { formatReportCents, formatReportMoney } from '@/domain/reportMoney';
import type { ProjectLaborEntry, ProjectLaborOffer } from '@/services/api/projectLabor.api';

type Props = { offer: ProjectLaborOffer; entries: ProjectLaborEntry[]; duration: (minutes: number) => string;
  open: boolean; onOpenChange: (open: boolean) => void; onReview: (position: ProjectLaborOffer['positions'][number]) => void };
const asCents = (money: string) => BigInt(money.replace('.', ''));
type Actual = { net: bigint; minutes: number; entries: number };
const empty = (): Actual => ({ net: 0n, minutes: 0, entries: 0 });

export function ProjectOfferLaborComparison({ offer, entries, duration, open, onOpenChange, onReview }: Props) {
  const actual = new Map(offer.positions.map(row => [row.positionId, empty()]));
  const unassigned = empty();
  for (const entry of entries) {
    if (entry.status !== 'APPROVED' || entry.laborCost === null) continue;
    const target = actual.get(entry.quoteItemId ?? '') ?? unassigned;
    target.net += asCents(entry.laborCost);
    target.minutes += entry.minutes;
    target.entries++;
  }
  return <section className="space-y-2 rounded-lg border p-3 text-sm [overflow-wrap:anywhere]" aria-label="Arbeitskosten je Angebotsposition">
    <h4 className="font-semibold">Arbeitskosten je Angebotsposition</h4>
    <p className="text-muted-foreground">Angebot {offer.quoteNumber}. Soll-Lohnkosten vor Zuschlägen. Die Ist-Werte beruhen auf zugeordneten, freigegebenen Buchungen.</p>
    {unassigned.entries > 0 && <p className="rounded-md bg-muted/40 p-2">
      Ohne Zuordnung · {unassigned.entries} {unassigned.entries === 1 ? 'Buchung' : 'Buchungen'} · {duration(unassigned.minutes)} · {formatReportCents(unassigned.net)}
    </p>}
    <details open={open} onToggle={event => onOpenChange(event.currentTarget.open)}>
      <summary className="w-fit cursor-pointer font-medium">Positionen vergleichen ({offer.positions.length})</summary>
      {open && <ul className="mt-2 grid min-w-0 gap-2 dialog-sm:grid-cols-2">
        {offer.positions.map(row => {
          const counted = actual.get(row.positionId);
          const hasActual = Boolean(counted?.entries);
          const minuteDelta = counted && row.plannedMinutes !== null ? counted.minutes - row.plannedMinutes : null;
          return <li key={row.positionId} className="min-w-0 space-y-1 rounded-md border p-3">
            <p className="font-medium">Position {row.position} · {row.title}</p>
            <dl className="space-y-1 text-muted-foreground">
              <div><dt className="inline">Soll </dt><dd className="inline tabular-nums">
                {row.plannedMinutes === null || row.plannedNet === null ? 'Keine Kalkulationsgrundlage' : `${duration(row.plannedMinutes)} · ${formatReportMoney(row.plannedNet)}`}
              </dd></div>
              <div><dt className="inline">Ist </dt><dd className="inline tabular-nums">
                {counted && hasActual ? `${duration(counted.minutes)} · ${formatReportCents(counted.net)}` : 'Keine freigegebene Buchung zugeordnet'}
              </dd></div>
              {counted && hasActual && row.plannedNet !== null && <div>
                <dt className="inline">Ist minus Soll </dt><dd className="inline font-medium tabular-nums">
                  {minuteDelta !== null && <>{minuteDelta < 0 ? '−' : minuteDelta > 0 ? '+' : ''}{duration(Math.abs(minuteDelta))} · </>}
                  {formatReportCents(counted.net - asCents(row.plannedNet))}
                </dd>
              </div>}
            </dl>
            {offer.canLearn && <button type="button" className="min-h-9 text-left font-medium text-primary underline"
              onClick={() => onReview(row)}>Erfahrungswert prüfen</button>}
          </li>;
        })}
      </ul>}
    </details>
  </section>;
}
