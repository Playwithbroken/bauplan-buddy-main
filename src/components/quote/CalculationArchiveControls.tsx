import { Button } from '@/components/ui/button';
import type { useCalculationArchive } from '@/hooks/useCalculationArchive';

export function CalculationArchiveControls({ controller, quoteId, disabled = false, settingsOnly = false }: {
  controller: ReturnType<typeof useCalculationArchive>; quoteId?: string; disabled?: boolean; settingsOnly?: boolean;
}) {
  const { destination, pending, feedback, choose, clear, archive, supported } = controller;
  if (!supported && !quoteId) return null;
  return <section aria-label="Kalkulationsablage" className="space-y-2 rounded-md border p-3 text-sm [overflow-wrap:anywhere]">
    {destination ? <p><strong>Ablageordner</strong> · {destination.name}</p> : null}
    {settingsOnly && supported && !destination && <p className="text-muted-foreground">Wähle den gemeinsamen Stammordner über den Jahresordnern. Neue Jahre werden dort automatisch angelegt.</p>}
    <div className="flex flex-wrap gap-2">
      {supported && <Button type="button" size="sm" variant="outline" disabled={disabled || pending} className="h-auto min-h-9 whitespace-normal"
        onClick={() => void choose()}>{destination ? 'Ablageordner ändern' : 'Ablageordner wählen'}</Button>}
      {destination && <Button type="button" size="sm" variant="ghost" disabled={disabled || pending} className="h-auto min-h-9 whitespace-normal"
        onClick={() => void clear()}>Automatische Ablage ausschalten</Button>}
      {quoteId && destination && <Button type="button" size="sm" variant="outline" disabled={disabled || pending} className="h-auto min-h-9 whitespace-normal"
        onClick={() => void archive(quoteId, 'folder')}>Im Ablageordner speichern</Button>}
      {quoteId && <Button type="button" size="sm" variant="outline" disabled={disabled || pending} className="h-auto min-h-9 whitespace-normal"
        onClick={() => void archive(quoteId, 'download')}>Ordnerstruktur als ZIP herunterladen</Button>}
    </div>
    {pending && <p role="status">Kalkulationsablage wird vorbereitet …</p>}
    {feedback && <p role={feedback.error ? 'alert' : 'status'}>{feedback.text}</p>}
    {feedback?.desktopPath && <Button type="button" variant="link" className="h-auto min-h-9 px-0" onClick={() => void window.desktop?.openPath(feedback.desktopPath!)}>Kalkulation öffnen</Button>}
  </section>;
}
