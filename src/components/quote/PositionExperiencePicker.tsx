import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { LaborExperienceReference } from '../../../backend/common/src/laborExperience';
import type { MaterialExperienceReference } from '../../../backend/common/src/materialExperience';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { assessTenderTechnicalMatch, normalizeCalculationUnit } from '@/domain/tenderTechnicalMatch';
import { experienceSearchTitle, shorterExperienceSearches } from '@/domain/positionExperienceSearch';
import { searchLaborExperience } from '@/services/api/laborExperience.api';
import { searchMaterialExperience } from '@/services/api/materialExperience.api';

type Reference = LaborExperienceReference | MaterialExperienceReference;
type Kind = 'labor' | 'material';
type SearchQuery = { term: string };
type SearchResult = { results: Reference[]; hasMore: boolean } | 'error';
type PositionSequence = {
  positions: { id: string; title: string }[];
  currentId: string;
  onChange: (id: string) => void;
};
type Props = { organizationId: string; title: string; description?: string; unit: string; directPrice: boolean; onClose: () => void;
  currentValue?: string; quantity?: number | null; hasEvidence?: boolean;
  onKindChange?: (kind: Kind) => void; sequence?: PositionSequence } &
  ({ kind: 'labor'; onUse: (source: LaborExperienceReference) => void } | { kind: 'material'; onUse: (source: MaterialExperienceReference) => void });
const quantityFormat = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 8 });

