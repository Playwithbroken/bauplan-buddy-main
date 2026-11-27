import { apiClient, type ApiRequestOptions } from '@/services/apiClient';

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

export interface DashboardCardMetadata {
  cardId: string;
  title: string;
  description: string;
  route: string;
  defaultPresets: DashboardPreset[];
}

export interface UserDashboardPreferencesResponse {
  organizationId: string;
  userId: string;
  role: 'ADMIN' | 'MANAGER' | 'USER';
  preset: DashboardPreset;
  cards: DashboardCardLayoutItem[];
  availablePresets: DashboardPreset[];
  availableCards: DashboardCardMetadata[];
  version: number;
}

export const PRESET_LABELS: Record<DashboardPreset, string> = {
  CALCULATION: 'Kalkulation',
  ACCOUNTING: 'Buchhaltung',
  TECHNICAL_DRAWING: 'Technische Zeichnung',
  WORKFORCE_PLANNING: 'Personalplanung',
  MANAGEMENT: 'Geschäftsführung',
};

type Envelope<T> = { data: T } | T;
const unwrap = <T>(value: Envelope<T>): T =>
  (value as { data: T }).data ?? (value as T);

export const dashboardPreferencesApi = {
  async getPreferences(options?: ApiRequestOptions): Promise<UserDashboardPreferencesResponse> {
    const response = await apiClient.get<Envelope<UserDashboardPreferencesResponse>>(
      '/projects/dashboard-preferences',
      options,
    );
    return unwrap(response);
  },

  async savePreferences(
    payload: { preset: DashboardPreset; cards: DashboardCardLayoutItem[] },
    options?: ApiRequestOptions,
  ): Promise<UserDashboardPreferencesResponse> {
    const response = await apiClient.put<Envelope<UserDashboardPreferencesResponse>>(
      '/projects/dashboard-preferences',
      payload,
      options,
    );
    return unwrap(response);
  },

  async resetPreferences(
    preset?: DashboardPreset,
    options?: ApiRequestOptions,
  ): Promise<UserDashboardPreferencesResponse> {
    const response = await apiClient.post<Envelope<UserDashboardPreferencesResponse>>(
      '/projects/dashboard-preferences/reset',
      preset ? { preset } : {},
      options,
    );
    return unwrap(response);
  },
};
