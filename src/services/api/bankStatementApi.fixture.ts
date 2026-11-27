import type { BankEntrySource, BankImport, BankPreview } from './bankStatementApi';
export const bankSourceFixture = { accountIban: 'DE89370400440532013000', fileName: 'labor.csv', sourceCsv: 'Buchungs-ID;Datum;Name;Verwendungszweck;Betrag;Währung\nTX1;2026-10-03;Laborkunde;RE-TEST;0,10;EUR' };
export function bankPreviewFixture(): BankPreview {
  return { schemaVersion: 1, profile: null, organizationId: 'org-a', accountIban: bankSourceFixture.accountIban, fileName: bankSourceFixture.fileName, sourceSha256: 'a'.repeat(64), rowCount: 1, newCount: 1, duplicateCount: 0, creditsAmount: '0.10', debitsAmount: '0.00', entries: [{ rowNumber: 1, bookingId: 'TX1', bookingDate: '2026-10-03', name: 'Laborkunde', purpose: 'RE-TEST', amount: '0.10', currency: 'EUR', contentSha256: 'b'.repeat(64), duplicate: false }] };
}
export function bankImportFixture(): BankImport {
  const preview = bankPreviewFixture();
  return { ...preview, id: 'import-1', importedBy: 'manager-id', createdAt: '2026-10-03T12:00:00Z', entries: preview.entries.map(row => ({ ...row, entryId: 'entry-1' })) };
}
export function bankEntrySourceFixture(): BankEntrySource {
  return { schemaVersion: 1, organizationId: 'company-a', entryId: 'bank-entry-1', bookingId: 'BANK-100',
    bookingDate: '2026-03-15', currency: 'EUR', amount: '-136.62', name: '', purpose: '', batch: true,
    detail: { number: 2, amount: '-116.62', name: 'Stahlhandel', purpose: 'SUP-101 · Beschichtung' },
    accountSuffix: '3000', sourceFormat: 'CAMT_053', fileName: 'kontoauszug.xml',
    sourceSha256: 'a'.repeat(64), importedAt: '2026-03-16T11:00:00Z' };
}
