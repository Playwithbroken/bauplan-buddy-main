export type AncillaryCostType = 'FREIGHT' | 'SETUP' | 'COATING' | 'MATERIAL_SURCHARGE';
export type AncillaryAllocationMethod = 'DIRECT' | 'EQUAL_ORDERS' | 'PROPORTIONAL_NET';

export type AncillaryAllocationTarget = {
  orderId: string;
  orderNumber: string;
  projectId: string | null;
  baseNetAmount: number;
};

const normalized = (value: string) => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .toLocaleLowerCase('de-DE').replace(/[^a-z0-9]+/g, ' ').trim();

export const classifyAncillaryCost = (description: string): AncillaryCostType | null => {
  const value = normalized(description);
  if (/\b(fracht|versand|lieferkosten|transport|spedition|porto)\b/.test(value)) return 'FREIGHT';
  if (/\b(rust|rustkosten|einricht|einrichtung|einrichtkosten|programmierkosten|werkzeugkosten)\b/.test(value)) return 'SETUP';
  if (/\b(lackier(?:ung|kosten)?|beschicht(?:ung|ungen|ungskosten)?|pulverbeschicht(?:ung|ungskosten)?|oberflachenbehandlung|verzink(?:ung|ungskosten)?)\b/.test(value)) return 'COATING';
  if (/\b(materialzuschlag|legierungszuschlag|energiekostenzuschlag|energiezuschlag|rohstoffzuschlag)\b/.test(value)) return 'MATERIAL_SURCHARGE';
  return null;
};

export const recommendedAncillaryAllocationMethod = (type: AncillaryCostType, targetCount: number): AncillaryAllocationMethod => {
  if (targetCount === 1) return 'DIRECT';
  return type === 'SETUP' || type === 'COATING' ? 'EQUAL_ORDERS' : 'PROPORTIONAL_NET';
};

const amountToCents = (amount: number) => {
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100_000_000) throw new Error('ancillary_cost_amount_invalid');
  const cents = Math.round((amount + Number.EPSILON) * 100);
  if (Math.abs(amount * 100 - cents) > 0.0001) throw new Error('ancillary_cost_amount_precision_invalid');
  return cents;
};

export const allocateAncillaryCost = (
  amount: number,
  targets: AncillaryAllocationTarget[],
  method: AncillaryAllocationMethod,
) => {
  const cents = amountToCents(amount);
  if (!targets.length || new Set(targets.map((target) => target.orderId)).size !== targets.length) throw new Error('ancillary_cost_targets_invalid');
  if (method === 'DIRECT' && targets.length !== 1) throw new Error('ancillary_cost_method_invalid');
  if (cents < targets.length) throw new Error('ancillary_cost_amount_too_small_for_targets');
  const weights = targets.map((target) => method === 'DIRECT' || method === 'EQUAL_ORDERS' ? 1 : target.baseNetAmount);
  if (weights.some((weight) => !Number.isFinite(weight) || weight < 0) || weights.reduce((sum, weight) => sum + weight, 0) <= 0) {
    throw new Error('ancillary_cost_weights_invalid');
  }
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  const provisional = targets.map((target, index) => {
    const exact = cents * weights[index] / totalWeight;
    const floorCents = Math.floor(exact);
    return { ...target, cents: floorCents, remainder: exact - floorCents };
  });
  let undistributed = cents - provisional.reduce((sum, allocation) => sum + allocation.cents, 0);
  const remainderOrder = [...provisional].sort((left, right) => right.remainder - left.remainder || left.orderId.localeCompare(right.orderId));
  for (let index = 0; undistributed > 0; index += 1, undistributed -= 1) remainderOrder[index % remainderOrder.length].cents += 1;
  return provisional.map(({ cents: allocatedCents, remainder: _remainder, ...target }) => ({
    ...target,
    allocatedNetAmount: allocatedCents / 100,
    sharePercent: Math.round((allocatedCents / cents) * 1_000_000) / 10_000,
  }));
};
