import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { DialogManagerProvider } from '@/contexts/DialogManagerContext';
import { confirmQuoteBudget, getProjectCostPlan, saveProjectCostPlan, type ProjectCostPlan } from '@/services/api/projectCostPlan.api';
import { getProjectCostReport } from '@/services/api/projectCosts.api';
import { getProjectLaborReport } from '@/services/api/projectLabor.api';
import { getCostAdjustments } from '@/services/api/projectCostAdjustments.api';
import { laborFixture } from '@/services/api/projectLabor.api.fixture';
import { projectCostFixture } from '@/services/api/projectCosts.api.fixture';
import CentralProjectCostPlan from './CentralProjectCostPlan';

jest.mock('@/utils/env', () => ({ getEnvVar: () => undefined }));
jest.mock('@/services/api/projectCostPlan.api', () => ({ confirmQuoteBudget: jest.fn(), getProjectCostPlan: jest.fn(), saveProjectCostPlan: jest.fn() }));
jest.mock('@/services/api/projectCosts.api', () => ({ ...jest.requireActual('@/services/api/projectCosts.api'), getProjectCostReport: jest.fn() }));
jest.mock('@/services/api/projectLabor.api', () => ({ getProjectLaborReport: jest.fn() }));
jest.mock('@/services/api/projectCostAdjustments.api', () => ({ getCostAdjustments: jest.fn() }));

const basis = { purchaseNet: '30.00', laborNet: '286.96', manualNet: '-5.00', openOrderNet: '40.00', receivedUnbilledNet: '20.00' };
const confirmedAt = '2026-10-04T10:00:00Z';
const budget = { version: 1, amount: '1000.20', reason: 'Kalkulation geprüft', confirmedAt, basis: null };
const base: ProjectCostPlan = { schemaVersion: 1, organizationId: 'org-a', projectId: 'p1', currency: 'EUR', version: 1, canWrite: true, budget, forecast: null };
const quoteBasis = { quoteId: 'q1', quoteNumber: 'ANG-2026-42', fingerprint: 'a'.repeat(64), positionCount: 2 };
const quoteProposal = { ...quoteBasis, coveredCount: 2, amount: '981.20' };
const renderView = (source = basis) => <DialogManagerProvider><CentralProjectCostPlan projectId="p1" organizationId="org-a" basis={source} refreshToken={0} /></DialogManagerProvider>;
const metric = (label: string) => screen.getByText(label, { exact: true }).parentElement;
beforeEach(() => {
  jest.clearAllMocks(); sessionStorage.clear();
  jest.mocked(getProjectCostPlan).mockResolvedValue(base);
  jest.mocked(getProjectCostReport).mockResolvedValue(projectCostFixture());
  jest.mocked(getProjectLaborReport).mockResolvedValue(laborFixture());
  jest.mocked(getCostAdjustments).mockResolvedValue({ schemaVersion: 1, organizationId: 'org-a', projectId: 'p1', currency: 'EUR',
    asOfDate: '2026-10-04', generatedAt: confirmedAt, netAmount: '-5.00', entries: [], canWrite: true });
});

