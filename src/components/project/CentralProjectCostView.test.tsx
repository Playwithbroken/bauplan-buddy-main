import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import CentralProjectCostView from './CentralProjectCostView';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import { DialogManagerProvider } from '@/contexts/DialogManagerContext';
import { getProjectCostReport, getProjectInvoiceCostEvidence } from '@/services/api/projectCosts.api';
import { ApiError } from '@/services/apiClient';
import { projectCostFixture, projectInvoiceCostEvidenceFixture } from '@/services/api/projectCosts.api.fixture';
import { getPurchaseSections, savePurchaseSections } from '@/services/api/projectPurchaseSections.api';
import { getPurchasePositions, savePurchasePositions, type PurchasePositionReport } from '@/services/api/projectPurchasePositions.api';
import { getMaterialExperience, changeMaterialExperience } from '@/services/api/materialExperience.api';
import { PositionExperienceReviewDialog } from './PositionExperienceReviewDialog';
jest.mock('@/services/api/projectCosts.api', () => ({ ...jest.requireActual('@/services/api/projectCosts.api'),
  getProjectCostReport: jest.fn(), getProjectInvoiceCostEvidence: jest.fn() }));
jest.mock('@/components/dashboard/ManagementDocumentDialog', () => ({ ManagementDocumentDialog: (props: {
  expectedAmount: string; id: string; organizationId: string; projectCostEvidence?: { content: ReactNode }; onClose(): void }) =>
  <div role="dialog" aria-label="Original-Beleg"><p>{props.id} · {props.organizationId} · Vollbeleg {props.expectedAmount}</p>
    {props.projectCostEvidence?.content}<button onClick={props.onClose}>Beleg schließen</button></div> }));
jest.mock('@/components/operations/ServerInvoiceReviewDialog', () => ({ __esModule: true, default: (props: { onClose(): void }) =>
  <div role="dialog" aria-label="Rechnungsprüfung"><button onClick={props.onClose}>Zurück zum Beleg</button></div> }));
jest.mock('@/utils/env', () => ({ getEnvVar: () => undefined }));
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true,
  user: { id: 'manager-a', organizationId: 'org-a', role: 'MANAGER', status: 'ACTIVE' } }) }));
jest.mock('@/services/api/projectPurchaseSections.api', () => ({ ...jest.requireActual('@/services/api/projectPurchaseSections.api'),
  getPurchaseSections: jest.fn(), savePurchaseSections: jest.fn() }));
jest.mock('@/services/api/projectPurchasePositions.api', () => ({ ...jest.requireActual('@/services/api/projectPurchasePositions.api'),
  getPurchasePositions: jest.fn(), savePurchasePositions: jest.fn() }));
