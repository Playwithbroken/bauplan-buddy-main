import { projectCostCategories, type ProjectCostReport, type ProjectInvoiceCostEvidence } from './projectCosts.api';
export function projectCostFixture(): ProjectCostReport {
  const common = { invoiceId: 'i1', invoiceNumber: 'ER-1', supplierInvoiceNumber: 'RE-1', supplierName: 'Profil-Lieferant',
    date: '2026-10-01', status: 'APPROVED' as const, currency: 'EUR', fullInvoiceNet: '70.00', approvedAt: '2026-10-03T08:00:00Z',
    purchaseOrderId: 'o1', orderNumber: 'BE-1', supplierDeliveryNoteNumbers: ['LS-1'], original: { id: 'd1', fileName: 'Rechnung.pdf', sha256: 'a'.repeat(64) } };
  return { schemaVersion: 1, source: 'central_supplier_invoices', organizationId: 'org-a', project: { id: 'p1', number: 'P1', name: 'Hallengeländer' },
    generatedAt: '2026-10-04T12:00:00Z', asOfDate: '2026-10-04',
    totals: [{ currency: 'EUR', approvedNet: '30.00', reviewNet: '5.00', orderBasisNet: '20.00', priceVarianceNet: '5.00', ancillaryNet: '5.00',
      openCommitmentNet: '40.00', receivedUninvoicedNet: '20.00', approvedInvoiceCount: 1, reviewInvoiceCount: 1,
      categories: projectCostCategories.map(category => ({ category, netAmount: category === 'PURCHASE_POSITION' ? '25.00' : category === 'FREIGHT' ? '5.00' : '0.00' })) }],
    entries: [
      { ...common, id: 'il1', orderLineId: 'l1', category: 'PURCHASE_POSITION', description: 'Geländerprofil', quantity: '2', unit: 'Stk.', actualNet: '25.00', orderBasisNet: '20.00', priceVarianceNet: '5.00', allocationMethod: 'ORDER_LINE' },
      { ...common, id: 'c1', orderLineId: null, category: 'FREIGHT', description: 'Gemeinsame Fracht', quantity: null, unit: null, actualNet: '5.00', orderBasisNet: null, priceVarianceNet: null, allocationMethod: 'EQUAL_ORDERS' },
      { ...common, id: 'il2', invoiceId: 'i2', invoiceNumber: 'ER-2', supplierInvoiceNumber: 'RE-2', status: 'PENDING_REVIEW', approvedAt: null,
        orderLineId: 'l1', category: 'PURCHASE_POSITION', description: 'Ungeprüftes Zusatzprofil', quantity: '1', unit: 'Stk.', actualNet: '5.00', orderBasisNet: '10.00', priceVarianceNet: '-5.00', allocationMethod: 'ORDER_LINE' },
    ], quality: { fullProjectCostComplete: false, legacyAllocationCount: 0, missingOriginalCount: 0, futureInvoiceCount: 0,
      missingSources: ['Arbeitszeiten und interne Lohnkosten', 'Weitere Projektkosten'] } };
}

export function projectInvoiceCostEvidenceFixture(entryId = 'il1'): ProjectInvoiceCostEvidence {
  const report = projectCostFixture();
  const entry = report.entries.find(row => row.id === entryId) ?? report.entries[0];
  return {
    schemaVersion: 1, organizationId: report.organizationId, project: report.project, invoiceId: entry.invoiceId,
    status: entry.status, currency: entry.currency, fullInvoiceNet: entry.fullInvoiceNet, originalSha256: entry.original!.sha256,
    projectNet: entry.invoiceId === 'i1' ? '30.00' : '5.00',
    categories: entry.invoiceId === 'i1' ? [{ category: 'PURCHASE_POSITION', netAmount: '25.00' }, { category: 'FREIGHT', netAmount: '5.00' }]
      : [{ category: entry.category, netAmount: entry.actualNet }],
    selectedEntry: { id: entry.id, category: entry.category, description: entry.description, netAmount: entry.actualNet },
  };
}
