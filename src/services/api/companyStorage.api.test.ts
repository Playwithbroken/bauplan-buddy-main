import { companyStorageApi } from './companyStorage.api';
import { apiClient } from '@/services/apiClient';

let mockCurrent = true;
jest.mock('@/services/apiClient', () => ({ apiClient: {
  get: jest.fn(), post: jest.fn(), captureIdentity: () => () => mockCurrent,
} }));
const mocked = apiClient as jest.Mocked<typeof apiClient>;
const installation = { id: 'installation-1', mode: 'cloud' as const, operator: 'Testbetreiber', region: 'DE-Test', documents: 'Private Testablage', authentication: 'Test-Auth' };
const status = { configured: true, installation, confirmation: null, migrationRequired: false };
const confirmed = { ...status, confirmation: { version: 1, installation, confirmedAt: '2026-11-27T10:00:00Z' } };

beforeEach(() => { jest.clearAllMocks(); mockCurrent = true; });

it('reads the server-owned company destination without using a cached location', async () => {
  mocked.get.mockResolvedValue({ data: status });
  expect(await companyStorageApi.get()).toEqual(status);
  expect(mocked.get).toHaveBeenCalledWith('/auth/storage', { retries: 0, cache: 'no-store' });
});

it.each([
  {},
  { ...status, configured: false },
  { ...status, installation: { ...installation, mode: 'local' } },
  { ...confirmed, confirmation: { ...confirmed.confirmation, installation: { ...installation, id: 'other' } } },
])('rejects incomplete or contradictory destination data instead of enabling a local fallback', async response => {
  mocked.get.mockResolvedValue({ data: response });
  await expect(companyStorageApi.get()).rejects.toThrow();
  expect(mocked.post).not.toHaveBeenCalled();
});

it('confirms only the installation identity and mode, without posting database credentials', async () => {
  mocked.post.mockResolvedValue({ data: confirmed });
  expect(await companyStorageApi.confirm(installation)).toEqual(confirmed);
  expect(mocked.post).toHaveBeenCalledWith('/auth/storage/confirm', {
    mode: 'cloud', installationId: installation.id, expectedInstallation: installation, confirmation: 'CONFIRM_COMPANY_STORAGE',
  }, { retries: 0 });
});

it('rejects a response without actual confirmation and propagates a connection loss', async () => {
  mocked.post.mockResolvedValueOnce({ data: status }).mockRejectedValueOnce(new Error('connection lost'));
  await expect(companyStorageApi.confirm(installation)).rejects.toThrow('nicht bestätigt');
  await expect(companyStorageApi.confirm(installation)).rejects.toThrow('connection lost');
});

it('discards a confirmation that returns after changing the company session', async () => {
  let resolve!: (value: unknown) => void;
  mocked.post.mockImplementation(() => new Promise(done => { resolve = done; }));
  const pending = companyStorageApi.confirm(installation);
  mockCurrent = false; resolve({ data: confirmed });
  await expect(pending).rejects.toThrow('Firmensitzung');
});
