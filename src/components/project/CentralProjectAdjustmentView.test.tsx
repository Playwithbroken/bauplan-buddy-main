import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { DialogManagerProvider } from '@/contexts/DialogManagerContext';
import { getProjectCostReport } from '@/services/api/projectCosts.api';
import { projectCostFixture } from '@/services/api/projectCosts.api.fixture';
import { addCostAdjustment, cancelCostAdjustment, editCostAdjustment, getCostAdjustments,
  type AdjustmentReport, type CostAdjustment } from '@/services/api/projectCostAdjustments.api';
import CentralProjectAdjustmentView from './CentralProjectAdjustmentView';

let mockRole = 'MANAGER';
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true, isLoading: false,
  user: { id: 'manager-a', organizationId: 'org-a', role: mockRole, status: 'ACTIVE' } }) }));
jest.mock('@/utils/env', () => ({ getEnvVar: () => undefined }));
jest.mock('@/services/api/projectCosts.api', () => ({ ...jest.requireActual('@/services/api/projectCosts.api'), getProjectCostReport: jest.fn() }));
jest.mock('@/services/api/projectCostAdjustments.api', () => ({ ...jest.requireActual('@/services/api/projectCostAdjustments.api'),
  getCostAdjustments: jest.fn(), addCostAdjustment: jest.fn(), editCostAdjustment: jest.fn(), cancelCostAdjustment: jest.fn() }));

const row: CostAdjustment = {
  id: 'c1', organizationId: 'org-a', projectId: 'p1', version: 1, costDate: '2026-10-01', description: 'Eigener Kleintransport',
  netAmount: '12.30', category: 'FREIGHT', reference: 'BE-22', createdAt: '2026-10-02T12:00:00Z', updatedAt: '2026-10-02T12:00:00Z',
  cancelledAt: null, changeReason: null,
};
const fixture = (override: Partial<AdjustmentReport> = {}): AdjustmentReport => ({
  schemaVersion: 1, organizationId: 'org-a', projectId: 'p1', currency: 'EUR', asOfDate: '2026-10-04', generatedAt: '2026-10-04T12:00:00Z',
  entries: [row], canWrite: true, netAmount: '12.30', ...override,
});
const view = () => render(<DialogManagerProvider><CentralProjectAdjustmentView projectId="p1" organizationId="org-a" /></DialogManagerProvider>);
beforeEach(() => {
  mockRole = 'MANAGER';
  jest.clearAllMocks();
  sessionStorage.clear();
  jest.mocked(getProjectCostReport).mockResolvedValue(projectCostFixture());
  jest.mocked(getCostAdjustments).mockResolvedValue(fixture());
  Object.defineProperty(globalThis.crypto, 'randomUUID', { configurable: true, value: () => '8cc6eddf-81ae-4dd0-81d0-c7bd0f1b250f' });
});

