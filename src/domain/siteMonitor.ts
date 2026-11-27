import type { CentralTask } from '@/services/api/projectTasks.api';

export type SiteMonitorMediaStatus = 'DRAFT' | 'APPROVED' | 'WITHDRAWN';

export interface SiteMonitorPairingSession {
  id: string;
  code: string;
  projectId: string;
  createdAt: number;
  expiresAt: number;
  pairedAt: number | null;
  revokedAt: number | null;
}

export interface SiteMonitorFreshnessState {
  mediaVisible: boolean;
  scheduleVisible: boolean;
  neutralScreenReason: string | null;
}

const MEDIA_STALE_MS = 60_000;
const SCHEDULE_STALE_MS = 15 * 60_000;

export function createSiteMonitorPairingCode(
  projectId: string,
  nowMs: number = Date.now(),
  ttlMinutes = 10,
): SiteMonitorPairingSession {
  const suffix = String(Math.abs(nowMs) % 1_000_000).padStart(6, '0');
  return {
    id: `pair-${nowMs}`,
    code: `${suffix.slice(0, 3)}-${suffix.slice(3, 6)}`,
    projectId,
    createdAt: nowMs,
    expiresAt: nowMs + Math.max(1, ttlMinutes) * 60_000,
    pairedAt: null,
    revokedAt: null,
  };
}

export function redeemSiteMonitorPairingCode(
  session: SiteMonitorPairingSession,
  submittedCode: string,
  nowMs: number = Date.now(),
): { ok: true; session: SiteMonitorPairingSession } | { ok: false; error: string } {
  if (session.revokedAt !== null) {
    return { ok: false, error: 'Geräte-Kopplung wurde widerrufen.' };
  }
  if (session.pairedAt !== null) {
    return { ok: false, error: 'Einmalcode wurde bereits verwendet.' };
  }
  if (nowMs > session.expiresAt) {
    return { ok: false, error: 'Einmalcode ist abgelaufen.' };
  }
  const normalizedSubmitted = submittedCode.replace(/[^0-9A-Za-z]/g, '').toUpperCase();
  const normalizedExpected = session.code.replace(/[^0-9A-Za-z]/g, '').toUpperCase();
  if (!normalizedSubmitted || normalizedSubmitted !== normalizedExpected) {
    return { ok: false, error: 'Ungültiger Kopplungscode.' };
  }
  return {
    ok: true,
    session: { ...session, pairedAt: nowMs },
  };
}

export function revokeSiteMonitorPairing(
  session: SiteMonitorPairingSession,
  nowMs: number = Date.now(),
): SiteMonitorPairingSession {
  return {
    ...session,
    revokedAt: nowMs,
  };
}

export function evaluateSiteMonitorFreshness(params: {
  lastConfirmedAtMs: number;
  nowMs: number;
  pairing?: SiteMonitorPairingSession | null;
}): SiteMonitorFreshnessState {
  if (params.pairing && params.pairing.revokedAt !== null) {
    return {
      mediaVisible: false,
      scheduleVisible: false,
      neutralScreenReason: 'Gerätezugriff widerrufen – neutraler Bildschirm aktiv.',
    };
  }
  const ageMs = Math.max(0, params.nowMs - params.lastConfirmedAtMs);
  if (ageMs > SCHEDULE_STALE_MS) {
    return {
      mediaVisible: false,
      scheduleVisible: false,
      neutralScreenReason: 'Verbindung seit über 15 Minuten unbestätigt – neutraler Bildschirm aktiv.',
    };
  }
  if (ageMs > MEDIA_STALE_MS) {
    return {
      mediaVisible: false,
      scheduleVisible: true,
      neutralScreenReason: 'Verbindung seit über 1 Minute unbestätigt – Medien ausgeblendet.',
    };
  }
  return {
    mediaVisible: true,
    scheduleVisible: true,
    neutralScreenReason: null,
  };
}

export interface SiteMonitorMediaHistoryEntry {
  status: SiteMonitorMediaStatus;
  changedAt: string;
  changedBy: string;
  reason?: string;
}

export interface SiteMonitorMediaItem {
  id: string;
  taskTitle: string;
  taskId?: string | null;
  capturedAt: string;
  uploadedAt?: string;
  note: string;
  isExample: boolean;
  mimeType?: string;
  sizeBytes?: number;
  fingerprint?: string;
  status?: SiteMonitorMediaStatus;
  gpsStripped?: boolean;
  previewUrl?: string;
  statusHistory?: SiteMonitorMediaHistoryEntry[];
}

const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_VIDEO_MIME_TYPES = new Set(['video/mp4', 'video/webm']);
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

