import { act, fireEvent, render, screen } from '@testing-library/react';
import { CompanyPositionPicker } from './CompanyPositionPicker';
import { fieldServiceApi, type PositionTemplateRecord } from '@/services/api/fieldServiceApi';
import { useAuth } from '@/contexts/AuthContext';
jest.mock('@/contexts/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('@/services/api/fieldServiceApi', () => ({ fieldServiceApi: { getTemplates: jest.fn() } }));
const entry: PositionTemplateRecord = { id: 'material', code: 'M1', name: 'Profil', description: 'Stahlprofil', type: 'material', unit: 'kg', unitPrice: 0.5678, costPrice: 0.4567, costNote: 'private note', taxRate: 19, active: true, version: 2 };
const auth = (organizationId: string) => jest.mocked(useAuth).mockReturnValue({ user: { id: 'actor', organizationId, role: 'MANAGER' } } as ReturnType<typeof useAuth>);
beforeEach(() => { jest.resetAllMocks(); auth('company-a'); jest.mocked(fieldServiceApi.getTemplates).mockResolvedValue([entry]); });
it('selects active central selling positions without internal cost fields and retains four decimals', async () => {
  const select = jest.fn(); render(<CompanyPositionPicker onSelect={select} />);
  await screen.findByRole('option', { name: /M1.*0,5678/ }); fireEvent.change(screen.getByLabelText('Firmenposition einsetzen'), { target: { value: 'material' } });
  expect(select).toHaveBeenCalledWith(expect.objectContaining({ unit: 'kg', unitPrice: 0.5678, taxRate: 19 }));
  expect(select.mock.calls[0][0]).not.toHaveProperty('costPrice'); expect(select.mock.calls[0][0]).not.toHaveProperty('costNote');
});
it('passes the separate heading and complete multiline text without internal cost notes', async () => {
  const longText = 'Zuschnitt nach Zeichnung.\n'.repeat(30);
  jest.mocked(fieldServiceApi.getTemplates).mockResolvedValue([{ ...entry, title: 'Stahlgeländer', description: longText }]);
  const select = jest.fn(); render(<CompanyPositionPicker onSelect={select} />);
  await screen.findByRole('option', { name: /M1.*Profil/ });
  fireEvent.change(screen.getByLabelText('Firmenposition einsetzen'), { target: { value: 'material' } });
  expect(select).toHaveBeenCalledWith(expect.objectContaining({ title: 'Stahlgeländer', description: longText }));
  expect(select.mock.calls[0][0]).not.toHaveProperty('costNote');
});
it('does not allow hidden prices, invalid selections or inactive templates to be used', async () => {
  jest.mocked(fieldServiceApi.getTemplates).mockResolvedValue([{ ...entry, unitPrice: undefined }, { ...entry, id: 'old', active: false }]);
  const select = jest.fn(); render(<CompanyPositionPicker onSelect={select} />);
  const unpriced = await screen.findByRole('option', { name: /Preisberechtigung/ }); expect(unpriced).toBeDisabled(); expect(screen.queryByRole('option', { name: /0,5678/ })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Firmenposition einsetzen'), { target: { value: 'material' } }); expect(select).not.toHaveBeenCalled();
});
it('reports a failed lookup instead of silently using example prices and can reload', async () => {
  jest.mocked(fieldServiceApi.getTemplates).mockRejectedValueOnce(new Error('offline'));
  render(<CompanyPositionPicker onSelect={jest.fn()} />); await screen.findByRole('alert'); expect(screen.getByLabelText('Firmenposition einsetzen')).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Firmenkatalog erneut laden' })); await screen.findByRole('option', { name: /M1.*Profil/ });
});
it('ignores a late catalog response from the previous organization', async () => {
  let finish!: (records: PositionTemplateRecord[]) => void;
  jest.mocked(fieldServiceApi.getTemplates).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })).mockResolvedValueOnce([]);
  const view = render(<CompanyPositionPicker onSelect={jest.fn()} />); auth('company-b'); view.rerender(<CompanyPositionPicker onSelect={jest.fn()} />);
  await screen.findByText(/Noch keine aktiven Firmenpositionen/); await act(async () => { finish([entry]); });
  expect(screen.queryByRole('option', { name: /M1.*Profil/ })).not.toBeInTheDocument();
});
