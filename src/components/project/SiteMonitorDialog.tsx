import { useEffect, useRef, useState } from 'react';
import { Maximize2, Monitor, Minimize2 } from 'lucide-react';
import {
  SITE_MONITOR_DWD_STATIONS,
  buildSiteMonitorView,
  createSiteMonitorPairingCode,
  evaluateSiteMonitorFreshness,
  resolveSiteMonitorStationWeather,
  revokeSiteMonitorPairing,
  transitionSiteMonitorMediaStatus,
  validateSiteMonitorMediaUpload,
  type SiteMonitorMediaItem,
  type SiteMonitorMediaStatus,
  type SiteMonitorPairingSession,
} from '@/domain/siteMonitor';
import type { CentralTask } from '@/services/api/projectTasks.api';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface SiteMonitorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectName: string;
  locationName?: string | null;
  today: string;
  tasks: CentralTask[];
}

export function SiteMonitorDialog({
  open,
  onOpenChange,
  projectName,
  locationName,
  today,
  tasks,
}: SiteMonitorDialogProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [mediaIndex, setMediaIndex] = useState(0);
  const [projectMedia, setProjectMedia] = useState<SiteMonitorMediaItem[]>([]);
  const [mediaTitle, setMediaTitle] = useState('');
  const [mediaCapturedDate, setMediaCapturedDate] = useState(today);
  const [mediaError, setMediaError] = useState('');
  const [pairingSession, setPairingSession] = useState<SiteMonitorPairingSession | null>(null);
  const [weatherStationId, setWeatherStationId] = useState<string>('none');
  const [lastConfirmedAtMs, setLastConfirmedAtMs] = useState(() => Date.now());
  const [clockText, setClockText] = useState(() =>
    new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' }).format(new Date()),
  );

  const freshness = evaluateSiteMonitorFreshness({
    lastConfirmedAtMs,
    nowMs: Date.now(),
    pairing: pairingSession,
  });

  const view = buildSiteMonitorView({
    projectName,
    locationName,
    today,
    tasks,
    media: projectMedia,
    weather: resolveSiteMonitorStationWeather(weatherStationId, today),
  });

  useEffect(() => {
    if (!open) return;
    const clockTimer = window.setInterval(() => {
      setClockText(
        new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' }).format(new Date()),
      );
    }, 30_000);
    const mediaTimer = window.setInterval(() => {
      setMediaIndex(idx => (view.media.length > 0 ? (idx + 1) % view.media.length : 0));
    }, 10_000);
    return () => {
      window.clearInterval(clockTimer);
      window.clearInterval(mediaTimer);
    };
  }, [open, view.media.length]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (containerRef.current?.requestFullscreen) {
        await containerRef.current.requestFullscreen();
      }
    } catch {
      // Fullscreen may be blocked outside user gesture or in headless environments.
    }
  };

  const activeMedia = view.media[mediaIndex % Math.max(1, view.media.length)];

  const renderTaskGroup = (title: string, items: typeof view.dueTodayTasks, badgeVariant: 'destructive' | 'default' | 'secondary') => (
    <section aria-label={title} className="space-y-2 rounded-lg border bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-lg font-semibold tracking-tight">{title}</h4>
        <Badge variant={badgeVariant} className="text-sm">{items.length}</Badge>
      </div>
      {items.length === 0 ? (
        <p className="text-base text-muted-foreground">Keine Aufgaben in diesem Zeitfenster.</p>
      ) : (
        <ul className="space-y-2">
          {items.map(task => (
            <li key={task.id} className="rounded-md border bg-muted/20 p-3 space-y-1">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-base font-medium break-words">{task.title}</span>
                {task.assigneeName ? (
                  <span className="text-sm text-muted-foreground">{task.assigneeName}</span>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
                <span>Plan: {task.startDate} bis {task.endDate}</span>
                <span>Puffer: {task.bufferDays} Tag(e) (bis {task.bufferUntil})</span>
              </div>
              {task.weatherHint ? (
                <p className="text-xs font-medium text-amber-800 dark:text-amber-300">
                  {task.weatherHint}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-6xl max-h-[92vh] overflow-y-auto">
        <div ref={containerRef} className="space-y-5 bg-background p-2">
          <DialogHeader className="flex flex-row flex-wrap items-start justify-between gap-4 border-b pb-4">
            <div className="space-y-1">
              <DialogTitle className="flex items-center gap-2 text-2xl font-bold break-words">
                <Monitor className="h-6 w-6" aria-hidden="true" />
                Baustellenmonitor · {view.projectName}
              </DialogTitle>
              <DialogDescription className="text-base">
                Standort: {view.locationName} · Ortszeit: {clockText} · Bestätigter Stand: {view.confirmedAtLabel}
              </DialogDescription>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => void toggleFullscreen()}>
              {isFullscreen ? (
                <>
                  <Minimize2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  Vollbild beenden
                </>
              ) : (
                <>
                  <Maximize2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  Vollbild
                </>
              )}
            </Button>
          </DialogHeader>

          <div className="grid gap-5 lg:grid-cols-3">
            <div className="space-y-4 lg:col-span-2">
              {freshness.scheduleVisible ? (
                <>
                  {renderTaskGroup('Überfällig', view.overdueTasks, 'destructive')}
                  {renderTaskGroup('Heute fällig', view.dueTodayTasks, 'default')}
                  {renderTaskGroup(`Vorschau nächste 7 Tage (bis ${view.previewEndDate})`, view.upcomingTasks, 'secondary')}
                </>
              ) : (
                <section role="status" className="rounded-lg border bg-muted/20 p-6 text-center space-y-2">
                  <h4 className="text-xl font-semibold">Neutraler Bildschirm</h4>
                  <p className="text-sm text-muted-foreground">
                    {freshness.neutralScreenReason ?? 'Verbindung unbestätigt.'}
                  </p>
                </section>
              )}
            </div>

            <aside className="space-y-4">
              <section aria-label="Baustellenmedien" className="rounded-lg border bg-card p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-lg font-semibold">Baustellenmedien</h4>
                  <Badge variant="outline">
                    {activeMedia?.isExample ? 'Beispieldaten (Stufe 1)' : 'Freigegeben (Stufe 2)'}
                  </Badge>
                </div>
                {!freshness.mediaVisible ? (
                  <p role="status" className="text-sm text-muted-foreground">
                    {freshness.neutralScreenReason ?? 'Medien bei unbestätigter Verbindung ausgeblendet.'}
                  </p>
                ) : activeMedia ? (
                  <div className="rounded-md border bg-muted/30 p-4 space-y-2">
                    <p className="text-base font-medium">{activeMedia.taskTitle}</p>
                    <p className="text-sm text-muted-foreground">
                      {activeMedia.capturedAt}
                      {activeMedia.uploadedAt ? ` · Upload ${activeMedia.uploadedAt}` : ''}
                    </p>
                    <p className="text-sm">{activeMedia.note}</p>
                    {activeMedia.gpsStripped ? (
                      <p className="text-xs text-muted-foreground">GPS-Metadaten für TV-Kopie entfernt</p>
                    ) : null}
                    {view.media.length > 1 ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setMediaIndex(idx => (idx + 1) % view.media.length)}
                      >
                        Nächste Aufnahme ({(mediaIndex % view.media.length) + 1}/{view.media.length})
                      </Button>
                    ) : null}
                  </div>
                ) : null}

                {!isFullscreen ? (
                  <details className="rounded-md border bg-muted/10 p-3 text-xs">
                    <summary className="cursor-pointer font-medium">
                      Medienfreigabe verwalten ({projectMedia.length})
                    </summary>
                    <div className="mt-3 space-y-2">
                      <Input
                        aria-label="Bildunterschrift oder Aufgabenbezug"
                        value={mediaTitle}
                        placeholder="z. B. Hallenfeld B – Anschlussblech"
                        onChange={event => setMediaTitle(event.target.value)}
                      />
                      <Input
                        type="date"
                        aria-label="Aufnahmedatum"
                        value={mediaCapturedDate}
                        onChange={event => setMediaCapturedDate(event.target.value)}
                      />
                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border bg-background px-2.5 py-1.5 font-medium hover:bg-muted/40">
                        <span>Foto / Clip hinzufügen</span>
                        <input
                          type="file"
                          className="sr-only"
                          accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
                          onChange={event => {
                            const file = event.target.files?.[0];
                            event.target.value = '';
                            if (!file) return;
                            const fingerprint = `${file.name}:${file.size}:${file.lastModified}`;
                            const check = validateSiteMonitorMediaUpload({
                              fileName: file.name,
                              mimeType: file.type,
                              sizeBytes: file.size,
                              fingerprint,
                              existingItems: projectMedia,
                            });
                            if ('error' in check) {
                              setMediaError(check.error);
                              return;
                            }
                            setMediaError('');
                            const item: SiteMonitorMediaItem = {
                              id: `media-${Date.now()}`,
                              taskTitle: mediaTitle.trim() || file.name,
                              capturedAt: mediaCapturedDate || today,
                              uploadedAt: today,
                              note: `${check.kind === 'video' ? 'Video-Clip' : 'Foto'} · Entwurf (nicht am TV sichtbar)`,
                              isExample: false,
                              mimeType: file.type,
                              sizeBytes: file.size,
                              fingerprint,
                              status: 'DRAFT',
                              gpsStripped: true,
                              statusHistory: [
                                { status: 'DRAFT', changedAt: today, changedBy: 'Projektleitung' },
                              ],
                            };
                            setProjectMedia(prev => [...prev, item]);
                            setMediaTitle('');
                          }}
                        />
                      </label>
                      {mediaError ? (
                        <p role="alert" className="text-destructive">
                          {mediaError}
                        </p>
                      ) : null}
                      {projectMedia.length > 0 ? (
                        <ul className="space-y-1.5 pt-1">
                          {projectMedia.map(item => (
                            <li key={item.id} className="rounded border bg-background p-2 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-medium">{item.taskTitle}</span>
                                <Badge variant="outline">
                                  {item.status === 'APPROVED'
                                    ? 'Freigegeben'
                                    : item.status === 'WITHDRAWN'
                                      ? 'Zurückgezogen'
                                      : 'Entwurf'}
                                </Badge>
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {(['APPROVED', 'WITHDRAWN'] as SiteMonitorMediaStatus[]).map(next => (
                                  <Button
                                    key={next}
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={item.status === next}
                                    onClick={() =>
                                      setProjectMedia(prev =>
                                        prev.map(entry =>
                                          entry.id === item.id
                                            ? transitionSiteMonitorMediaStatus(
                                                entry,
                                                next,
                                                'Projektleitung',
                                                today,
                                              )
                                            : entry,
                                        ),
                                      )
                                    }
                                  >
                                    {next === 'APPROVED' ? 'Freigeben' : 'Zurückziehen'}
                                  </Button>
                                ))}
                              </div>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  </details>
                ) : null}
              </section>

              <section aria-label="Standortwetter" className="rounded-lg border bg-card p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-lg font-semibold">Wetter · {view.locationName}</h4>
                  {!isFullscreen ? (
                    <select
                      aria-label="DWD-Referenzstation wählen"
                      className="h-8 rounded-md border bg-background px-2 text-xs"
                      value={weatherStationId}
                      onChange={event => setWeatherStationId(event.target.value)}
                    >
                      <option value="none">Keine Station (Offline)</option>
                      {SITE_MONITOR_DWD_STATIONS.map(station => (
                        <option key={station.stationId} value={station.stationId}>
                          {station.label}
                        </option>
                      ))}
                    </select>
                  ) : null}
                </div>
                {view.weather.available ? (
                  <div className="space-y-1.5 text-base">
                    <p>{view.weather.temperatureCelsius} °C · Niederschlag {view.weather.precipitationPercent}%</p>
                    <p className="text-sm text-muted-foreground">
                      Windböen {view.weather.windGustKmh} km/h · {view.weather.source} ({view.weather.forecastTime})
                    </p>
                    {view.weather.warningText ? (
                      <div
                        role="note"
                        aria-label="Amtliche Wetterwarnung"
                        className="rounded border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs font-medium text-amber-900 dark:text-amber-200"
                      >
                        {view.weather.warningText} (keine automatische Terminverschiebung)
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <p role="status" className="text-base text-muted-foreground">
                    {view.weather.unavailableReason ?? 'Wetter derzeit nicht verfügbar'}
                  </p>
                )}
              </section>

              {!isFullscreen ? (
                <section aria-label="Geräte-Kopplung" className="rounded-lg border bg-card p-4 space-y-2 text-xs">
                  <h4 className="text-sm font-semibold">Geräte-Kopplung (Stufe 3/4)</h4>
                  {pairingSession && pairingSession.revokedAt === null ? (
                    <div className="space-y-2">
                      <p>
                        Einmalcode: <strong className="font-mono text-sm">{pairingSession.code}</strong>
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setLastConfirmedAtMs(Date.now())}
                        >
                          Stand bestätigen
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          onClick={() =>
                            setPairingSession(prev =>
                              prev ? revokeSiteMonitorPairing(prev, Date.now()) : prev,
                            )
                          }
                        >
                          Gerät widerrufen
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setLastConfirmedAtMs(Date.now());
                        setPairingSession(createSiteMonitorPairingCode(projectName, Date.now(), 10));
                      }}
                    >
                      Einmalcode für Bildschirm erzeugen
                    </Button>
                  )}
                </section>
              ) : null}
            </aside>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
