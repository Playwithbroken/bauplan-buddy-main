import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BankCsvProfiles } from './BankCsvProfiles';
import { bankProfileFixture } from '@/services/api/bankCsvProfileApi.fixture';
import { createBankProfile, listBankProfiles } from '@/services/api/bankCsvProfileApi';
import { ApiError } from '@/services/apiClient';
jest.mock('@/services/api/bankCsvProfileApi', () => ({ ...jest.requireActual('@/services/api/bankCsvProfileApi'), createBankProfile: jest.fn(), listBankProfiles: jest.fn() }));
jest.mock('@/utils/env', () => ({ getEnvVar: () => undefined }));
const props = { organizationId: 'org-a', value: null, disabled: false, onChange: jest.fn(), onLockChange: jest.fn() };
beforeEach(() => { jest.clearAllMocks(); (listBankProfiles as jest.Mock).mockResolvedValue([]); (createBankProfile as jest.Mock).mockResolvedValue({ data: bankProfileFixture(), replayed: false }); Object.defineProperty(globalThis.crypto, 'randomUUID', { configurable: true, value: jest.fn(() => 'profile-key-123') }); });
async function fill() {
  fireEvent.click(await screen.findByRole('button', { name: 'Neues Spaltenprofil' }));
  const profile = bankProfileFixture();
  fireEvent.change(screen.getByLabelText('Profilname'), { target: { value: profile.name } });
  const labels = ['Stabile Buchungs-ID der Bank', 'Buchungsdatum', 'Name / Gegenpartei', 'Verwendungszweck', 'Betrag mit Vorzeichen', 'Währung'];
  Object.values(profile.definition.columns).forEach((value, i) => fireEvent.change(screen.getByLabelText(labels[i]), { target: { value } }));
  fireEvent.change(screen.getByLabelText('Ausgelassene Zusatzspalten · ein Name je Zeile'), { target: { value: 'Valuta' } });
}
it('creates only after explicit mapping confirmation and selects the server-validated profile, not a bank import', async () => {
  render(<BankCsvProfiles {...props} />); await fill(); const button = screen.getByRole('button', { name: 'Spaltenprofil in der Firma speichern' }); expect(button).toBeDisabled();
  expect(props.onLockChange).toHaveBeenLastCalledWith(true); fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(button);
  await waitFor(() => expect(props.onChange).toHaveBeenCalledWith(bankProfileFixture()));
  expect(createBankProfile).toHaveBeenCalledWith('org-a', bankProfileFixture().name, bankProfileFixture().definition, 'profile-key-123'); expect(props.onLockChange).toHaveBeenLastCalledWith(false);
});
it('edits clear confirmation; ambiguous mapping is blocked without a write', async () => {
  render(<BankCsvProfiles {...props} />); await fill(); fireEvent.click(screen.getByRole('checkbox')); fireEvent.change(screen.getByLabelText('Betrag mit Vorzeichen'), { target: { value: 'Devisen' } }); expect(screen.getByRole('checkbox')).not.toBeChecked();
  fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(screen.getByRole('button', { name: 'Spaltenprofil in der Firma speichern' })); expect(await screen.findByRole('alert')).toHaveTextContent('unterschiedliche'); expect(createBankProfile).not.toHaveBeenCalled();
});
it('uncertain storage retains the exact definition/key and never silently switches to standard', async () => {
  (createBankProfile as jest.Mock).mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce({ data: bankProfileFixture(), replayed: true });
  render(<BankCsvProfiles {...props} />); await fill(); fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(screen.getByRole('button', { name: 'Spaltenprofil in der Firma speichern' }));
  const retry = await screen.findByRole('button', { name: 'Profilspeicherung sicher erneut prüfen' }); await waitFor(() => expect(retry).toBeEnabled()); expect(screen.getByLabelText('Profilname')).toBeDisabled(); expect(screen.getByLabelText('Spaltenprofil')).toBeDisabled(); expect(props.onChange).not.toHaveBeenCalled();
  fireEvent.click(retry); await waitFor(() => expect(props.onChange).toHaveBeenCalled()); expect((createBankProfile as jest.Mock).mock.calls[0]).toEqual((createBankProfile as jest.Mock).mock.calls[1]);
});
it('failed list is not an empty success; rejected creation resets confirmation; late success after unmount is ignored', async () => {
  (listBankProfiles as jest.Mock).mockRejectedValueOnce(new Error('503')); const first = render(<BankCsvProfiles {...props} />); expect(await screen.findByRole('alert')).toHaveTextContent('kein Erfolg'); expect(screen.queryByText('Noch kein eigenes Spaltenprofil gespeichert.')).not.toBeInTheDocument(); first.unmount();
  (createBankProfile as jest.Mock).mockRejectedValueOnce(new ApiError('Conflict', 409, '409', { error: 'bank_profile_exists' })); const second = render(<BankCsvProfiles {...props} />); await fill(); fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(screen.getByRole('button', { name: 'Spaltenprofil in der Firma speichern' })); await screen.findByText(/Profilname oder Spaltenzuordnung/); expect(screen.getByRole('checkbox')).not.toBeChecked();
  let resolve!: (result: unknown) => void; (createBankProfile as jest.Mock).mockImplementationOnce(() => new Promise(done => { resolve = done; })); fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(screen.getByRole('button', { name: 'Spaltenprofil in der Firma speichern' })); second.unmount(); resolve({ data: bankProfileFixture(), replayed: false }); await Promise.resolve(); expect(props.onChange).not.toHaveBeenCalled();
});
