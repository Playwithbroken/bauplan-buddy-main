import {
  buildSiteMonitorView,
  createSiteMonitorPairingCode,
  evaluateSiteMonitorFreshness,
  evaluateWeatherSensitiveTaskHint,
  redeemSiteMonitorPairingCode,
  resolveSiteMonitorStationWeather,
  revokeSiteMonitorPairing,
  transitionSiteMonitorMediaStatus,
  validateSiteMonitorMediaUpload,
  type SiteMonitorMediaItem,
} from './siteMonitor';
import type { CentralTask } from '@/services/api/projectTasks.api';

const makeTask = (overrides: Partial<CentralTask>): CentralTask => ({
  id: 't1',
  title: 'Aufgabe',
  description: '',
  startDate: '2026-11-12',
  endDate: '2026-11-12',
  bufferDays: 2,
  bufferUntil: '2026-11-14',
  assigneeId: null,
  assigneeName: 'Max Bau',
  assigneeAvailable: true,
  plannedMinutes: 120,
  calendarMode: 'CALENDAR_DAYS',
  calendarWarnings: { nonWorkingStart: false, nonWorkingEnd: false },
  predecessorIds: null,
  dependencyState: {
    count: 0,
    openCount: 0,
    cancelledCount: 0,
    blocked: false,
    earliestStartDate: null,
    outsideCalendar: false,
    scheduleConflict: false,
  },
  status: 'TODO',
  version: 1,
  requestKey: null,
  canChangeStatus: true,
  changes: [],
  ...overrides,
});

describe('buildSiteMonitorView (Baustellenmonitor Stufe 1)', () => {
  it('partitions overdue, today, and 7-day upcoming tasks while excluding DONE/CANCELLED', () => {
    const view = buildSiteMonitorView({
      projectName: 'Halle Nord',
      locationName: 'Hamburg',
      today: '2026-11-12',
      tasks: [
        makeTask({ id: 'over', title: 'Überfällig', startDate: '2026-11-08', endDate: '2026-11-10', bufferDays: 1, bufferUntil: '2026-11-11' }),
        makeTask({ id: 'now', title: 'Heute', startDate: '2026-11-11', endDate: '2026-11-13', bufferDays: 3, bufferUntil: '2026-11-16' }),
        makeTask({ id: 'next', title: 'Nächste Woche', startDate: '2026-11-18', endDate: '2026-11-19', bufferDays: 0, bufferUntil: '2026-11-19' }),
        makeTask({ id: 'far', title: 'Später', startDate: '2026-11-25', endDate: '2026-11-26' }),
        makeTask({ id: 'done', title: 'Erledigt', startDate: '2026-11-10', endDate: '2026-11-10', status: 'DONE' }),
      ],
    });

    expect(view.overdueTasks.map(t => t.id)).toEqual(['over']);
    expect(view.dueTodayTasks.map(t => t.id)).toEqual(['now']);
    expect(view.upcomingTasks.map(t => t.id)).toEqual(['next']);
    expect(view.dueTodayTasks[0].bufferDays).toBe(3);
    expect(view.weather.available).toBe(false);
    expect(view.weather.unavailableReason).toBe('Wetter derzeit nicht verfügbar');
    expect(view.media.every(m => m.isExample)).toBe(true);
  });
});

describe('SiteMonitor Stage 2 media validation & approval', () => {
  it('validates file type, size limits, and detects duplicate uploads', () => {
    const existing: SiteMonitorMediaItem[] = [
      {
        id: 'm1',
        taskTitle: 'Foto 1',
        capturedAt: '2026-11-12',
        uploadedAt: '2026-11-12',
        note: 'Entwurf',
        isExample: false,
        fingerprint: 'foto1.jpg:1000:1',
        status: 'DRAFT',
      },
    ];

    expect(
      validateSiteMonitorMediaUpload({
        fileName: 'bad.exe',
        mimeType: 'application/x-msdownload',
        sizeBytes: 1000,
        fingerprint: 'bad.exe:1000:1',
        existingItems: existing,
      }).ok,
    ).toBe(false);

    expect(
      validateSiteMonitorMediaUpload({
        fileName: 'foto1.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 1000,
        fingerprint: 'foto1.jpg:1000:1',
        existingItems: existing,
      }),
    ).toEqual({
      ok: false,
      error: 'Wiederholung am selben Upload erkannt: Datei liegt bereits vor.',
    });

    expect(
      validateSiteMonitorMediaUpload({
        fileName: 'foto2.png',
        mimeType: 'image/png',
        sizeBytes: 2048,
        fingerprint: 'foto2.png:2048:2',
        existingItems: existing,
      }),
    ).toEqual({ ok: true, kind: 'image' });
  });

  it('shows only APPROVED project media on the monitor and hides DRAFT/WITHDRAWN with history', () => {
    const draft: SiteMonitorMediaItem = {
      id: 'm1',
      taskTitle: 'Hallenfeld B',
      capturedAt: '2026-11-10',
      uploadedAt: '2026-11-12',
      note: 'Stahlträger',
      isExample: false,
      status: 'DRAFT',
    };

    const viewDraft = buildSiteMonitorView({
      projectName: 'Halle Nord',
      today: '2026-11-12',
      tasks: [],
      media: [draft],
    });
    expect(viewDraft.media.every(m => m.isExample)).toBe(true);

    const approved = transitionSiteMonitorMediaStatus(draft, 'APPROVED', 'Bauleiter', '2026-11-12');
    expect(approved.gpsStripped).toBe(true);
    expect(approved.statusHistory).toHaveLength(1);

    const viewApproved = buildSiteMonitorView({
      projectName: 'Halle Nord',
      today: '2026-11-12',
      tasks: [],
      media: [approved],
    });
    expect(viewApproved.media.map(m => m.id)).toEqual(['m1']);

    const withdrawn = transitionSiteMonitorMediaStatus(approved, 'WITHDRAWN', 'Bauleiter', '2026-11-12');
    const viewWithdrawn = buildSiteMonitorView({
      projectName: 'Halle Nord',
      today: '2026-11-12',
      tasks: [],
      media: [withdrawn],
    });
    expect(viewWithdrawn.media.every(m => m.isExample)).toBe(true);
  });
});

