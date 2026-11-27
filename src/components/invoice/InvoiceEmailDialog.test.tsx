import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { InvoiceEmailDialog } from '@/components/invoice/InvoiceEmailDialog';
import { DialogManagerProvider } from '@/contexts/DialogManagerContext';
import { getReleasedInvoiceEmail, type InvoiceRecord } from '@/services/api/invoiceWorkflowApi';

jest.mock('@/services/api/invoiceWorkflowApi',()=>({getReleasedInvoiceEmail:jest.fn()}));

const invoice = {
  id: 'i1', number: 'INV-2026-00001', projectId: 'p1', projectName: 'Montage', customerId: 'c1', customerName: 'Kunde GmbH', customerEmail: 'rechnung@kunde.example',
  status: 'draft', issueDate: '2026-09-15', dueDate: '2026-09-29', subtotalAmount: 100, taxAmount: 19, totalAmount: 119, currency: 'EUR', taxTreatment: 'standard', lineItems: [],
} satisfies InvoiceRecord;

const setup = (onSave = jest.fn().mockResolvedValue(undefined)) => {
  render(<DialogManagerProvider><InvoiceEmailDialog invoice={invoice} onClose={jest.fn()} onSave={onSave} /></DialogManagerProvider>);
  return onSave;
};

describe('InvoiceEmailDialog', () => {
  beforeEach(()=>jest.mocked(getReleasedInvoiceEmail).mockReset());
  it('restores a cancellation dispatch, refreshes visible progress without overlap and stops after acceptance',async()=>{
    jest.useFakeTimers();
    const hiddenProperty=Object.getOwnPropertyDescriptor(document,'hidden');
    let hidden=false;
    Object.defineProperty(document,'hidden',{configurable:true,get:()=>hidden});
    const dispatch={id:'job',invoiceId:'i1',status:'QUEUED' as const,recipient:'rechnung@kunde.example',attempts:0,
      sentAt:null,nextAttemptAt:null,createdAt:'2026-11-06T12:00:00.000Z'};
    const number='ST-e4c9001c-21b6-4319-952a-c9cf73dbdb11';
    const save=jest.fn();
    const state={invoiceId:'i1',number,available:true,dispatch};
    let complete!:(value:Awaited<ReturnType<typeof getReleasedInvoiceEmail>>)=>void;
    jest.mocked(getReleasedInvoiceEmail).mockResolvedValueOnce(state).mockImplementationOnce(()=>new Promise(resolve=>{complete=resolve;}));
    const view=render(<DialogManagerProvider><InvoiceEmailDialog invoice={{...invoice,status:'cancelled',released:true}}
      cancellation={{number,orientation:'portrait'}} onClose={jest.fn()} onSave={save}/></DialogManagerProvider>);
    try{
      await act(async()=>{await Promise.resolve();});
      expect(screen.getByText('Versand eingeplant')).toBeVisible();
      expect(screen.getByText('Auftrag vom')).toBeVisible();
      expect(screen.queryByRole('button',{name:'PDF und XRechnung versenden'})).not.toBeInTheDocument();
      expect(getReleasedInvoiceEmail).toHaveBeenCalledWith('i1',expect.any(AbortSignal),number);
      hidden=true;
      await act(async()=>{jest.advanceTimersByTime(10000);});
      expect(getReleasedInvoiceEmail).toHaveBeenCalledTimes(1);
      hidden=false;
      await act(async()=>{jest.advanceTimersByTime(5000);});
      await act(async()=>{jest.advanceTimersByTime(10000);});
      expect(getReleasedInvoiceEmail).toHaveBeenCalledTimes(2);
      await act(async()=>{complete({...state,dispatch:{...dispatch,status:'SENT',attempts:1,sentAt:'2026-11-06T12:01:00.000Z'}});});
      expect(screen.getByText('Vom Mailserver angenommen')).toBeVisible();
      await act(async()=>{jest.advanceTimersByTime(20000);});
      expect(getReleasedInvoiceEmail).toHaveBeenCalledTimes(2);
      expect(save).not.toHaveBeenCalled();
    }finally{
      view.unmount();
      if(hiddenProperty)Object.defineProperty(document,'hidden',hiddenProperty);else Reflect.deleteProperty(document,'hidden');
      jest.useRealTimers();
    }
  });
  it('labels a stale status after a failed read and restores an uncertain outcome without sending again',async()=>{
    jest.useFakeTimers();
    const dispatch={id:'job',invoiceId:'i1',status:'FAILED' as const,recipient:'rechnung@kunde.example',attempts:1,
      sentAt:null,nextAttemptAt:'2026-11-06T12:05:00.000Z',createdAt:'2026-11-06T12:00:00.000Z'};
    const state={invoiceId:'i1',available:true,dispatch};
    const save=jest.fn();
    jest.mocked(getReleasedInvoiceEmail).mockResolvedValueOnce(state).mockRejectedValueOnce(new Error('network unavailable'));
    const view=render(<DialogManagerProvider><InvoiceEmailDialog invoice={{...invoice,status:'released',released:true}}
      onClose={jest.fn()} onSave={save}/></DialogManagerProvider>);
    try{
      await act(async()=>{await Promise.resolve();});
      expect(screen.getByText('Nächster Versuch')).toBeVisible();
      await act(async()=>{jest.advanceTimersByTime(5000);});
      expect(screen.getByRole('alert')).toHaveTextContent('Versandstand konnte nicht sicher geladen werden');
      expect(screen.getByText('Zuletzt bestätigter Stand')).toBeVisible();
      await act(async()=>{jest.advanceTimersByTime(20000);});
      expect(getReleasedInvoiceEmail).toHaveBeenCalledTimes(2);
      jest.mocked(getReleasedInvoiceEmail).mockResolvedValueOnce({...state,dispatch:{...dispatch,status:'UNCERTAIN',nextAttemptAt:null}});
      await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Versandstand prüfen'}));});
      expect(screen.getByText('Annahme durch den Mailserver ungeklärt')).toBeVisible();
      expect(screen.queryByText('Nächster Versuch')).not.toBeInTheDocument();
      await act(async()=>{jest.advanceTimersByTime(20000);});
      expect(getReleasedInvoiceEmail).toHaveBeenCalledTimes(3);
      expect(save).not.toHaveBeenCalled();
    }finally{view.unmount();jest.useRealTimers();}
  });
  it('checks an unconfirmed released dispatch without queueing a second time',async()=>{
    jest.mocked(getReleasedInvoiceEmail).mockResolvedValueOnce({invoiceId:'i1',available:true,dispatch:null});
    const save=jest.fn().mockRejectedValue(new Error('response lost'));
    const close=jest.fn();
    render(<DialogManagerProvider><InvoiceEmailDialog invoice={{...invoice,status:'released',released:true}} onClose={close} onSave={save}/></DialogManagerProvider>);
    const submit=await screen.findByRole('button',{name:'PDF und XRechnung versenden'});
    expect(submit).toBeDisabled();
    expect(screen.queryByLabelText('Rechnungs-PDF-Seitenformat')).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Rechnungsversand bestätigen'));
    fireEvent.click(submit);
    await screen.findByText(/Versandauftrag nicht bestätigt/);
    expect(save.mock.calls[0][0]).toMatchObject({confirmation:'SEND_RELEASED_INVOICE_EMAIL'});
    expect(save.mock.calls[0][0]).not.toHaveProperty('orientation');
    jest.mocked(getReleasedInvoiceEmail).mockResolvedValueOnce({invoiceId:'i1',available:true,dispatch:{
      id:'job',invoiceId:'i1',status:'UNCERTAIN',recipient:'rechnung@kunde.example',attempts:1,sentAt:null,nextAttemptAt:null,createdAt:'2026-11-06T12:00:00.000Z',
    }});
    fireEvent.click(screen.getByRole('button',{name:'Versandstand prüfen'}));
    await screen.findByText('Annahme durch den Mailserver ungeklärt');
    expect(screen.queryByRole('button',{name:'PDF und XRechnung versenden'})).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Schließen'}));
    expect(close).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledTimes(1);
  });
  it('confirms and recovers the mail for a booked partial cancellation by its own number',async()=>{
    const number='ST-TEIL-e4c9001c-21b6-4319-952a-c9cf73dbdb11';
    jest.mocked(getReleasedInvoiceEmail).mockResolvedValueOnce({invoiceId:'i1',number,available:true,dispatch:null});
    const save=jest.fn().mockRejectedValue(new Error('response lost'));
    render(<DialogManagerProvider><InvoiceEmailDialog invoice={{...invoice,status:'sent',released:true}}
      cancellation={{number,orientation:'landscape'}} onClose={jest.fn()} onSave={save}/></DialogManagerProvider>);
    expect(screen.getByRole('heading',{name:'Teilstornorechnung per E-Mail senden'})).toBeVisible();
    const submit=await screen.findByRole('button',{name:'PDF und XRechnung versenden'});
    expect(submit).toBeDisabled();
    expect(screen.getByLabelText('Rechnungs-PDF-Seitenformat')).toHaveValue('landscape');
    fireEvent.click(screen.getByLabelText('Teilstornoversand bestätigen'));
    fireEvent.click(submit);
    await screen.findByText(/Versandauftrag nicht bestätigt/);
    expect(save).toHaveBeenCalledWith(expect.objectContaining({confirmation:'SEND_BOOKED_PARTIAL_CANCELLATION_EMAIL',number,orientation:'landscape'}));
    jest.mocked(getReleasedInvoiceEmail).mockResolvedValueOnce({invoiceId:'i1',number,available:true,dispatch:{
      id:'job',invoiceId:'i1',status:'UNCERTAIN',recipient:'rechnung@kunde.example',attempts:1,sentAt:null,nextAttemptAt:null,createdAt:'2026-11-06T12:00:00.000Z',
    }});
    fireEvent.click(screen.getByRole('button',{name:'Versandstand prüfen'}));
    await screen.findByText('Annahme durch den Mailserver ungeklärt');
    expect(screen.queryByRole('button',{name:'PDF und XRechnung versenden'})).not.toBeInTheDocument();
    expect(save).toHaveBeenCalledTimes(1);
  });
  it.each([false, true])('protects edits until the send request is acknowledged: success %s', async success => {
    const close = jest.fn(); const save = success ? jest.fn().mockResolvedValue(undefined) : jest.fn().mockRejectedValue(new Error('Nicht bestätigt'));
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
    try {
      render(<DialogManagerProvider><InvoiceEmailDialog invoice={invoice} onClose={close} onSave={save} /></DialogManagerProvider>);
      fireEvent.change(screen.getByLabelText('Rechnungs-E-Mail-Begleitnotiz'), { target: { value: 'Neue Notiz' } });
      fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
      expect(close).not.toHaveBeenCalled(); expect(confirm).toHaveBeenCalledTimes(1);
      fireEvent.click(screen.getByLabelText('Rechnungsversand bestätigen'));
      fireEvent.click(screen.getByRole('button', { name: 'PDF erstellen und Versand beauftragen' }));
      await waitFor(() => expect(screen.getByRole('button', { name: 'Schließen' })).toBeEnabled());
      confirm.mockClear(); fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
      expect(close).toHaveBeenCalledTimes(success ? 1 : 0);
      expect(confirm).toHaveBeenCalledTimes(success ? 0 : 1);
      expect(save).toHaveBeenCalledTimes(1);
    } finally { confirm.mockRestore(); }
  });
  it('requires explicit confirmation before queueing', () => {
    const save = setup();
    fireEvent.click(screen.getByRole('button', { name: 'PDF erstellen und Versand beauftragen' }));
    expect(screen.getByRole('alert')).toHaveTextContent('ausdrücklich bestätigen');
    expect(save).not.toHaveBeenCalled();
  });

  it('normalizes the recipient and captures the selected PDF orientation', async () => {
    const save = setup();
    fireEvent.change(screen.getByLabelText('Rechnungs-E-Mail-Empfänger'), { target: { value: ' BUCHHALTUNG@KUNDE.EXAMPLE ' } });
    fireEvent.change(screen.getByLabelText('Rechnungs-PDF-Seitenformat'), { target: { value: 'landscape' } });
    fireEvent.click(screen.getByLabelText('Rechnungsversand bestätigen'));
    fireEvent.click(screen.getByRole('button', { name: 'PDF erstellen und Versand beauftragen' }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(save.mock.calls[0][0]).toMatchObject({ recipient: 'buchhaltung@kunde.example', orientation: 'landscape', confirmation: 'SEND_INVOICE_EMAIL' });
    expect(save.mock.calls[0][0].idempotencyKey).toMatch(/^(?:[0-9a-f-]{36}|invoice-email-\d+-[0-9a-f]{32})$/);
  });
});
