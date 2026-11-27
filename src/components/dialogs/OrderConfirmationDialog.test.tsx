import { fireEvent, render, screen } from '@testing-library/react';
import { OrderConfirmationDialog } from './OrderConfirmationDialog';
import DocumentNumberingService from '@/services/documentNumberingService';
import OrderConfirmationStatusService from '@/services/orderConfirmationStatusService';
jest.mock('@/utils/env', () => ({ getEnvVar: () => 'true' }));
jest.mock('@/services/documentNumberingService', () => ({ __esModule: true, default: { generateNumber: jest.fn() } }));
jest.mock('@/services/orderConfirmationStatusService', () => ({ __esModule: true, default: { getInstance: jest.fn() } }));
jest.mock('@/components/status/OrderConfirmationStatusManager', () => ({ OrderConfirmationStatusManager: () => null }));
jest.mock('@/components/order-confirmation/CustomerOrderConfirmationDialog', () => ({ CustomerOrderConfirmationDialog: ({ quoteId, onClose }: { quoteId?: string; onClose: () => void }) => <div data-testid="central-ab">{quoteId}<button onClick={onClose}>Schließen</button></div> }));
it('routes API mode to the real quote id without local numbering or fake mail', () => {
  const created = jest.fn(); const close = jest.fn();
  render(<OrderConfirmationDialog open onOpenChange={close} onOrderConfirmationCreated={created} quoteData={{ id: 'real-quote-id', number: 'AN-1', customer: 'Kunde', customerId: 'customer', positions: [], amount: 0 }} />);
  expect(screen.getByTestId('central-ab')).toHaveTextContent('real-quote-id');
  expect(created).not.toHaveBeenCalled(); expect(DocumentNumberingService.generateNumber).not.toHaveBeenCalled(); expect(OrderConfirmationStatusService.getInstance).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Schließen' })); expect(close).toHaveBeenCalledWith(false);
});
