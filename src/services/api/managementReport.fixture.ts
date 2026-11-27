import type { ManagementBankEvidence, ManagementBankPaymentSummary, ManagementDocument, ManagementDocumentType, ManagementReport, ManagementTotals } from './managementReportApi';
import { managementDueBuckets } from '@/domain/managementDue';

export function managementDocumentFixture(type: ManagementDocumentType = 'invoice'): ManagementDocument {
  return { schemaVersion: 1, organizationId: 'company-a', type, id: 'r1', number: 'RE-NACHWEIS', reference: null, partnerName: 'Testkunde', status: 'PAID', currency: 'EUR',
    date: '2026-03-01', dueDate: '2026-04-01', updatedAt: '2026-10-03T12:00:00Z', netAmount: '12000.50',
    taxAmount: type === 'invoice' ? '2280.10' : null, grossAmount: type === 'invoice' ? '14280.60' : null,
    taxTreatment: 'STANDARD', taxNote: null, projectName: type === 'invoice' ? 'Montageprojekt' : null, orderNumber: type === 'supplier_invoice' ? 'BE-1' : null,
    customerOrderNumber: type === 'invoice' ? 'K-BE-123' : null, customerReference: type === 'invoice' ? 'Bauleiter Müller' : null,
    original: type === 'supplier_invoice' ? { fileName: 'Lieferantenrechnung.pdf', byteSize: 3 } : null,
    lines: [{ id: 'line-1', title: 'Montage', description: 'Geländer montieren.\nAbnahme vor Ort.', quantity: '2', unit: 'Stk.', unitPrice: '6000.25', netAmount: '12000.50' }], ancillaryCosts: [] };
}

// Synthetic test fixture only. The production screen never substitutes this for API data.
export function managementReportFixture(year = 2026): ManagementReport {
  const empty: ManagementTotals = { billedNet: '0.00', billedGross: '0.00', approvedCostsNet: '0.00', ordersNet: '0.00', draftNet: '0.00', reviewNet: '0.00', documentBalanceNet: '0.00', billedCount: 0, approvedCostsCount: 0, draftCount: 0, reviewCount: 0 };
  const totals = { ...empty, billedNet: '12000.50', billedGross: '14280.60', approvedCostsNet: '2500.25', ordersNet: '3000.00', documentBalanceNet: '9500.25', billedCount: 2, approvedCostsCount: 1, draftNet: '100.00', draftCount: 1, reviewNet: '200.00', reviewCount: 1 };
  const prior = { ...empty, billedNet: '10000.00', billedCount: 1, documentBalanceNet: '10000.00' };
  return { schemaVersion: 1, organizationId: 'company-a', organizationName: 'Testbetrieb', year, generatedAt: `${year}-10-02T12:00:00Z`, asOfDate: `${year}-10-02`, periodCutoffDate: `${year}-10-02`, previousPeriodCutoffDate: `${year - 1}-10-02`, currency: 'EUR', source: 'central_documents',
    months: Array.from({ length: 12 }, (_, index) => ({ ...(index === 2 ? totals : empty), month: `${year}-${String(index + 1).padStart(2, '0')}` })),
    previousMonths: Array.from({ length: 12 }, (_, index) => ({ ...(index === 2 ? prior : empty), month: `${year - 1}-${String(index + 1).padStart(2, '0')}` })),
    yearTotals: totals, previousYearTotals: prior,
    currentOpenItems: { openReceivablesGross: '14280.60', openReceivablesCount: 2, overdueReceivablesGross: '1000.00', overdueReceivablesCount: 1, openSupplierNet: '2500.25', openSupplierCount: 1 },
    dueSchedule: managementDueBuckets.map(({ key }) => ({ key, receivablesGross: key === 'overdue_1_30' ? '1000.00' : key === 'next_7' ? '13280.60' : '0.00', receivablesCount: key === 'overdue_1_30' || key === 'next_7' ? 1 : 0, supplierNet: key === 'next_7' ? '2500.25' : '0.00', supplierCount: key === 'next_7' ? 1 : 0 })),
    quality: { excludedCurrencyCount: 0, excludedCurrencies: [], futureDocumentCount: 0, accountingComplete: false, missingSources: ['Löhne', 'Kontenzuordnung'] } };
}

export function managementBankPaymentFixture(year = 2026): ManagementBankPaymentSummary {
  const empty = { customerReceipts: '0.00', customerRefunds: '0.00', supplierPayments: '0.00', supplierDiscounts: '0.00' };
  const march = { customerReceipts: '1500.25', customerRefunds: '50.00', supplierPayments: '116.62', supplierDiscounts: '2.38' };
  const october = { ...empty, customerReceipts: '120.00' };
  const previous = { ...empty, customerReceipts: '900.00' };
  return { source: 'confirmed_bank_payments', yearTotals: { ...march, customerReceipts: '1620.25' }, previousYearTotals: previous,
    months: Array.from({ length: 12 }, (_, index) => ({ ...(index === 2 ? march : index === 9 ? october : empty), month: `${year}-${String(index + 1).padStart(2, '0')}` })),
    previousMonths: Array.from({ length: 12 }, (_, index) => ({ ...(index === 2 ? previous : empty), month: `${year - 1}-${String(index + 1).padStart(2, '0')}` })) };
}

export function managementBankEvidenceFixture(year = 2026): ManagementBankEvidence {
  return { schemaVersion: 1, source: 'confirmed_bank_payments', currency: 'EUR', organizationId: 'company-a', year,
    month: 3, period: 'current', kind: 'supplierDiscounts', from: `${year}-03-01`, through: `${year}-03-31`,
    asOfDate: `${year}-10-02`, generatedAt: `${year}-10-02T12:00:00Z`, page: 0, pageSize: 50, totalCount: 1, totalAmount: '2.38',
    rows: [{ id: 'supplier-allocation:alloc-1:r1', entryId: 'bank-entry-1', invoiceId: 'r1', number: 'ER-NACHWEIS', reference: 'SUP-101', partnerName: 'Testlieferant',
      bookingId: 'BANK-100', bookingDate: `${year}-03-15`, detailNumber: 2, amount: '116.62', discountAmount: '2.38' }] };
}
