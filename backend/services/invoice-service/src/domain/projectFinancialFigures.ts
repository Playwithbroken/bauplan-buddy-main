import { Prisma } from '@bauplan/database';
import { assertConfirmationSnapshot } from './customerOrderConfirmation';

type Order = {
  quoteId: string; customerId: string; confirmedAt: Date | null; snapshot: unknown; snapshotHash: string;
};

export function projectOrderFigures(orders: Order[]) {
  let net = new Prisma.Decimal(0);
  let count = 0;
  let foreignCount = 0;
  for (const order of orders) {
    const snapshot = assertConfirmationSnapshot(order);
    if (!order.confirmedAt || snapshot.quote?.id !== order.quoteId || snapshot.customer?.id !== order.customerId
      || typeof snapshot.currency !== 'string' || !/^[A-Z]{3}$/.test(snapshot.currency)
      || typeof snapshot.subtotalAmount !== 'string' || !/^\d{1,24}\.\d{2}$/.test(snapshot.subtotalAmount)) {
      throw new Error('project_order_figures_invalid');
    }
    if (snapshot.currency === 'EUR') {
      count++;
      net = net.plus(snapshot.subtotalAmount);
    } else {
      foreignCount++;
    }
  }
  return { net: count ? net.toFixed(2) : null, count, foreignCount };
}