export function validateSiteMonitorMediaUpload(input: {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  fingerprint: string;
  existingItems: SiteMonitorMediaItem[];
}): { ok: true; kind: 'image' | 'video' } | { ok: false; error: string } {
  const mime = input.mimeType.trim().toLowerCase();
  const isImage = ALLOWED_IMAGE_MIME_TYPES.has(mime);
  const isVideo = ALLOWED_VIDEO_MIME_TYPES.has(mime);

  if (!isImage && !isVideo) {
    return {
      ok: false,
      error: `Dateityp „${input.mimeType || input.fileName}“ nicht zulässig (erlaubt: JPEG, PNG, WebP, MP4, WebM).`,
    };
  }
  if (!Number.isFinite(input.sizeBytes) || input.sizeBytes <= 0) {
    return { ok: false, error: 'Leere oder ungültige Mediendatei.' };
  }
  const maxBytes = isImage ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
  if (input.sizeBytes > maxBytes) {
    return {
      ok: false,
      error: isImage
        ? 'Foto überschreitet die maximale Größe von 15 MiB.'
        : 'Video-Clip überschreitet die maximale Größe von 50 MiB.',
    };
  }
  if (input.existingItems.some(item => item.fingerprint && item.fingerprint === input.fingerprint)) {
    return {
      ok: false,
      error: 'Wiederholung am selben Upload erkannt: Datei liegt bereits vor.',
    };
  }
  return { ok: true, kind: isImage ? 'image' : 'video' };
}

export function transitionSiteMonitorMediaStatus(
  item: SiteMonitorMediaItem,
  nextStatus: SiteMonitorMediaStatus,
  changedBy: string,
  changedAt: string,
  reason?: string,
): SiteMonitorMediaItem {
  const history = item.statusHistory ?? [];
  return {
    ...item,
    status: nextStatus,
    gpsStripped: nextStatus === 'APPROVED' ? true : item.gpsStripped,
    statusHistory: [
      ...history,
      {
        status: nextStatus,
        changedAt,
        changedBy: changedBy.trim() || 'Projektleitung',
        ...(reason?.trim() ? { reason: reason.trim() } : {}),
      },
    ],
  };
}

export interface SiteMonitorWeather {
  available: boolean;
  stationId?: string;
  source?: string;
  forecastTime?: string;
  temperatureCelsius?: number;
  precipitationPercent?: number;
  windGustKmh?: number;
  warningText?: string | null;
  unavailableReason?: string;
}

export interface SiteMonitorDwdStationPreset {
  stationId: string;
  label: string;
  temperatureCelsius: number;
  precipitationPercent: number;
  windGustKmh: number;
  warningText: string | null;
}

export const SITE_MONITOR_DWD_STATIONS: SiteMonitorDwdStationPreset[] = [
  {
    stationId: '10147',
    label: 'DWD 10147 · Hamburg-Fuhlsbüttel',
    temperatureCelsius: 8,
    precipitationPercent: 65,
    windGustKmh: 52,
    warningText: 'Amtliche Warnung vor Windböen (Stufe 1 · bis 55 km/h)',
  },
  {
    stationId: '10382',
    label: 'DWD 10382 · Berlin-Brandenburg',
    temperatureCelsius: 11,
    precipitationPercent: 20,
    windGustKmh: 28,
    warningText: null,
  },
  {
    stationId: '10637',
    label: 'DWD 10637 · Frankfurt/Main',
    temperatureCelsius: 13,
    precipitationPercent: 30,
    windGustKmh: 34,
    warningText: null,
  },
  {
    stationId: '10865',
    label: 'DWD 10865 · München-Stadt',
    temperatureCelsius: 2,
    precipitationPercent: 75,
    windGustKmh: 40,
    warningText: 'Amtlicher Hinweis auf Bodenfrost und Nässe',
  },
];

export function resolveSiteMonitorStationWeather(
  stationId: string | null | undefined,
  forecastDate: string,
): SiteMonitorWeather {
  if (!stationId || stationId === 'none') {
    return {
      available: false,
      unavailableReason: 'Wetter derzeit nicht verfügbar',
    };
  }
  const station = SITE_MONITOR_DWD_STATIONS.find(entry => entry.stationId === stationId);
  if (!station) {
    return {
      available: false,
      unavailableReason: 'Wetter derzeit nicht verfügbar',
    };
  }
  return {
    available: true,
    stationId: station.stationId,
    source: `${station.label} (DWD Open Data MOSMIX)`,
    forecastTime: `${forecastDate} · 06:00 UTC`,
    temperatureCelsius: station.temperatureCelsius,
    precipitationPercent: station.precipitationPercent,
    windGustKmh: station.windGustKmh,
    warningText: station.warningText,
  };
}

