import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DialogManagerProvider } from '@/contexts/DialogManagerContext';
import { quotesApi, type Quote } from '@/services/api/quotes.api';
import { CentralQuoteProjectDialog } from './CentralQuoteProjectDialog';

jest.mock('@/services/api/quotes.api', () => ({ quotesApi: { getById: jest.fn(), convertToProject: jest.fn(), getConversionJob: jest.fn() } }));
const quote: Quote = { id: 'server-quote', status: 'accepted', number: 'ANG-2027-001', projectName: 'Halle Süd', customerName: 'Musterfirma',
  customerId: 'customer', date: '2027-01-02', validUntil: '2027-01-31', createdAt: '', updatedAt: '', amount: 240, positions: [] };
const changed = jest.fn(), order = jest.fn();
const show = () => render(<MemoryRouter><DialogManagerProvider><CentralQuoteProjectDialog quoteId={quote.id}
  onClose={jest.fn()} onChanged={changed} onOrder={order} /></DialogManagerProvider></MemoryRouter>);
beforeEach(() => { jest.resetAllMocks(); jest.mocked(quotesApi.getById).mockResolvedValue(quote); });

it('creates a project with the central offer identity and waits for confirmation before offering the order', async () => {
  jest.mocked(quotesApi.convertToProject).mockResolvedValue({ jobId: 'job', status: 'running', createdAt: '' });
  let finish!: (value: { jobId: string; projectId: string; status: 'completed' }) => void;
  jest.mocked(quotesApi.getConversionJob).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  show();
  const create = await screen.findByRole('button', { name: 'Bauvorhaben anlegen' });
  await waitFor(() => expect(create).toBeEnabled());
  fireEvent.click(create); fireEvent.click(create);
  await waitFor(() => expect(quotesApi.getConversionJob).toHaveBeenCalledTimes(1));
  expect(quotesApi.convertToProject).toHaveBeenCalledTimes(1);
  expect(quotesApi.convertToProject).toHaveBeenCalledWith(quote.id);
  expect(screen.queryByRole('button', { name: 'Zur Auftragsbestätigung' })).not.toBeInTheDocument();
  finish({ jobId: 'job', status: 'completed', projectId: 'central-project' });
  expect(await screen.findByRole('button', { name: 'Bauvorhaben öffnen' })).toBeVisible();
  expect(changed).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Zur Auftragsbestätigung' }));
  expect(order).toHaveBeenCalledTimes(1);
});

it('offers the existing project and blocks conversion of an unaccepted offer', async () => {
  jest.mocked(quotesApi.getById).mockResolvedValueOnce({ ...quote, linkedProjectId: 'existing' });
  const first = show();
  expect(await screen.findByRole('button', { name: 'Bauvorhaben öffnen' })).toBeVisible();
  expect(quotesApi.convertToProject).not.toHaveBeenCalled();
  first.unmount();
  jest.mocked(quotesApi.getById).mockResolvedValueOnce({ ...quote, status: 'draft' });
  show();
  await screen.findByText('Halle Süd');
  expect(screen.getByRole('button', { name: 'Bauvorhaben anlegen' })).toBeDisabled();
});
