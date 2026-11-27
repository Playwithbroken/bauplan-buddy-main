import { Button } from './button';
import { deviceDraftMaxAgeDays } from '@/domain/dialogDraftFields';

export function FormDraftNotice({ draft }: { draft: { available: unknown; status: 'saved' | 'failed' | 'restored' | null;
  restore: () => void; discard: () => void; storedIn?: 'session' | 'device'; mode?: 'session' | 'device' } }) {
  if (!draft.available && !draft.status) return null;
  const savedMessage = draft.storedIn === 'device'
    ? `Zwischenentwurf auf diesem Gerät gesichert. Mit diesem Firmenkonto bis zu ${deviceDraftMaxAgeDays} Tage weiterbearbeiten.`
    : draft.mode === 'device' ? 'Zwischenentwurf konnte nur in dieser Sitzung gesichert werden. Vor dem Schließen regulär speichern.'
      : 'Formular in dieser Sitzung zwischengesichert. Noch nicht zentral gespeichert.';
  return <div role="status" className="min-w-0 space-y-2 rounded-lg border bg-muted/30 p-3 text-sm [overflow-wrap:anywhere]">
    {draft.available ? <>
      <p>{draft.storedIn === 'device' ? 'Ein Zwischenentwurf für dieses Firmenkonto liegt auf diesem Gerät.' :
        'Ein Zwischenentwurf für dieses Firmenkonto ist in dieser Sitzung vorhanden.'}{' '}{draft.mode === 'device'
        ? 'Entwurf fortsetzen oder verwerfen, um eine neue Kalkulation zu beginnen.' : 'Wiederherstellen ersetzt die aktuellen Formulareingaben.'}</p>
      {draft.status === 'failed' && <p role="alert">Zwischensicherung fehlgeschlagen oder Zwischenentwurf nicht wiederherstellbar. {draft.mode !== 'device' && 'Ihre aktuellen Eingaben bleiben erhalten. '}Bitte den Zwischenentwurf prüfen oder ausdrücklich verwerfen.</p>}
      <div className="flex min-w-0 flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal [overflow-wrap:anywhere]" onClick={draft.restore}>Zwischenentwurf wiederherstellen</Button>
        <Button type="button" size="sm" variant="ghost" className="h-auto min-h-11 max-w-full whitespace-normal [overflow-wrap:anywhere]" onClick={draft.discard}>Zwischenentwurf verwerfen</Button>
      </div>
    </> : draft.status === 'failed' ? <p>Zwischensicherung fehlgeschlagen. Bitte das Fenster offen lassen und regulär speichern.</p>
      : draft.status === 'restored' ? <>
        <p>Zwischenentwurf wiederhergestellt. Bitte Angaben vor dem Speichern prüfen.</p>
        {draft.mode === 'device' && <p>{savedMessage}</p>}
      </> : <p>{savedMessage}</p>}
  </div>;
}
