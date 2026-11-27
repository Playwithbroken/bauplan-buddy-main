import { ProjectInputError } from './projectRecord';
import type { ProjectRole } from '../middleware/organization';

export type DashboardPreset =
  | 'CALCULATION'
  | 'ACCOUNTING'
  | 'TECHNICAL_DRAWING'
  | 'WORKFORCE_PLANNING'
  | 'MANAGEMENT';

export interface DashboardCardLayoutItem {
  cardId: string;
  visible: boolean;
  order: number;
}

export interface DashboardCardDefinition {
  cardId: string;
  title: string;
  description: string;
  route: string;
  allowedRoles: readonly ProjectRole[];
  defaultPresets: readonly DashboardPreset[];
}

export const DASHBOARD_PRESETS: readonly DashboardPreset[] = [
  'CALCULATION',
  'ACCOUNTING',
  'TECHNICAL_DRAWING',
  'WORKFORCE_PLANNING',
  'MANAGEMENT',
] as const;

export const DASHBOARD_CARDS: readonly DashboardCardDefinition[] = [
  // Kalkulation
  {
    cardId: 'calc_inquiries_lv',
    title: 'Neue Anfragen & LV',
    description: 'Eingegangene Leistungsverzeichnisse und offene Kalkulationsanfragen.',
    route: '/quotes',
    allowedRoles: ['ADMIN', 'MANAGER', 'USER'],
    defaultPresets: ['CALCULATION'],
  },
  {
    cardId: 'calc_quote_drafts',
    title: 'Angebotsentwürfe & Fristen',
    description: 'Laufende Angebotsentwürfe und anstehende Abgabefristen.',
    route: '/quotes',
    allowedRoles: ['ADMIN', 'MANAGER', 'USER'],
    defaultPresets: ['CALCULATION'],
  },
  {
    cardId: 'calc_open_quotes_demand',
    title: 'Offene Angebote & Stunden-/Materialbedarf',
    description: 'Geplanter Stunden- und Materialbedarf aus offenen Angeboten.',
    route: '/quotes',
    allowedRoles: ['ADMIN', 'MANAGER'],
    defaultPresets: ['CALCULATION'],
  },

  // Buchhaltung
  {
    cardId: 'acc_invoices_overview',
    title: 'Eingangs- & Ausgangsrechnungen',
    description: 'Aktueller Stand der Ein- und Ausgangsrechnungen im Firmenbestand.',
    route: '/invoices',
    allowedRoles: ['ADMIN', 'MANAGER'],
    defaultPresets: ['ACCOUNTING'],
  },
  {
    cardId: 'acc_einvoice_review',
    title: 'E-Rechnungen zur Prüfung',
    description: 'Eingehende und ausgehende E-Rechnungen mit offenem Prüfstand.',
    route: '/operations',
    allowedRoles: ['ADMIN', 'MANAGER'],
    defaultPresets: ['ACCOUNTING'],
  },
  {
    cardId: 'acc_open_items_payments',
    title: 'Offene Posten, Fälligkeiten & Zahlungen',
    description: 'Fällige Forderungen, Verbindlichkeiten und ungeklärte Bankbuchungen.',
    route: '/invoices',
    allowedRoles: ['ADMIN', 'MANAGER'],
    defaultPresets: ['ACCOUNTING', 'MANAGEMENT'],
  },

  // Technische Zeichnung
  {
    cardId: 'draw_my_tasks_sections',
    title: 'Eigene Aufgaben mit Bauabschnitt',
    description: 'Zugewiesene Projektaufgaben inklusive Bauabschnitt und Fristen.',
    route: '/projects',
    allowedRoles: ['ADMIN', 'MANAGER', 'USER'],
    defaultPresets: ['TECHNICAL_DRAWING'],
  },
  {
    cardId: 'draw_measurements_deadlines',
    title: 'Aufmaß- & Zeichnungstermine',
    description: 'Anstehende Aufmaße und Zeichnungsfristen über aktive Projekte.',
    route: '/projects',
    allowedRoles: ['ADMIN', 'MANAGER', 'USER'],
    defaultPresets: ['TECHNICAL_DRAWING'],
  },
  {
    cardId: 'draw_revisions_workshop_release',
    title: 'Zeichnungsrevisionen & Werkstattfreigabe',
    description: 'Aktuelle Revisionen, ausstehende Prüfungen und Freigaben für die Werkstatt.',
    route: '/projects',
    allowedRoles: ['ADMIN', 'MANAGER', 'USER'],
    defaultPresets: ['TECHNICAL_DRAWING'],
  },

  // Personalplanung
  {
    cardId: 'wp_capacity_forecast',
    title: 'Auslastung 4 / 8 / 12 Wochen',
    description: 'Firmen- und Teamauslastung für feste Aufträge und gewichtete Angebote.',
    route: '/calendar/wochenplan',
    allowedRoles: ['ADMIN', 'MANAGER'],
    defaultPresets: ['WORKFORCE_PLANNING'],
  },
  {
    cardId: 'wp_hours_absences',
    title: 'Verfügbare Stunden & Abwesenheiten',
    description: 'Wochenplan mit Urlaub, Krankheit, Feiertagen und freien Stunden.',
    route: '/calendar/wochenplan',
    allowedRoles: ['ADMIN', 'MANAGER'],
    defaultPresets: ['WORKFORCE_PLANNING'],
  },
  {
    cardId: 'wp_bottlenecks_unassigned',
    title: 'Engpässe & offene Zuordnungen',
    description: 'Überplante Personentage und Aufgaben ohne aktive Mitarbeiterzuordnung.',
    route: '/calendar/wochenplan',
    allowedRoles: ['ADMIN', 'MANAGER'],
    defaultPresets: ['WORKFORCE_PLANNING'],
  },

  // Geschäftsführung
  {
    cardId: 'mgmt_kpis',
    title: 'Belegkennzahlen',
    description: 'Fakturierte Ausgangsrechnungen, freigegebene Eingangsrechnungen und Ergebnis.',
    route: '/dashboard',
    allowedRoles: ['ADMIN', 'MANAGER'],
    defaultPresets: ['MANAGEMENT'],
  },
  {
    cardId: 'mgmt_project_deviations',
    title: 'Projektabweichungen & Nachkalkulation',
    description: 'Soll-/Ist-Vergleich, offene Bestellungen und Terminabweichungen.',
    route: '/projects',
    allowedRoles: ['ADMIN', 'MANAGER'],
    defaultPresets: ['MANAGEMENT'],
  },
  {
    cardId: 'mgmt_pending_decisions',
    title: 'Anstehende Entscheidungen & Freigaben',
    description: 'Offene Rechnungs-, Bestell- und Zeichnungsfreigaben.',
    route: '/operations',
    allowedRoles: ['ADMIN', 'MANAGER'],
    defaultPresets: ['MANAGEMENT'],
  },
] as const;

