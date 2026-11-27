import { fireEvent, render, screen } from '@testing-library/react';
import { getProjectFinancialOverview } from '@/services/api/managementReportApi';
import { getProjectCostReport } from '@/services/api/projectCosts.api';
import { projectCostFixture } from '@/services/api/projectCosts.api.fixture';
import { getProjectLaborReport } from '@/services/api/projectLabor.api';
import { laborFixture } from '@/services/api/projectLabor.api.fixture';
import { getCostAdjustments } from '@/services/api/projectCostAdjustments.api';
import { getProjectHours, type ProjectHoursReport } from '@/services/api/projectHours.api';
import CentralProjectSollIstView from './CentralProjectSollIstView';

let mockRole = 'MANAGER';
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true, isLoading: false,
  user: { id: 'manager-a', organizationId: 'org-a', role: mockRole, status: 'ACTIVE' } }) }));
jest.mock('@/utils/env', () => ({ getEnvVar: () => undefined }));
jest.mock('@/services/api/managementReportApi', () => ({ getProjectFinancialOverview: jest.fn() }));
jest.mock('@/services/api/projectCosts.api', () => ({ ...jest.requireActual('@/services/api/projectCosts.api'), getProjectCostReport: jest.fn() }));
jest.mock('@/services/api/projectLabor.api', () => ({ getProjectLaborReport: jest.fn() }));
jest.mock('@/services/api/projectCostAdjustments.api', () => ({ getCostAdjustments: jest.fn() }));
jest.mock('@/services/api/projectHours.api', () => ({ getProjectHours: jest.fn() }));
jest.mock('./CentralProjectCostPlan', () => ({ __esModule: true, default: () => null }));

const dates = { asOfDate: '2026-10-04', generatedAt: '2026-10-04T10:00:00Z' };
const hours: ProjectHoursReport = {
  schemaVersion: 1, source: 'central_project_hours', organizationId: 'org-a', projectId: 'p1', viewerId: 'manager-a', scope: 'PROJECT',
  ...dates, planBasis: 'CURRENT_NON_CANCELLED_TASK_ESTIMATES', actualBasis: 'APPROVED_PROJECT_LABOR_ENTRIES', attribution: 'PROJECT_ONLY_NO_TASK_MATCH',
  plan: { taskCount: 1, estimatedTasks: 1, missingTasks: 0, cancelledTasks: 0, knownMinutes: 480, budgetMinutes: 480 },
  actual: { approved: { entries: 1, minutes: 485 }, pending: { entries: 1, minutes: 60 }, cancelled: { entries: 0, minutes: 0 } },
  comparison: { deltaMinutes: 5, remainingMinutes: 0, consumedBasisPoints: 10104 },
  months: [{ month: '2026-10', approvedMinutes: 485, pendingMinutes: 60, approvedEntries: 1, pendingEntries: 1 }],
};
beforeEach(() => {
  jest.clearAllMocks(); mockRole = 'MANAGER';
  jest.mocked(getProjectFinancialOverview).mockResolvedValue({ schemaVersion: 1, organizationId: 'org-a', projectId: 'p1', currency: 'EUR', ...dates,
    billedNet: '900.10', billedEvidenceCount: 3, foreignInvoiceCount: 0, orders: { net: '1000.20', count: 1, foreignCount: 0 } });
  jest.mocked(getProjectCostReport).mockResolvedValue(projectCostFixture());
  jest.mocked(getProjectLaborReport).mockResolvedValue(laborFixture());
  jest.mocked(getCostAdjustments).mockResolvedValue({ schemaVersion: 1, organizationId: 'org-a', projectId: 'p1', currency: 'EUR', ...dates, netAmount: '-5.00', entries: [], canWrite: true });
  jest.mocked(getProjectHours).mockResolvedValue(hours);
});
const view = () => render(<CentralProjectSollIstView projectId="p1" organizationId="org-a" />);
const row = (label: string) => screen.getByText(label, { exact: true }).parentElement;

it('compares invoicing, exact booked costs and hours while excluding pending times and open purchases from the cost sum', async () => {
  view();
  await screen.findByText('Fakturiert netto');
  expect(row('Auftragswert minus fakturiert')).toHaveTextContent('100,10 €');
  expect(row('Summe erfasster Istkosten')).toHaveTextContent('311,96 €');
  expect(row('Bestellt, noch nicht geliefert')).toHaveTextContent('40,00 €');
  expect(row('Geliefert, noch ohne freigegebene Rechnung')).toHaveTextContent('20,00 €');
  expect(row('Bestellwert der abgerechneten Mengen')).toHaveTextContent('20,00 €');
  expect(row('Rechnungswert dieser Positionen')).toHaveTextContent('25,00 €');
  expect(row('Ist minus Plan')).toHaveTextContent('+0:05 h');
  expect(row('Offene Stunden in Prüfung')).toHaveTextContent('1:00 h');
  expect(getProjectHours).toHaveBeenCalledWith('p1', 'org-a', 'manager-a', 'PROJECT', expect.objectContaining({ signal: expect.anything() }));
});

it('reports missing cost sources and incomplete time plans without treating them as zero', async () => {
  jest.mocked(getProjectLaborReport).mockRejectedValueOnce(new Error('unavailable'));
  jest.mocked(getProjectHours).mockResolvedValueOnce({ ...hours, plan: { ...hours.plan, estimatedTasks: 0, missingTasks: 1, knownMinutes: 0, budgetMinutes: null },
    comparison: { deltaMinutes: null, remainingMinutes: null, consumedBasisPoints: null } });
  view();
  await screen.findByText(/Einzelne Quellen/);
  expect(row('Summe erfasster Istkosten')).toHaveTextContent('Nicht verfügbar');
  expect(row('Freigegebene Einkaufsbelege')).toHaveTextContent('30,00 €');
  expect(row('Geplante Stunden')).toHaveTextContent('Nicht erfasst');
  expect(row('Ist minus Plan')).toHaveTextContent('Nicht verfügbar');
  expect(screen.getByText(/1 von 1 Aufgaben ohne Planstunden/)).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Aktualisieren' }));
  await screen.findByText(/311,96/);
});

it('does not request company figures for a regular account', () => {
  mockRole = 'USER';
  view();
  expect(screen.getByRole('alert')).toHaveTextContent('aktives Führungskonto');
  expect(getProjectFinancialOverview).not.toHaveBeenCalled();
});