describe('SiteMonitor Stage 3 & 4 pairing and freshness timeouts', () => {
  it('enforces single-use, expiration, and revocation on pairing codes', () => {
    const start = 1_700_000_123_456;
    const session = createSiteMonitorPairingCode('proj-1', start, 10);

    expect(redeemSiteMonitorPairingCode(session, '999-999', start + 1000).ok).toBe(false);
    expect(redeemSiteMonitorPairingCode(session, session.code, start + 11 * 60_000)).toEqual({
      ok: false,
      error: 'Einmalcode ist abgelaufen.',
    });

    const redeemed = redeemSiteMonitorPairingCode(session, session.code, start + 5_000);
    expect(redeemed.ok).toBe(true);
    if (!redeemed.ok) return;

    expect(redeemSiteMonitorPairingCode(redeemed.session, session.code, start + 6_000)).toEqual({
      ok: false,
      error: 'Einmalcode wurde bereits verwendet.',
    });

    const revoked = revokeSiteMonitorPairing(redeemed.session, start + 10_000);
    const freshness = evaluateSiteMonitorFreshness({
      lastConfirmedAtMs: start + 10_000,
      nowMs: start + 10_500,
      pairing: revoked,
    });
    expect(freshness.mediaVisible).toBe(false);
    expect(freshness.scheduleVisible).toBe(false);
    expect(freshness.neutralScreenReason).toContain('widerrufen');
  });

  it('hides media after 1 minute and switches to neutral screen after 15 minutes stale', () => {
    const confirmed = 1_700_000_000_000;
    expect(
      evaluateSiteMonitorFreshness({ lastConfirmedAtMs: confirmed, nowMs: confirmed + 30_000 }),
    ).toEqual({
      mediaVisible: true,
      scheduleVisible: true,
      neutralScreenReason: null,
    });

    const staleMedia = evaluateSiteMonitorFreshness({
      lastConfirmedAtMs: confirmed,
      nowMs: confirmed + 65_000,
    });
    expect(staleMedia.mediaVisible).toBe(false);
    expect(staleMedia.scheduleVisible).toBe(true);

    const staleAll = evaluateSiteMonitorFreshness({
      lastConfirmedAtMs: confirmed,
      nowMs: confirmed + 16 * 60_000,
    });
    expect(staleAll.mediaVisible).toBe(false);
    expect(staleAll.scheduleVisible).toBe(false);
    expect(staleAll.neutralScreenReason).toContain('15 Minuten');
  });

  it('resolves DWD MOSMIX station weather and flags weather-sensitive tasks without altering dates', () => {
    const hamburg = resolveSiteMonitorStationWeather('10147', '2026-11-12');
    expect(hamburg.available).toBe(true);
    expect(hamburg.source).toContain('DWD 10147');
    expect(hamburg.warningText).toContain('Windböen');

    const hint = evaluateWeatherSensitiveTaskHint('Stahlträger-Montage mit Kranhub', hamburg);
    expect(hint).toContain('Windböen 52 km/h');

    const view = buildSiteMonitorView({
      projectName: 'Halle Nord',
      today: '2026-11-12',
      weather: hamburg,
      tasks: [
        makeTask({
          id: 'wind-task',
          title: 'Stützen und Dach-Montage',
          startDate: '2026-11-12',
          endDate: '2026-11-12',
        }),
      ],
    });
    expect(view.dueTodayTasks[0].weatherHint).toContain('Windböen 52 km/h');
    expect(view.dueTodayTasks[0].startDate).toBe('2026-11-12');
    expect(view.dueTodayTasks[0].endDate).toBe('2026-11-12');
  });
});
