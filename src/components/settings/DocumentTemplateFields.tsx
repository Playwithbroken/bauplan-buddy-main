import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { parseDocumentTemplate, type DocumentTemplate } from '@/domain/documentTemplates';
import LetterheadPicker from './LetterheadPicker';
const fields: Array<[keyof DocumentTemplate['layout'], string, number, number]> = [
  ['leftMm', 'Rand links', 10, 30], ['rightMm', 'Rand rechts', 10, 30], ['topMm', 'Rand oben (digital)', 10, 30], ['bottomMm', 'Rand unten', 10, 25],
  ['letterheadFirstMm', 'Briefpapier: Start auf Seite 1', 10, 50], ['letterheadFollowMm', 'Briefpapier: Start auf Folgeseiten', 10, 50], ['letterheadBottomMm', 'Briefpapier: Fußbereich freihalten', 0, 25],
  ['beforeTableMm', 'Abstand vor Positionstabelle', 0, 15], ['afterTableMm', 'Abstand nach Positionstabelle', 0, 15],
];
export default function DocumentTemplateFields({ value, onChange, disabled = false, scopeKey, onBusyChange }: { value: DocumentTemplate; onChange: (next: DocumentTemplate) => void; disabled?: boolean; scopeKey?: string; onBusyChange?: (busy: boolean) => void }) {
  return <fieldset disabled={disabled} className="dialog-container min-w-0 space-y-4 [overflow-wrap:anywhere]">
    <LetterheadPicker disabled={disabled} scopeKey={scopeKey} onBusyChange={onBusyChange} value={value.letterhead} onChange={letterhead => {
      const { letterhead: previous, ...rest } = value;
      onChange(letterhead ? { ...rest, letterhead, layout: { ...value.layout, letterheadFirstMm: 42, letterheadFollowMm: 42, letterheadBottomMm: 15 } } : rest);
    }} />
    <label className="block space-y-1 text-sm"><span>Text vor den Positionen</span><Textarea rows={4} maxLength={2000} value={value.beforeText} onChange={event => onChange({ ...value, beforeText: event.target.value })} /></label>
    <label className="block space-y-1 text-sm"><span>Text nach den Positionen (vor Summen / Konditionen)</span><Textarea rows={4} maxLength={2000} value={value.afterText} onChange={event => onChange({ ...value, afterText: event.target.value })} /></label>
    <p className="text-xs text-muted-foreground">Leere Texte werden nicht gedruckt. Maximal 2.000 Zeichen und 40 Zeilen je Text. Gesetzliche Steuerhinweise werden dadurch nicht entfernt.</p>
    <details><summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">Abstände und eigenes Briefpapier (Millimeter)</summary><div className="mt-3 grid min-w-0 gap-3 dialog-sm:grid-cols-2 dialog-md:grid-cols-3">{fields.map(([key, label, min, max]) => <label key={key} className="min-w-0 space-y-1 text-sm"><span>{label} (mm)</span><Input className="min-w-0" aria-label={`${label} (mm)`} type="number" min={min} max={max} step={0.1} value={Number.isFinite(value.layout[key]) ? value.layout[key] : ''} onChange={event => onChange({ ...value, layout: { ...value.layout, [key]: event.target.value === '' ? NaN : Number(event.target.value) } })} /><span className="text-xs text-muted-foreground">{min}–{max} mm</span></label>)}</div></details>
    {!parseDocumentTemplate(value) ? <p role="alert" className="text-sm text-destructive">Bitte Textlängen, Zeilenzahl und gültige Millimeterwerte prüfen (maximal eine Nachkommastelle).</p> : null}
  </fieldset>;
}