it('confirms the first net budget even when the actual cost sources are unavailable', async () => {
  jest.mocked(getProjectCostPlan).mockResolvedValue({ ...base, version: 0, budget: null });
  jest.mocked(saveProjectCostPlan).mockResolvedValue(base);
  render(renderView(null));
  fireEvent.click(await screen.findByRole('button', { name: 'Budget festlegen' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Kostenbudget bestätigen' }));
  fireEvent.change(dialog.getByLabelText('Kostenbudget netto (EUR)'), { target: { value: '1000,20' } });
  fireEvent.change(dialog.getByLabelText('Begründung'), { target: { value: 'Kalkulation geprüft' } });
  fireEvent.click(dialog.getByRole('button', { name: 'Bestätigen und speichern' }));
  await waitFor(() => expect(metric('Bestätigtes Kostenbudget')).toHaveTextContent('1.000,20 €'));
  expect(saveProjectCostPlan).toHaveBeenCalledWith('p1', 'org-a', {
    expectedVersion: 0, kind: 'BUDGET', amount: '1000.20', basis: null, reason: 'Kalkulation geprüft',
  }, expect.objectContaining({ signal: expect.anything() }));
  expect(screen.getByRole('button', { name: 'Restkosten bestätigen' })).toBeDisabled();
});

it('shows the offer costs before writing and only imports them as the first confirmed budget', async () => {
  jest.mocked(getProjectCostPlan).mockResolvedValue({ ...base, version: 0, budget: null, quoteProposal });
  jest.mocked(confirmQuoteBudget).mockResolvedValue({ ...base, quoteProposal, budget: { ...budget, amount: quoteProposal.amount, quoteBasis } });
  render(renderView());
  fireEvent.click(await screen.findByRole('button', { name: 'Als erstes Kostenbudget übernehmen' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Kostenbudget aus Angebot bestätigen' }));
  expect(dialog.getByText('Angebot ANG-2026-42 · 2 kalkulierte Positionen')).toBeVisible();
  expect(dialog.getByText(/981,20.*Sollkosten netto/)).toBeVisible();
  expect(dialog.queryByLabelText('Kostenbudget netto (EUR)')).toBeNull();
  expect(confirmQuoteBudget).not.toHaveBeenCalled();
  fireEvent.click(dialog.getByRole('button', { name: 'Bestätigen und speichern' }));
  await waitFor(() => expect(metric('Bestätigtes Kostenbudget')).toHaveTextContent('981,20 €'));
  expect(confirmQuoteBudget).toHaveBeenCalledWith('p1', 'org-a', quoteProposal, 'Sollkosten aus Angebot ANG-2026-42 geprüft', expect.anything());
  expect(saveProjectCostPlan).not.toHaveBeenCalled();
  expect(screen.queryByRole('button', { name: 'Als erstes Kostenbudget übernehmen' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Budget ändern' })).toBeVisible();
});

it.each([
  { ...base, version: 0, budget: null, quoteProposal: { ...quoteProposal, coveredCount: 1, amount: null } },
  { ...base, quoteProposal },
  { ...base, version: 0, budget: null, quoteProposal, canWrite: false },
])('only presents the offer information for partial, already budgeted or read-only projects', async plan => {
  jest.mocked(getProjectCostPlan).mockResolvedValue(plan);
  render(renderView());
  expect(await screen.findByText('Sollkosten aus Angebot ANG-2026-42')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Als erstes Kostenbudget übernehmen' })).toBeNull();
});

it('confirms separate rest costs and counts the open-order proposal exactly once', async () => {
  jest.mocked(saveProjectCostPlan).mockResolvedValue({ ...base, version: 2, forecast: {
    version: 2, amount: '60.00', basis, confirmedAt, reason: 'Restaufwand geprüft',
  } });
  render(renderView());
  fireEvent.click(await screen.findByRole('button', { name: 'Restkosten bestätigen', exact: true }));
  const dialog = within(screen.getByRole('dialog', { name: 'Restkosten bestätigen' }));
  fireEvent.click(dialog.getByRole('button', { name: 'Offene Bestellwerte übernehmen' }));
  expect(dialog.getByLabelText('Erwartete Restkosten netto (EUR)')).toHaveValue('60,00');
  fireEvent.change(dialog.getByLabelText('Begründung'), { target: { value: 'Restaufwand geprüft' } });
  fireEvent.click(dialog.getByRole('button', { name: 'Bestätigen und speichern' }));
  await waitFor(() => expect(metric('Voraussichtliche Gesamtkosten')).toHaveTextContent('371,96 €'));
  expect(saveProjectCostPlan).toHaveBeenCalledWith('p1', 'org-a', {
    expectedVersion: 1, kind: 'FORECAST', amount: '60.00', basis, reason: 'Restaufwand geprüft',
  }, expect.objectContaining({ signal: expect.anything() }));
});

it('withholds the forecast when either actual costs or commitments change', async () => {
  jest.mocked(getProjectCostPlan).mockResolvedValue({ ...base, version: 2, forecast: {
    version: 2, amount: '800.00', basis, confirmedAt, reason: 'Restaufwand geprüft',
  } });
  const screenView = render(renderView());
  await waitFor(() => expect(metric('Prognose minus Budget')).toHaveTextContent('111,76 €'));
  screenView.rerender(renderView({ ...basis, openOrderNet: '41.00' }));
  expect(metric('Voraussichtliche Gesamtkosten')).toHaveTextContent('Ausstehend');
  expect(screen.getByText(/offene Bestellwerte haben sich geändert/)).toBeVisible();
  expect(metric('Budget minus Istkosten')).toHaveTextContent('688,24 €');
});

it('rejects a stale cost base found during confirmation without writing a new version', async () => {
  jest.mocked(getProjectLaborReport).mockResolvedValue({ ...laborFixture(), approvedLaborCost: '287.00' });
  render(renderView());
  fireEvent.click(await screen.findByRole('button', { name: 'Restkosten bestätigen', exact: true }));
  const dialog = within(screen.getByRole('dialog', { name: 'Restkosten bestätigen' }));
  fireEvent.change(dialog.getByLabelText('Erwartete Restkosten netto (EUR)'), { target: { value: '0' } });
  fireEvent.change(dialog.getByLabelText('Begründung'), { target: { value: 'Arbeiten abgeschlossen' } });
  fireEvent.click(dialog.getByRole('button', { name: 'Bestätigen und speichern' }));
  expect(await dialog.findByRole('alert')).toHaveTextContent('Kostenbasis hat sich geändert');
  expect(saveProjectCostPlan).not.toHaveBeenCalled();
});
