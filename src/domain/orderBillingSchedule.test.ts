import {
  calculateAdvanceOrderInvoice,
  calculateFinalOrderInvoice,
  summarizeOrderBillingProgress,
  type OrderBillingBase,
} from '../../backend/common/src/orderBillingSchedule';

const order: OrderBillingBase = {
  currency: 'EUR',
  taxTreatment: 'STANDARD',
  taxRate: '19.00',
  subtotalAmount: '5000.00',
  taxAmount: '950.00',
  totalAmount: '5950.00',
};

describe('orderBillingSchedule', () => {
  it('tracks progress across multiple advance invoices and reconciles the final invoice', () => {
    const first = calculateAdvanceOrderInvoice(order, [], {
      mode: 'PERCENTAGE',
      percentage: '30',
    });
    expect(first).toEqual({
      ok: true,
      value: {
        billingType: 'ADVANCE',
        currency: 'EUR',
        taxTreatment: 'STANDARD',
        taxRate: '19.00',
        mode: 'PERCENTAGE',
        percentage: '30.00',
        subtotalAmount: '1500.00',
        taxAmount: '285.00',
        totalAmount: '1785.00',
        cumulativeAdvanceSubtotalAmount: '1500.00',
        remainingBillableNetAmount: '3500.00',
      },
    });
    if (!first.ok) return;

    const existing = [
      {
        id: 'adv-1',
        number: 'INV-2026-00001',
        status: 'SENT',
        billingType: 'ADVANCE' as const,
        currency: 'EUR',
        taxTreatment: 'STANDARD' as const,
        taxRate: '19.00',
        subtotalAmount: first.value.subtotalAmount,
        taxAmount: first.value.taxAmount,
        totalAmount: first.value.totalAmount,
      },
    ];

    const progress = summarizeOrderBillingProgress(order, existing);
    expect(progress.ok).toBe(true);
    if (!progress.ok) return;
    expect(progress.value.canCreateFull).toBe(false);
    expect(progress.value.canCreateAdvance).toBe(true);
    expect(progress.value.canCreateFinal).toBe(true);
    expect(progress.value.remainingBillableNetAmount).toBe('3500.00');

    const final = calculateFinalOrderInvoice(order, existing);
    expect(final).toEqual({
      ok: true,
      value: {
        billingType: 'FINAL',
        currency: 'EUR',
        taxTreatment: 'STANDARD',
        taxRate: '19.00',
        orderSubtotalAmount: '5000.00',
        orderTaxAmount: '950.00',
        orderTotalAmount: '5950.00',
        deductedAdvanceCount: 1,
        deductedAdvanceSubtotalAmount: '1500.00',
        deductedAdvanceTaxAmount: '285.00',
        deductedAdvanceTotalAmount: '1785.00',
        payableSubtotalAmount: '3500.00',
        payableTaxAmount: '665.00',
        payableTotalAmount: '4165.00',
      },
    });
  });

  it('rejects invalid percentages and over-billing', () => {
    expect(
      calculateAdvanceOrderInvoice(order, [], {
        mode: 'PERCENTAGE',
        percentage: '0',
      }),
    ).toEqual({ ok: false, code: 'order_billing_amount_invalid' });

    expect(
      calculateAdvanceOrderInvoice(order, [], {
        mode: 'FIXED_NET',
        netAmount: '5000.01',
      }),
    ).toEqual({ ok: false, code: 'order_billing_advance_exceeds_order' });
  });
});