it('adds a negative manual amount, with the comma converted exactly and the total kept separate from purchase invoices', async () => {
  jest.mocked(addCostAdjustment).mockResolvedValue({ ...row, netAmount: '-4.01' });
  view();
  expect((await screen.findByText('Einkauf und manuelle Beträge')).parentElement).toHaveTextContent('42,30');
  fireEvent.click(screen.getByRole('button', { name: 'Eintrag hinzufügen' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Manuelle Kosten hinzufügen' }));
  fireEvent.change(dialog.getByLabelText('Wirkung'), { target: { value: 'subtract' } });
  fireEvent.change(dialog.getByLabelText('Betrag netto (EUR)'), { target: { value: '4,01' } });
  fireEvent.change(dialog.getByLabelText('Beschreibung'), { target: { value: 'Korrektur Frachtanteil' } });
  fireEvent.click(dialog.getByRole('button', { name: 'Eintrag speichern' }));
  await waitFor(() => expect(addCostAdjustment).toHaveBeenCalledWith('p1', 'org-a', expect.objectContaining({
    netAmount: '-4.01', description: 'Korrektur Frachtanteil', requestKey: '8cc6eddf-81ae-4dd0-81d0-c7bd0f1b250f',
  }), expect.objectContaining({ signal: expect.anything() })));
  await screen.findByText('Manuelle Kosten zentral gespeichert.');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('retains the active version when selecting a reasoned correction or cancellation', async () => {
  const updated = { ...row, version: 2, changeReason: 'Menge geprüft' };
  jest.mocked(editCostAdjustment).mockImplementation(async () => {
    jest.mocked(getCostAdjustments).mockResolvedValue(fixture({ entries: [updated] }));
    return updated;
  });
  const cancelled = { ...row, version: 3, cancelledAt: '2026-10-04T12:01:00Z', changeReason: 'Doppelt erfasst' };
  jest.mocked(cancelCostAdjustment).mockImplementation(async () => {
    jest.mocked(getCostAdjustments).mockResolvedValue(fixture({ entries: [cancelled], netAmount: '0.00' }));
    return cancelled;
  });
  view();
  fireEvent.click(await screen.findByRole('button', { name: 'Bearbeiten: Eigener Kleintransport' }));
  let dialog = within(screen.getByRole('dialog', { name: 'Manuelle Kosten bearbeiten' }));
  expect(dialog.getByRole('button', { name: 'Eintrag speichern' })).toBeDisabled();
  fireEvent.change(dialog.getByLabelText('Änderungsgrund'), { target: { value: 'Menge geprüft' } });
  fireEvent.click(dialog.getByRole('button', { name: 'Eintrag speichern' }));
  await waitFor(() => expect(editCostAdjustment).toHaveBeenCalledWith(row, expect.objectContaining({ netAmount: '12.30' }),
    'Menge geprüft', expect.objectContaining({ signal: expect.anything() })));
  fireEvent.click(await screen.findByRole('button', { name: 'Stornieren: Eigener Kleintransport' }));
  dialog = within(screen.getByRole('dialog', { name: 'Kosteneintrag stornieren' }));
  fireEvent.change(dialog.getByLabelText('Stornogrund'), { target: { value: 'Doppelt erfasst' } });
  fireEvent.click(dialog.getByRole('button', { name: 'Eintrag stornieren' }));
  await waitFor(() => expect(cancelCostAdjustment).toHaveBeenCalledWith(updated, 'Doppelt erfasst', expect.objectContaining({ signal: expect.anything() })));
  await screen.findByText('Keine aktiven manuellen Einträge.');
  fireEvent.click(screen.getByRole('checkbox', { name: 'Stornierte Einträge anzeigen' }));
  expect(await screen.findByText('Storniert · Doppelt erfasst')).toBeVisible();
  expect(screen.getByText('Einkauf und manuelle Beträge').parentElement).toHaveTextContent('30,00');
});

it('hides central finance data from a regular account', () => {
  mockRole = 'USER';
  view();
  expect(screen.getByRole('alert')).toHaveTextContent('aktives Führungskonto');
  expect(getCostAdjustments).not.toHaveBeenCalled();
});

it('shows the current section and submits an explicit removal when moving a cost back to the whole project', async () => {
  const section = { id: 'montage', name: 'Montage' };
  const assigned = { ...row, sectionId: section.id };
  jest.mocked(getCostAdjustments).mockResolvedValue(fixture({ entries: [assigned], sections: [section] }));
  jest.mocked(editCostAdjustment).mockResolvedValue({ ...assigned, version: 2, sectionId: null, changeReason: 'Gemeinsame Fracht' });
  view();
  expect(await screen.findByText('Montage')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten: Eigener Kleintransport' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Manuelle Kosten bearbeiten' }));
  expect(dialog.getByLabelText('Bauabschnitt (optional)')).toHaveValue('montage');
  fireEvent.change(dialog.getByLabelText('Bauabschnitt (optional)'), { target: { value: '' } });
  fireEvent.change(dialog.getByLabelText('Änderungsgrund'), { target: { value: 'Gemeinsame Fracht' } });
  fireEvent.click(dialog.getByRole('button', { name: 'Eintrag speichern' }));
  await waitFor(() => expect(editCostAdjustment).toHaveBeenCalledWith(assigned, expect.objectContaining({ sectionId: null, netAmount: '12.30' }),
    'Gemeinsame Fracht', expect.objectContaining({ signal: expect.anything() })));
  await screen.findByText('Manuelle Kosten zentral gespeichert.');
});
