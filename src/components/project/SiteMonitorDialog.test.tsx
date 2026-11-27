import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DialogManagerProvider } from '@/contexts/DialogManagerContext';
import { SiteMonitorDialog } from './SiteMonitorDialog';
import type { CentralTask } from '@/services/api/projectTasks.api';

const makeTask = (overrides: Partial<CentralTask>): CentralTask => ({
  id: 't1',
  title: 'Träger montieren',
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

describe('SiteMonitorDialog (Stufe 1)', () => {
  it('renders project header, task groups with separated buffer, example media and unavailable weather', async () => {
    const user = userEvent.setup();
    render(
      <DialogManagerProvider>
        <SiteMonitorDialog
          open
          onOpenChange={jest.fn()}
          projectName="Halle Nord · Bauabschnitt 2"
          locationName="Hamburg"
          today="2026-11-12"
          tasks={[
            makeTask({ id: 't-now', title: 'Stützen ausrichten', startDate: '2026-11-12', endDate: '2026-11-12', bufferDays: 2, bufferUntil: '2026-11-14' }),
          ]}
        />
      </DialogManagerProvider>,
    );

    expect(screen.getByText(/Baustellenmonitor · Halle Nord/)).toBeInTheDocument();
    expect(screen.getByText('Stützen ausrichten')).toBeInTheDocument();
    expect(screen.getByText(/Puffer: 2 Tag\(e\) \(bis 2026-11-14\)/)).toBeInTheDocument();
    expect(screen.getByText('Beispieldaten (Stufe 1)')).toBeInTheDocument();
    expect(screen.getByText('Wetter derzeit nicht verfügbar')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Nächste Aufnahme/i }));
    expect(screen.getByText('Anschlussbleche & Korrosionsschutz')).toBeInTheDocument();

    await user.selectOptions(
      screen.getByLabelText('DWD-Referenzstation wählen'),
      '10147',
    );
    expect(screen.getByText(/8 °C · Niederschlag 65%/)).toBeInTheDocument();
    expect(screen.getByRole('note', { name: /Amtliche Wetterwarnung/i })).toHaveTextContent(
      /Amtliche Warnung vor Windböen/i,
    );
    expect(screen.getByText(/Wetterhinweis: Windböen 52 km\/h/i)).toBeInTheDocument();
  });
});
