import { apiClient } from '@/services/apiClient';
import { createBankProfile, listBankProfiles, validateBankDefinition, validateBankProfile } from './bankCsvProfileApi';
import { bankProfileFixture } from './bankCsvProfileApi.fixture';
jest.mock('@/services/apiClient', () => ({ apiClient: { get: jest.fn(), post: jest.fn() } }));
beforeEach(() => jest.clearAllMocks());
it('requires a complete bounded unambiguous mapping without generated IDs or default currency', () => {
  const profile = bankProfileFixture(); expect(validateBankDefinition(profile.definition)).toEqual(profile.definition);
  for (const definition of [{ ...profile.definition, defaultCurrency: 'EUR' }, { ...profile.definition, ignoredHeaders: ['Valuta', 'Valuta'] }, { ...profile.definition, ignoredHeaders: ['Umsatz'] }, { ...profile.definition, separator: '|' }, { ...profile.definition, columns: { ...profile.definition.columns, bookingId: '' } }, { ...profile.definition, columns: { ...profile.definition.columns, amount: 'Devisen' } }, { ...profile.definition, ignoredHeaders: Array.from({ length: 27 }, (_, i) => 'Extra' + i) }]) expect(() => validateBankDefinition(definition)).toThrow();
  expect(() => validateBankProfile(profile, 'other')).toThrow(); expect(() => validateBankProfile({ ...profile, sha256: 'bad' }, 'org-a')).toThrow();
});
it('reads only complete same-company unique profile lists and refuses missing-data success', async () => {
  const data = { schemaVersion: 1, organizationId: 'org-a', profiles: [bankProfileFixture()] };
  (apiClient.get as jest.Mock).mockResolvedValueOnce({ data }); expect(await listBankProfiles('org-a')).toHaveLength(1);
  for (const patch of [{ profiles: undefined }, { organizationId: 'org-b' }, { profiles: [bankProfileFixture(), bankProfileFixture()] }]) { (apiClient.get as jest.Mock).mockResolvedValueOnce({ data: { ...data, ...patch } }); await expect(listBankProfiles('org-a')).rejects.toThrow(); }
});
it('saves only explicitly confirmed mapping identity without automatic retries or accepting a changed server mapping', async () => {
  const profile = bankProfileFixture(); (apiClient.post as jest.Mock).mockResolvedValueOnce({ data: profile, replayed: false });
  expect((await createBankProfile('org-a', profile.name, profile.definition, 'stable-profile-key')).data.id).toBe(profile.id);
  expect(apiClient.post).toHaveBeenCalledWith('/invoices/bank-csv-profiles', { name: profile.name, definition: profile.definition, idempotencyKey: 'stable-profile-key', confirmation: 'SAVE_BANK_CSV_PROFILE' }, { retries: 0 });
  (apiClient.post as jest.Mock).mockResolvedValueOnce({ data: { ...profile, definition: { ...profile.definition, ignoredHeaders: [] } }, replayed: true }); await expect(createBankProfile('org-a', profile.name, profile.definition, 'stable-profile-key')).rejects.toThrow();
});