const CARD_BY_ID = new Map(DASHBOARD_CARDS.map(card => [card.cardId, card]));

export function allowedPresetsForRole(role: ProjectRole): DashboardPreset[] {
  if (role === 'ADMIN' || role === 'MANAGER') {
    return [...DASHBOARD_PRESETS];
  }
  // USER accounts do not get blanket financial or management presets
  return ['TECHNICAL_DRAWING', 'CALCULATION'];
}

export function defaultPresetForRole(role: ProjectRole): DashboardPreset {
  return role === 'ADMIN' || role === 'MANAGER' ? 'MANAGEMENT' : 'TECHNICAL_DRAWING';
}

export function allowedCardsForRole(role: ProjectRole): DashboardCardDefinition[] {
  return DASHBOARD_CARDS.filter(card => card.allowedRoles.includes(role));
}

export function defaultLayoutForPreset(
  preset: DashboardPreset,
  role: ProjectRole,
): DashboardCardLayoutItem[] {
  const allowed = allowedCardsForRole(role);
  const presetCards = allowed.filter(card => card.defaultPresets.includes(preset));
  const otherCards = allowed.filter(card => !card.defaultPresets.includes(preset));

  return [
    ...presetCards.map((card, index) => ({ cardId: card.cardId, visible: true, order: index })),
    ...otherCards.map((card, index) => ({
      cardId: card.cardId,
      visible: false,
      order: presetCards.length + index,
    })),
  ];
}

