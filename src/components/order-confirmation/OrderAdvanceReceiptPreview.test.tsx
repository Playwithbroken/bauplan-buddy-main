import { act, render, screen, within } from '@testing-library/react';
import { OrderAdvanceReceiptPreview } from './OrderAdvanceReceiptPreview';
import { customerOrderConfirmationApi as api, type OrderBillingProgressResponse } from '@/services/api/customerOrderConfirmationApi';

jest.mock('@/services/api/customerOrderConfirmationApi',()=>({customerOrderConfirmationApi:{billingProgress:jest.fn()}}));
const preview: NonNullable<OrderBillingProgressResponse['receiptPreview']> = {
  serviceCompletedOn:'2026-10-20',state:'READY',
  advances:[{invoiceId:'advance-1',number:'INV-AB-1',receivedGross:'120.00',outstandingGross:'237.00',
    beforeService:{net:'100.84',tax:'19.16',gross:'120.00'},onServiceDayGross:'0.00',afterServiceGross:'0.00'}],
  deducted:{net:'100.84',tax:'19.16',gross:'120.00'},payable:{net:'899.16',tax:'170.84',gross:'1070.00'},
};
const response = (value = preview) => ({receiptPreview:value} as OrderBillingProgressResponse);
beforeEach(()=>jest.clearAllMocks());

it('shows received VAT, unpaid advance and the order remainder for the selected performance date',async()=>{
  jest.mocked(api.billingProgress).mockResolvedValue(response());
  render(<OrderAdvanceReceiptPreview orderId="order-1" serviceCompletedOn="2026-10-20"/>);
  const payments=within(await screen.findByRole('list',{name:'Zahlungseingänge je Abschlag'}));
  expect(payments.getByText('INV-AB-1')).toBeVisible();
  expect(payments.getByText('237,00 €')).toBeVisible();
  expect(payments.getByText(/100,84 € netto · 19,16 € Steuer · 120,00 € brutto/)).toBeVisible();
  expect(screen.getByText(/899,16 € netto · 170,84 € Steuer · 1\.070,00 € brutto/)).toBeVisible();
  expect(screen.getByText(/mit ihrem Versand in die Schlussrechnung übernommen/)).toBeVisible();
  expect(api.billingProgress).toHaveBeenCalledWith('order-1',expect.any(AbortSignal),'2026-10-20');
});

it('discards an older date response even when it finishes after the current request',async()=>{
  let resolveEarlier!: (value:OrderBillingProgressResponse)=>void;
  jest.mocked(api.billingProgress).mockImplementationOnce(()=>new Promise(resolve=>{resolveEarlier=resolve;})).mockResolvedValue(response({...preview,serviceCompletedOn:'2026-10-21',advances:[]}));
  const view=render(<OrderAdvanceReceiptPreview orderId="order-1" serviceCompletedOn="2026-10-20"/>);
  await act(async()=>{await new Promise(resolve=>setTimeout(resolve,300));});
  const oldSignal=jest.mocked(api.billingProgress).mock.calls[0][1]!;
  view.rerender(<OrderAdvanceReceiptPreview orderId="order-1" serviceCompletedOn="2026-10-21"/>);
  expect(oldSignal.aborted).toBe(true);
  await screen.findByText(/899,16 € netto/);
  await act(async()=>resolveEarlier(response()));
  expect(screen.queryByText('INV-AB-1')).not.toBeInTheDocument();
});

it('rejects a mismatched date and keeps unavailable balances out of the preview',async()=>{
  jest.mocked(api.billingProgress).mockResolvedValue(response({...preview,serviceCompletedOn:'2026-10-22'}));
  render(<OrderAdvanceReceiptPreview orderId="order-1" serviceCompletedOn="2026-10-20"/>);
  await screen.findByRole('alert');
  expect(screen.queryByText(/899,16/)).not.toBeInTheDocument();
});
