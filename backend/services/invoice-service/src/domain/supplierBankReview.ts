import { BankStatementError } from './bankStatement';

export const supplierBankReviewLimit = 20;

export function parseSupplierBankReviewQuery(query: Record<string, unknown>) {
  if (Object.keys(query).some(key => key !== 'invoiceNumber' && key !== 'supplierName')) throw new BankStatementError('bank_supplier_review_input_invalid');
  const read = (value: unknown, max: number) => {
    if (value === undefined) return null;
    if (typeof value !== 'string' || !value.trim() || value.length > max || /[\x00-\x1f\x7f]/.test(value)) throw new BankStatementError('bank_supplier_review_input_invalid');
    return value.trim();
  };
  return { invoiceNumber: read(query.invoiceNumber, 128), supplierName: read(query.supplierName, 200) };
}

export function bankPurposeReferences(purpose: string) {
  const tokens = purpose.match(/[\p{L}\p{N}]+(?:[./_-][\p{L}\p{N}]+)*/gu) ?? [];
  return [...new Set(tokens.filter(token => token.length >= 3 && token.length <= 128 && /\d/.test(token)))].slice(0, 40);
}

export function bankRecipientMatches(recipient: string, supplier: string) {
  const normalized = (value: string) => value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('de-DE');
  const bankName = normalized(recipient);
  return Boolean(bankName && bankName === normalized(supplier));
}