export function PositionExperiencePicker(props: Props) {
  const { organizationId, kind, title, description = '', unit, directPrice, onClose, onKindChange, currentValue, quantity, hasEvidence, sequence } = props;
  const material = kind === 'material';
  const initial = experienceSearchTitle(title);
  const [search, setSearch] = useState(initial);
  const [query, setQuery] = useState<SearchQuery | null>(initial.length >= 2 ? { term: initial } : null);
  const [response, setResponse] = useState<{ query: SearchQuery; kind: Kind; result: SearchResult } | null>(null);
  const result = response && response.query === query && response.kind === kind ? response.result : null;
  const [chosen, setChosen] = useState<Reference | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [notice, setNotice] = useState('');
  const sequenceIndex = sequence?.positions.findIndex(position => position.id === sequence.currentId) ?? -1;
  useEffect(() => {
    if (!query) return;
    const request = new AbortController();
    const lookup = kind === 'material' ? searchMaterialExperience : searchLaborExperience;
    void lookup(organizationId, query.term, { signal: request.signal }).then(
      data => { if (!request.signal.aborted) setResponse({ query, kind, result: data }); },
      () => { if (!request.signal.aborted) setResponse({ query, kind, result: 'error' }); },
    );
    return () => request.abort();
  }, [organizationId, query, kind]);
  const normalized = normalizeCalculationUnit(unit);
  const difference = (source: Reference) => {
    if (!normalized || normalizeCalculationUnit(source.unit) !== normalized) return 'Einheit weicht von der aktuellen Position ab.';
    const match = assessTenderTechnicalMatch({ title, description, unit, type: 'normal' },
      { title: source.title, description: source.description ?? '', unit: source.unit, type: 'normal' });
    return match.kind === 'conflict' ? match.reasons.join(' ') : null;
  };
  const matches = result && result !== 'error' ? result.results.map(source => ({ source, reason: difference(source) })) : [];
  function runSearch(term: string) {
    setChosen(null); setConfirmed(false); setResponse(null); setNotice('');
    setQuery(term.length >= 2 ? { term } : null);
  }
  function navigateTo(id: string) {
    const position = sequence?.positions.find(entry => entry.id === id);
    if (!sequence || !position || position.id === sequence.currentId) return;
    const nextSearch = experienceSearchTitle(position.title);
    setSearch(nextSearch);
    runSearch(nextSearch);
    sequence.onChange(position.id);
  }
  const alternatives = result && result !== 'error' && !matches.some(match => match.reason === null)
    ? shorterExperienceSearches(`${initial} ${description}`).filter(term => term !== query?.term.toLocaleLowerCase('de-DE')) : [];
  return <DocumentDialog open width="max-w-xl" title={onKindChange ? 'Erfahrungswerte zur Position' :
    material ? 'Freigegebene Materialwerte suchen' : 'Freigegebene Arbeitszeiten suchen'}
    description={onKindChange ? title : 'Erfahrungswerte aus abgeschlossenen Bauvorhaben.'}
    dirty={false} onOpenChange={open => { if (!open) onClose(); }} cancelLabel="Schließen"
    footer={<Button type="button" className="h-auto min-h-9 whitespace-normal" disabled={!chosen || !confirmed || directPrice || !!difference(chosen)} onClick={() => {
      if (!chosen || !confirmed || directPrice || difference(chosen)) return;
      if (props.kind === 'material' && 'materialPerUnit' in chosen) props.onUse(chosen);
      if (props.kind === 'labor' && 'hoursPerUnit' in chosen) props.onUse(chosen);
      if (onKindChange) {
        setChosen(null); setConfirmed(false);
        setNotice(material ? 'Materialwert übernommen.' : 'Arbeitszeit übernommen.');
      }
    }}>{material ? 'Als Materialkosten übernehmen' : 'Als Stunden je Einheit übernehmen'}</Button>}>
    <div className="space-y-3 text-sm [overflow-wrap:anywhere]">
      {sequence && sequenceIndex >= 0 && sequence.positions.length > 1 && <div className="space-y-2 rounded-md border p-2.5">
        <p role="status" className="font-medium">LV-Position {sequenceIndex + 1} von {sequence.positions.length}</p>
        <div className="flex min-w-0 items-center gap-1.5">
          <Button type="button" variant="outline" size="icon" className="size-9 shrink-0" aria-label="Vorherige Position" title="Vorherige Position"
            disabled={sequenceIndex === 0} onClick={() => navigateTo(sequence.positions[sequenceIndex - 1].id)}><ChevronLeft aria-hidden="true" /></Button>
          <select aria-label="LV-Position wechseln" className="h-9 min-w-0 flex-1 truncate rounded-md border bg-background px-2 text-sm" value={sequence.currentId}
            onChange={event => navigateTo(event.target.value)}>
            {sequence.positions.map((position, index) => <option key={position.id} value={position.id}>{index + 1}. {position.title}</option>)}
          </select>
          <Button type="button" variant="outline" size="icon" className="size-9 shrink-0" aria-label="Nächste Position" title="Nächste Position"
            disabled={sequenceIndex === sequence.positions.length - 1} onClick={() => navigateTo(sequence.positions[sequenceIndex + 1].id)}><ChevronRight aria-hidden="true" /></Button>
        </div>
      </div>}
      {onKindChange && <div className="space-y-1">
        {quantity != null && quantity > 0 && <p>Menge im Entwurf · {quantityFormat.format(quantity)} {unit}</p>}
        {description.trim() && <details>
          <summary className="w-fit cursor-pointer font-medium">Leistungsbeschreibung im Entwurf</summary>
          <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{description}</p>
        </details>}
      </div>}
      {onKindChange && <div role="group" aria-label="Art des Erfahrungswerts" className="flex flex-wrap gap-2">
        {(['labor', 'material'] as const).map(option => <Button key={option} type="button" size="sm"
          variant={kind === option ? 'default' : 'outline'} aria-pressed={kind === option}
          onClick={() => {
            if (kind === option) return;
            runSearch(search.trim());
            onKindChange(option);
          }}>{option === 'labor' ? 'Arbeitszeit' : 'Material'}</Button>)}
      </div>}
      {notice && <p role="status">{notice}</p>}
      <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
        event.preventDefault();
        if (search.trim().length < 2) return;
        runSearch(search.trim());
      }}>
        <label className="min-w-0 flex-1 basis-44">Leistung suchen<Input maxLength={100} value={search} onChange={event => setSearch(event.target.value)} /></label>
        <Button type="submit" disabled={search.trim().length < 2}>Suchen</Button>
      </form>
      {directPrice && <p>Für die Übernahme zuerst den direkten Verkaufspreis entfernen.</p>}
      {currentValue?.trim() && <p>Im Entwurf steht bereits {currentValue.replace('.', ',')} {material ? '€' : 'h'} je Einheit. Die Übernahme ersetzt diesen Wert.</p>}
      {onKindChange && hasEvidence && <p className="font-medium">Ein Nachweis ist bereits hinterlegt.</p>}
      {query && !result && <p role="status">Erfahrungswerte werden gesucht …</p>}
      {result === 'error' && <p role="alert">Die Erfahrungswerte konnten nicht geladen werden.</p>}
      {result && result !== 'error' && <>
        {result.results.length === 0 && <p>Keine passenden freigegebenen Erfahrungswerte gefunden.</p>}
        {result.hasMore && <p>Für weitere Treffer die Suche eingrenzen.</p>}
        {alternatives.length > 0 && <div className="flex flex-wrap gap-2" aria-label="Kürzere Suchbegriffe">
          {alternatives.map(term => <Button key={term} type="button" variant="outline" size="sm" onClick={() => { setSearch(term); runSearch(term); }}>{term} suchen</Button>)}
        </div>}
        <ul className="space-y-2">{[...matches].sort((a, b) => Number(!!a.reason) - Number(!!b.reason)).map(({ source, reason }) => {
          const sourceQuantity = Number(source.quantity);
          const hasQuantity = Number.isFinite(sourceQuantity) && sourceQuantity > 0;
          return <li key={source.id} className="space-y-2 rounded-md border p-3">
            <p className="font-semibold">{source.title} · {'materialPerUnit' in source ? `${source.materialPerUnit.replace('.', ',')} €` :
              `${source.hoursPerUnit.replace('.', ',')} h`} je {source.unit}</p>
            <p className="text-muted-foreground">{source.projectNumber} · {source.quoteNumber} · Position {source.position} ·
              {'materialPerUnit' in source ? ` ${source.evidenceCount} Rechnungsanteile` : ` ${source.bookedMinutes} gebuchte Minuten`}</p>
            {onKindChange && hasQuantity && <p className="text-muted-foreground">Referenzmenge · {quantityFormat.format(sourceQuantity)} {source.unit}</p>}
            {onKindChange && !reason && hasQuantity && quantity != null && quantity > 0 && sourceQuantity !== quantity &&
              <p className="text-amber-700 dark:text-amber-300">Abweichende Menge. Rüstaufwand und Mengeneffekte prüfen.</p>}
            {source.description?.trim() && <details>
              <summary className="w-fit cursor-pointer font-medium">Leistungsbeschreibung der Quelle</summary>
              <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{source.description}</p>
            </details>}
            {reason === null ? <Button type="button" variant="outline" aria-pressed={chosen?.id === source.id} disabled={directPrice}
              onClick={() => { setChosen(source); setConfirmed(false); setNotice(''); }}>Erfahrungswert auswählen</Button> : <p>{reason}</p>}
          </li>;
        })}</ul>
      </>}
      {chosen && <label className="flex items-start gap-2"><input className="mt-1 size-4 shrink-0" type="checkbox" checked={confirmed}
        onChange={event => setConfirmed(event.target.checked)} />Leistung, Einheit und Umfang passen zur aktuellen Kalkulation.</label>}
      <p className="text-muted-foreground">{material ? 'Der belegte Wert dient als Materialansatz. Prüfe aktuelle Einkaufskonditionen.'
        : 'Übernommen wird nur die Arbeitszeit. Der aktuelle Lohnkostensatz bestimmt die Kosten.'}</p>
    </div>
  </DocumentDialog>;
}