export function evaluateWeatherSensitiveTaskHint(
  taskTitle: string,
  weather: SiteMonitorWeather,
): string | null {
  if (!weather.available) return null;
  const normalized = taskTitle.toLowerCase();
  const isWindSensitive =
    /kran|hub|montage|träger|stütz|dach|fassade|gerüst|bühne/.test(normalized);
  const isMoistureOrColdSensitive =
    /korrosion|beschicht|lack|beton|verguss|abdicht|schweiß|außen/.test(normalized);

  const hints: string[] = [];
  if (isWindSensitive && (weather.windGustKmh ?? 0) >= 45) {
    hints.push(`Wetterhinweis: Windböen ${weather.windGustKmh} km/h (Kran-/Montagefreigabe prüfen)`);
  }
  if (isMoistureOrColdSensitive && (weather.precipitationPercent ?? 0) >= 60) {
    hints.push(`Wetterhinweis: Niederschlag ${weather.precipitationPercent}% (Oberflächen-/Witterungsschutz prüfen)`);
  }
  if (isMoistureOrColdSensitive && (weather.temperatureCelsius ?? 10) <= 3) {
    hints.push(`Wetterhinweis: Temperatur ${weather.temperatureCelsius} °C (Mindestverarbeitungstemperatur prüfen)`);
  }
  return hints.length > 0 ? hints.join(' · ') : null;
}

export interface SiteMonitorTaskCard {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  bufferDays: number;
  bufferUntil: string;
  assigneeName: string | null;
  status: CentralTask['status'];
  weatherHint?: string | null;
}

export interface SiteMonitorView {
  projectName: string;
  locationName: string;
  today: string;
  previewEndDate: string;
  confirmedAtLabel: string;
  overdueTasks: SiteMonitorTaskCard[];
  dueTodayTasks: SiteMonitorTaskCard[];
  upcomingTasks: SiteMonitorTaskCard[];
  media: SiteMonitorMediaItem[];
  weather: SiteMonitorWeather;
}

const addCalendarDays = (isoDate: string, days: number): string => {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

const toCard = (task: CentralTask, weather: SiteMonitorWeather): SiteMonitorTaskCard => ({
  id: task.id,
  title: task.title,
  startDate: task.startDate,
  endDate: task.endDate,
  bufferDays: task.bufferDays,
  bufferUntil: task.bufferUntil,
  assigneeName: task.assigneeName,
  status: task.status,
  weatherHint: evaluateWeatherSensitiveTaskHint(task.title, weather),
});

export const EXAMPLE_SITE_MONITOR_MEDIA: SiteMonitorMediaItem[] = [
  {
    id: 'example-1',
    taskTitle: 'Stahlträger-Montage Hallenfeld B',
    capturedAt: 'Beispielaufnahme · Stand 08:30',
    note: 'Beispieldaten (Stufe 1): Freigegebene Baustellenfotos erscheinen hier nach Projektmedien-Anbindung.',
    isExample: true,
  },
  {
    id: 'example-2',
    taskTitle: 'Anschlussbleche & Korrosionsschutz',
    capturedAt: 'Beispielaufnahme · Stand 11:15',
    note: 'Beispieldaten (Stufe 1): Ruhige Rotation ohne personenbezogene Aufnahmen oder Kosten.',
    isExample: true,
  },
];

export function buildSiteMonitorView(params: {
  projectName: string;
  locationName?: string | null;
  today: string;
  confirmedAtLabel?: string;
  tasks: CentralTask[];
  media?: SiteMonitorMediaItem[];
  weather?: SiteMonitorWeather;
}): SiteMonitorView {
  const previewEndDate = addCalendarDays(params.today, 7);
  const resolvedWeather: SiteMonitorWeather = params.weather ?? {
    available: false,
    unavailableReason: 'Wetter derzeit nicht verfügbar',
  };
  const active = params.tasks.filter(
    task => task.status !== 'DONE' && task.status !== 'CANCELLED',
  );

  const overdueTasks: SiteMonitorTaskCard[] = [];
  const dueTodayTasks: SiteMonitorTaskCard[] = [];
  const upcomingTasks: SiteMonitorTaskCard[] = [];

  for (const task of active) {
    if (task.endDate < params.today) {
      overdueTasks.push(toCard(task, resolvedWeather));
    } else if (task.startDate <= params.today && task.endDate >= params.today) {
      dueTodayTasks.push(toCard(task, resolvedWeather));
    } else if (task.startDate > params.today && task.startDate <= previewEndDate) {
      upcomingTasks.push(toCard(task, resolvedWeather));
    }
  }

  const approvedMedia = (params.media ?? []).filter(
    item => item.isExample || item.status === 'APPROVED',
  );

  return {
    projectName: params.projectName.trim() || 'Projekt',
    locationName: params.locationName?.trim() || 'Standort nicht hinterlegt',
    today: params.today,
    previewEndDate,
    confirmedAtLabel: params.confirmedAtLabel ?? params.today,
    overdueTasks,
    dueTodayTasks,
    upcomingTasks,
    media: approvedMedia.length > 0 ? approvedMedia : EXAMPLE_SITE_MONITOR_MEDIA,
    weather: resolvedWeather,
  };
}
