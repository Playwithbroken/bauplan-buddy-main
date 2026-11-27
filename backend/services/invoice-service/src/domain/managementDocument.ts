import { createHash } from 'node:crypto';
import { reportAmount } from './managementReport';

export type ManagementDocumentType = 'invoice' | 'supplier_invoice';
export function parseManagementDocumentInput(type: unknown, id: unknown, query: Record<string, unknown>) {
  if (!['invoice', 'supplier_invoice'].includes(String(type)) || typeof type !== 'string'
    || typeof id !== 'string' || !id || id.length > 200 || /[\u0000-\u0020/\\]/.test(id) || Object.keys(query).length) return null;
  return { type: type as ManagementDocumentType, id };
}
export const documentMoney = (value: { toString(): string }) => reportAmount(value).toFixed(2);
export function verifiedOriginal(original: { content: Uint8Array; byteSize: number; sha256: string }) {
  const content = Buffer.from(original.content);
  if (content.length !== original.byteSize || createHash('sha256').update(content).digest('hex') !== original.sha256) throw new Error('management_original_integrity');
  return content;
}