jest.mock('@/services/api/materialExperience.api', () => ({ getMaterialExperience: jest.fn(), changeMaterialExperience: jest.fn() }));
const get = getProjectCostReport as jest.Mock;
beforeEach(() => {
  get.mockReset(); get.mockResolvedValue(projectCostFixture());
  jest.mocked(getPurchasePositions).mockReset().mockResolvedValue(null);
  jest.mocked(savePurchasePositions).mockReset();
  jest.mocked(getProjectInvoiceCostEvidence).mockReset().mockImplementation(async (_projectId, _org, _invoiceId, entryId) =>
    projectInvoiceCostEvidenceFixture(entryId));
});
it('requires confirmation of the executed quantity and complete material costs', async () => {
  const candidate = { fingerprint: 'a'.repeat(64), title: 'Geländer', unit: 'm', projectNumber: 'BV-1', quoteNumber: 'ANG-1',
    position: 1, quantity: '2', evidenceCount: 2, materialPerUnit: '12.5000', materialNet: '25.00' };
  const data = { organizationId: 'company', projectId: 'project', positionId: 'item', candidate };
  jest.mocked(getMaterialExperience).mockResolvedValueOnce({ ...data, state: 'NONE', version: 0 })
    .mockResolvedValueOnce({ ...data, state: 'APPROVED', version: 1 });
  jest.mocked(changeMaterialExperience).mockResolvedValueOnce(undefined);
  render(<DialogManagerProvider><PositionExperienceReviewDialog kind="material" projectId="project" organizationId="company" positionId="item"
    title="Geländer" onClose={() => undefined} /></DialogManagerProvider>);
  expect(await screen.findByText('12,5000 € je m')).toBeVisible();
  fireEvent.change(screen.getByLabelText('Begründung'), { target: { value: 'Nur Material für diese Position' } });
  const submit = screen.getByRole('button', { name: 'Erfahrungswert freigeben' });
  expect(submit).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox', { name: /Ausgeführte Menge und Einheit stimmen/ }));
  fireEvent.click(submit);
  expect(await screen.findByText('Für Kalkulationen freigegeben')).toBeVisible();
  expect(changeMaterialExperience).toHaveBeenCalledWith('project', 'item', {
    action: 'APPROVE', expectedVersion: 0, reason: 'Nur Material für diese Position', fingerprint: candidate.fingerprint, materialConfirmed: true,
  }, expect.anything());
});
it('splits only the project freight share, then presents the reconciled amounts per offer position', async () => {
  const basis = 'a'.repeat(64);
  const project: PurchasePositionReport = { schemaVersion: 1, projectId: 'p1', organizationId: 'org-a', quoteNumber: 'ANG-42',
    actualNet: '30.00', unassignedNet: '30.00', canWrite: true,
    entries: [{ entryId: 'c1', invoiceId: 'i1', amount: '5.00', basis, version: 0, needsReview: false, splits: [] }],
    positions: [{ positionId: 'pos1', position: 1, title: 'Montage', plannedNet: '8.00', actualNet: '0.00' },
      { positionId: 'pos2', position: 2, title: 'Werkstatt', plannedNet: null, actualNet: '0.00' }] };
  const splits = [{ positionId: 'pos1', net: '2.01' }, { positionId: 'pos2', net: '2.99' }];
  jest.mocked(getPurchasePositions).mockResolvedValueOnce(project).mockResolvedValueOnce({
    ...project, unassignedNet: '25.00', entries: [{ ...project.entries[0], version: 1, splits }],
    positions: project.positions.map((row, index) => ({ ...row, actualNet: splits[index].net })),
  });
  jest.mocked(savePurchasePositions).mockResolvedValueOnce({ projectId: 'p1', entryId: 'c1', basis, version: 1 });
  render(<DialogManagerProvider><CentralProjectCostView projectId="p1" organizationId="org-a" /></DialogManagerProvider>);
  fireEvent.click(await screen.findByRole('button', { name: 'Angebotspositionen für Gemeinsame Fracht zuordnen' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Beleganteil auf Angebotspositionen verteilen' }));
  expect(dialog.getByText('Verfügbarer Beleganteil').parentElement).toHaveTextContent('5,00 €');
  fireEvent.change(dialog.getByLabelText('Angebotsposition'), { target: { value: 'pos1' } });
  fireEvent.click(dialog.getByRole('button', { name: 'Hinzufügen' }));
  fireEvent.change(dialog.getByLabelText(/Position 1.*EUR netto/), { target: { value: '5,01' } });
  fireEvent.change(dialog.getByLabelText('Begründung'), { target: { value: 'Fracht nach Lieferumfang' } });
  expect(dialog.getByRole('button', { name: 'Zuordnung speichern' })).toBeDisabled();
  fireEvent.change(dialog.getByLabelText(/Position 1.*EUR netto/), { target: { value: '2,01' } });
  fireEvent.change(dialog.getByLabelText('Angebotsposition'), { target: { value: 'pos2' } });
  fireEvent.click(dialog.getByRole('button', { name: 'Hinzufügen' }));
  expect(dialog.getByLabelText(/Position 2.*EUR netto/)).toHaveValue('2,99');
  fireEvent.click(dialog.getByRole('button', { name: 'Zuordnung speichern' }));
  expect(await screen.findByText('Zuordnung zu Angebotspositionen gespeichert.')).toBeVisible();
  expect(savePurchasePositions).toHaveBeenCalledWith('p1', { entryId: 'c1', basis, expectedVersion: 0, reason: 'Fracht nach Lieferumfang', splits }, expect.anything());
  const report = within(await screen.findByRole('region', { name: 'Einkaufskosten je Angebotsposition' }));
  expect(await report.findByText(/Ohne Angebotsposition 25,00/)).toBeVisible();
  expect(report.getByText('Keine Kalkulationsgrundlage')).toBeVisible();
});
it('shows approved costs and pending amounts separately, not a fictitious total project profit', async () => {
  render(<CentralProjectCostView projectId="p1" organizationId="org-a" />);
  await screen.findByText('Einkaufs-Nachkalkulation'); expect(screen.getByText('Geländerprofil')).toBeInTheDocument();
  expect(screen.queryByText('Ungeprüftes Zusatzprofil')).not.toBeInTheDocument(); expect(screen.getByText(/Noch keine vollständige Projekt-Nachkalkulation/)).toBeInTheDocument();
  expect(screen.getByText(/0?1 Rechnung\(en\) · nicht in Istkosten/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Projektkosten-Status'), { target: { value: 'review' } });
  expect(screen.getByText('Ungeprüftes Zusatzprofil')).toBeInTheDocument(); expect(screen.queryByText('Geländerprofil')).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Projektkosten-Status'), { target: { value: 'all' } });
  fireEvent.change(screen.getByLabelText('Projektkosten durchsuchen'), { target: { value: 'Gemeinsame Fracht' } });
  expect(screen.getByText('Gemeinsame Fracht')).toBeInTheDocument(); expect(screen.queryByText('Geländerprofil')).not.toBeInTheDocument();
});
it('reconciles the project share and opens the stored invoice and its read-only review', async () => {
  render(<DialogManagerProvider><CentralProjectCostView projectId="p1" organizationId="org-a" /></DialogManagerProvider>); await screen.findByText('Geländerprofil');
  fireEvent.click(screen.getAllByRole('button', { name: 'Beleg ER-1 ansehen' })[0]);
  const document = within(await screen.findByRole('dialog', { name: 'Original-Beleg' }));
  expect(document.getByText('i1 · org-a · Vollbeleg 70.00')).toBeInTheDocument();
  expect(document.getByText('Projektanteil netto').parentElement).toHaveTextContent('30,00');
  expect(document.getByText('Fracht / Transport').parentElement).toHaveTextContent('5,00');
  fireEvent.click(document.getByRole('button', { name: 'Rechnungsprüfung ansehen' }));
  const review = within(await screen.findByRole('dialog', { name: 'Rechnungsprüfung' }));
  expect(getProjectInvoiceCostEvidence).toHaveBeenCalledTimes(2);
  fireEvent.click(review.getByRole('button', { name: 'Zurück zum Beleg' }));
  expect(await screen.findByRole('dialog', { name: 'Original-Beleg' })).toBeVisible();
});
it('asks for a cost refresh instead of opening an invoice that no longer belongs to the project', async () => {
  jest.mocked(getProjectInvoiceCostEvidence).mockRejectedValueOnce(new ApiError('missing', 404, 'project_cost_invoice_not_found'));
  render(<DialogManagerProvider><CentralProjectCostView projectId="p1" organizationId="org-a" /></DialogManagerProvider>);
  fireEvent.click((await screen.findAllByRole('button', { name: 'Beleg ER-1 ansehen' }))[0]);
  expect(await screen.findByRole('alert')).toHaveTextContent('kein Anteil dieser Rechnung');
  expect(screen.queryByRole('dialog', { name: 'Original-Beleg' })).not.toBeInTheDocument();
});

it('offers one allocation action per approved invoice and saves a bounded split with the remaining cents visible', async () => {
  const basis = 'a'.repeat(64);
  jest.mocked(getPurchaseSections).mockResolvedValue({
    asOfDate: '2026-10-04', canWrite: true, projectNet: '30.00', unassignedNet: '30.00', foreignCurrency: false,
    sections: [{ id: 'montage', name: 'Montage', net: '0.00' }],
    invoices: [{ invoiceId: 'i1', invoiceNumber: 'ER-1', supplierInvoiceNumber: 'RE-1', supplierName: 'Lieferant',
      basis, version: 0, projectNet: '30.00', remainingNet: '30.00', needsReview: false, splits: [] }],
  });
  jest.mocked(savePurchaseSections).mockResolvedValue(undefined);
  render(<DialogManagerProvider><CentralProjectCostView projectId="p1" organizationId="org-a" /></DialogManagerProvider>);
  const action = await screen.findByRole('button', { name: 'Rechnung ER-1 Bauabschnitten zuordnen' });
  fireEvent.click(action);
  fireEvent.change(await screen.findByRole('combobox', { name: 'Bauabschnitt' }), { target: { value: 'montage' } });
  const dialog = within(screen.getByRole('dialog', { name: 'Einkaufskosten verteilen' }));
  fireEvent.click(dialog.getByRole('button', { name: 'Hinzufügen' }));
  fireEvent.change(dialog.getByLabelText('Montage · Netto (EUR)'), { target: { value: '30,01' } });
  fireEvent.change(dialog.getByLabelText('Grund für die Zuordnung'), { target: { value: 'Montage laut Lieferschein' } });
  expect(dialog.getByText('Zu viel verteilt')).toBeVisible();
  expect(dialog.getByRole('button', { name: 'Zuordnung speichern' })).toBeDisabled();
  fireEvent.change(dialog.getByLabelText('Montage · Netto (EUR)'), { target: { value: '20,01' } });
  expect(dialog.getByText('Ohne Bauabschnitt').parentElement).toHaveTextContent('9,99');
  fireEvent.click(dialog.getByRole('button', { name: 'Zuordnung speichern' }));
  expect(await dialog.findByText(/Zuordnung gespeichert/)).toBeVisible();
  expect(savePurchaseSections).toHaveBeenCalledWith('p1', 'i1', {
    basis, expectedVersion: 0, reason: 'Montage laut Lieferschein', splits: [{ sectionId: 'montage', net: '20.01' }],
  }, expect.objectContaining({ signal: expect.anything() }));
});
it('does not classify asynchronously loaded read-only cost filters as unsaved business input in the real window', async () => {
  const onOpenChange = jest.fn(); const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
  try {
    render(<DialogManagerProvider><DocumentDialog open onOpenChange={onOpenChange} title="Kostenprüfung" description="Nur lesende Belege" footer={null} cancelLabel="Kostenansicht schließen"><CentralProjectCostView projectId="p1" organizationId="org-a" /></DocumentDialog></DialogManagerProvider>);
    await screen.findByText('Geländerprofil');
    fireEvent.change(screen.getByLabelText('Projektkosten durchsuchen'), { target: { value: 'Kein Treffer' } });
    fireEvent.change(screen.getByLabelText('Projektkosten-Status'), { target: { value: 'review' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kostenansicht schließen', exact: true }));
    expect(onOpenChange).toHaveBeenCalledWith(false); expect(confirm).not.toHaveBeenCalled();
  } finally { confirm.mockRestore(); }
});
it('shows loaded match counts and resets search and processing status without changing costs or opening a document', async () => {
  render(<DialogManagerProvider><CentralProjectCostView projectId="p1" organizationId="org-a" /></DialogManagerProvider>); await screen.findByText('Geländerprofil');
  expect(screen.getByRole('group', { name: 'Einkaufsbelege suchen und filtern' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Kostenfilter zurücksetzen' })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Projektkosten-Status'), { target: { value: 'review' } });
  fireEvent.change(screen.getByLabelText('Projektkosten durchsuchen'), { target: { value: 'Kein Treffer' } });
  expect(screen.getByText(/0 von \d+ geladenen Beleganteilen · EUR/)).toBeVisible(); expect(screen.getByText('Keine passenden Beleganteile.')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Kostenfilter zurücksetzen' }));
  expect(screen.getByLabelText('Projektkosten durchsuchen')).toHaveValue(''); expect(screen.getByLabelText('Projektkosten-Status')).toHaveValue('approved');
  expect(screen.getByText('Geländerprofil')).toBeVisible(); expect(screen.queryByText('Ungeprüftes Zusatzprofil')).not.toBeInTheDocument();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument(); expect(get).toHaveBeenCalledTimes(1);
});
it('refresh removes old data and source details, and a failed request is not shown as zero costs', async () => {
  render(<DialogManagerProvider><CentralProjectCostView projectId="p1" organizationId="org-a" /></DialogManagerProvider>); await screen.findByText('Geländerprofil');
  const refresh = screen.getByRole('button', { name: 'Kosten aktualisieren' });
  fireEvent.click(screen.getAllByRole('button', { name: 'Beleg ER-1 ansehen' })[0]); get.mockRejectedValueOnce(new Error('503'));
  fireEvent.click(refresh);
  expect(await screen.findByRole('alert')).toHaveTextContent('keine lokalen Ersatzwerte oder Nullkosten');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument(); expect(screen.queryByText('Geländerprofil')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Erneut laden' })); await screen.findByText('Geländerprofil');
});
it('switching firm and project aborts stale reads and clears old evidence', async () => {
  let resolve!: (value: unknown) => void; get.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
  const view = render(<CentralProjectCostView projectId="p1" organizationId="org-a" />); const oldSignal = get.mock.calls[0][2].signal;
  const next = projectCostFixture(); next.project = { id: 'p2', number: 'P2', name: 'Neues Projekt' }; next.organizationId = 'org-b'; next.entries = []; next.totals = []; get.mockResolvedValueOnce(next);
  view.rerender(<CentralProjectCostView projectId="p2" organizationId="org-b" />); await screen.findByText('P2 · Neues Projekt'); expect(oldSignal.aborted).toBe(true);
  await act(async () => resolve(projectCostFixture())); expect(screen.queryByText('Geländerprofil')).not.toBeInTheDocument();
  expect(get).toHaveBeenLastCalledWith('p2', 'org-b', expect.objectContaining({ signal: expect.anything() }));
});
it('shows separated currencies and a genuine empty result with no fabricated amounts', async () => {
  const data = projectCostFixture(); data.totals.push({ ...data.totals[0], currency: 'USD', approvedNet: '0.00', reviewNet: '0.00', priceVarianceNet: '0.00' }); get.mockResolvedValueOnce(data);
  const view = render(<CentralProjectCostView projectId="p1" organizationId="org-a" />); await screen.findByText('Geländerprofil');
  fireEvent.change(screen.getByLabelText('Projektkosten-Währung'), { target: { value: 'USD' } }); expect(screen.queryByText('Geländerprofil')).not.toBeInTheDocument();
  expect(screen.getAllByText('0,00 USD').length).toBeGreaterThan(0); view.unmount();
  data.entries = []; data.totals = []; get.mockResolvedValueOnce(data); render(<CentralProjectCostView projectId="p1" organizationId="org-a" />);
  await waitFor(() => expect(screen.getByText(/Noch keine zugeordneten Einkaufsbelege/)).toBeInTheDocument());
  expect(screen.queryByText('Freigegebene Einkaufs-Istkosten')).not.toBeInTheDocument();
});
