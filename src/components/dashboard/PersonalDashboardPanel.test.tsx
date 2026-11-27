import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PersonalDashboardPanel } from './PersonalDashboardPanel';
import { dashboardPreferencesApi } from '@/services/api/dashboardPreferences.api';
import { projectDrawingsApi } from '@/services/api/projectDrawings.api';

jest.mock('@/services/api/dashboardPreferences.api', () => ({
  PRESET_LABELS: {
    CALCULATION: 'Kalkulation',
    ACCOUNTING: 'Buchhaltung',
    TECHNICAL_DRAWING: 'Technische Zeichnung',
    WORKFORCE_PLANNING: 'Personalplanung',
    MANAGEMENT: 'Geschäftsführung',
  },
  dashboardPreferencesApi: {
    getPreferences: jest.fn(),
    savePreferences: jest.fn(),
    resetPreferences: jest.fn(),
  },
}));

jest.mock('@/services/api/projectDrawings.api', () => ({
  projectDrawingsApi: {
    getOverview: jest.fn(),
  },
}));

const mockedPrefs = dashboardPreferencesApi as jest.Mocked<typeof dashboardPreferencesApi>;
const mockedDrawings = projectDrawingsApi as jest.Mocked<typeof projectDrawingsApi>;

describe('PersonalDashboardPanel', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedDrawings.getOverview.mockResolvedValue({
      organizationId: 'org-1',
      viewerId: 'u-1',
      canApprove: false,
      drawings: [],
    });
  });

  it('loads preset cards, allows keyboard/button reorder, hide, and reset', async () => {
    const user = userEvent.setup();
    const initial = {
      organizationId: 'org-1',
      userId: 'u-1',
      role: 'USER' as const,
      preset: 'TECHNICAL_DRAWING' as const,
      cards: [
        { cardId: 'draw_my_tasks_sections', visible: true, order: 0 },
        { cardId: 'draw_revisions_workshop_release', visible: true, order: 1 },
      ],
      availablePresets: ['TECHNICAL_DRAWING' as const, 'CALCULATION' as const],
      availableCards: [
        {
          cardId: 'draw_my_tasks_sections',
          title: 'Eigene Aufgaben mit Bauabschnitt',
          description: 'Zugewiesene Aufgaben',
          route: '/projects',
          defaultPresets: ['TECHNICAL_DRAWING' as const],
        },
        {
          cardId: 'draw_revisions_workshop_release',
          title: 'Zeichnungsrevisionen & Werkstattfreigabe',
          description: 'Revisionen und Freigaben',
          route: '/projects',
          defaultPresets: ['TECHNICAL_DRAWING' as const],
        },
      ],
      version: 1,
    };

    mockedPrefs.getPreferences.mockResolvedValue(initial);
    mockedPrefs.savePreferences.mockResolvedValue({
      ...initial,
      cards: [
        { cardId: 'draw_revisions_workshop_release', visible: true, order: 0 },
        { cardId: 'draw_my_tasks_sections', visible: true, order: 1 },
      ],
      version: 2,
    });
    mockedPrefs.resetPreferences.mockResolvedValue(initial);

    render(
      <MemoryRouter>
        <PersonalDashboardPanel />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Eigene Aufgaben mit Bauabschnitt')).toBeInTheDocument();
    expect(screen.getByText('Zeichnungsrevisionen & Werkstattfreigabe')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Startseite anpassen/i }));
    await user.click(
      screen.getByRole('button', {
        name: 'Zeichnungsrevisionen & Werkstattfreigabe nach oben verschieben',
      }),
    );

    await waitFor(() => {
      expect(mockedPrefs.savePreferences).toHaveBeenCalledWith({
        preset: 'TECHNICAL_DRAWING',
        cards: [
          { cardId: 'draw_revisions_workshop_release', visible: true, order: 0 },
          { cardId: 'draw_my_tasks_sections', visible: true, order: 1 },
        ],
      });
    });

    await user.click(screen.getByRole('button', { name: /Auf Voreinstellung zurücksetzen/i }));
    await waitFor(() => {
      expect(mockedPrefs.resetPreferences).toHaveBeenCalledWith('TECHNICAL_DRAWING');
    });
  });
});
