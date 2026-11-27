import { getCommercialLineItemsNetAmount } from "@/domain/lineItems";
import {
  getNumberInRange,
  isNumberInRange,
  MAX_DISCOUNT_PERCENT,
  MAX_PAYMENT_TERMS_DAYS,
} from "@/domain/invoiceConditions";
import type { WorkspaceItem } from "@/domain/workspace";

export function getQuotePaymentTermsDays(item: WorkspaceItem) {
  return isNumberInRange(item.paymentTermsDays, 0, MAX_PAYMENT_TERMS_DAYS)
    ? Math.round(item.paymentTermsDays)
    : null;
}

export function getQuoteDiscountPercent(item: WorkspaceItem) {
  return getNumberInRange(item.discountPercent, 0, MAX_DISCOUNT_PERCENT, 0);
}

export function getQuoteAmounts(item: WorkspaceItem) {
  const baseAmount = getCommercialLineItemsNetAmount(item);
  const discountPercent = getQuoteDiscountPercent(item);
  const discountAmount =
    baseAmount === null || discountPercent <= 0
      ? null
      : Math.round(baseAmount * discountPercent) / 100;
  const amountAfterDiscount =
    baseAmount === null || discountAmount === null
      ? baseAmount
      : Math.round((baseAmount - discountAmount) * 100) / 100;

  return { baseAmount, discountPercent, discountAmount, amountAfterDiscount };
}