/**
 * Strips any cards the user's current role is no longer allowed to see,
 * preserves saved ordering/visibility for allowed cards, and appends any newly
 * available cards as hidden at the end.
 */
export function sanitizeLayoutForRole(
  preset: DashboardPreset,
  rawCards: unknown,
  role: ProjectRole,
): { preset: DashboardPreset; cards: DashboardCardLayoutItem[] } {
  const permittedPresets = allowedPresetsForRole(role);
  const effectivePreset = permittedPresets.includes(preset) ? preset : defaultPresetForRole(role);
  const allowed = allowedCardsForRole(role);
  const allowedIds = new Set(allowed.map(c => c.cardId));

  if (!Array.isArray(rawCards)) {
    return { preset: effectivePreset, cards: defaultLayoutForPreset(effectivePreset, role) };
  }

  const seen = new Set<string>();
  const kept: DashboardCardLayoutItem[] = [];

  const parsed = rawCards
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      cardId: typeof item.cardId === 'string' ? item.cardId : '',
      visible: Boolean(item.visible),
      order: typeof item.order === 'number' && Number.isFinite(item.order) ? item.order : idx,
    }))
    .sort((a, b) => a.order - b.order);

  for (const item of parsed) {
    if (!allowedIds.has(item.cardId) || seen.has(item.cardId)) continue;
    seen.add(item.cardId);
    kept.push({ cardId: item.cardId, visible: item.visible, order: kept.length });
  }

  // Append any allowed cards missing from saved layout (hidden unless part of fallback preset when kept is empty)
  for (const def of allowed) {
    if (seen.has(def.cardId)) continue;
    kept.push({
      cardId: def.cardId,
      visible: kept.length === 0 && def.defaultPresets.includes(effectivePreset),
      order: kept.length,
    });
  }

  return { preset: effectivePreset, cards: kept };
}

export function parseDashboardPreferenceInput(
  body: unknown,
  role: ProjectRole,
): { preset: DashboardPreset; cards: DashboardCardLayoutItem[] } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ProjectInputError('dashboard_preference_body_invalid');
  }
  const raw = body as Record<string, unknown>;
  if (typeof raw.preset !== 'string' || !DASHBOARD_PRESETS.includes(raw.preset as DashboardPreset)) {
    throw new ProjectInputError('dashboard_preset_invalid');
  }
  const preset = raw.preset as DashboardPreset;
  if (!allowedPresetsForRole(role).includes(preset)) {
    throw new ProjectInputError('dashboard_preset_forbidden', 403);
  }
  if (raw.cards !== undefined) {
    if (!Array.isArray(raw.cards) || raw.cards.length > 50) {
      throw new ProjectInputError('dashboard_cards_invalid');
    }
    for (const item of raw.cards) {
      if (!item || typeof item !== 'object') {
        throw new ProjectInputError('dashboard_cards_invalid');
      }
      const cardId = (item as Record<string, unknown>).cardId;
      if (typeof cardId !== 'string' || !CARD_BY_ID.has(cardId)) {
        throw new ProjectInputError('dashboard_card_unknown');
      }
      const def = CARD_BY_ID.get(cardId)!;
      if (!def.allowedRoles.includes(role)) {
        throw new ProjectInputError('dashboard_card_forbidden', 403);
      }
    }
  }

  return sanitizeLayoutForRole(
    preset,
    raw.cards ?? defaultLayoutForPreset(preset, role),
    role,
  );
}
