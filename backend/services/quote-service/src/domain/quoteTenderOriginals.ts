import { createHash, randomUUID } from 'node:crypto';
import {
  QUOTE_TENDER_ORIGINAL_BYTES, quoteTenderFileKey, readQuoteTenderFile, readQuoteTenderOrigin,
  type QuoteTenderFile,
} from '@bauplan/common';
import type { Prisma } from '@bauplan/database';
import { QuoteEditError } from './quoteDraft';

type Original = QuoteTenderFile & { id: string; content: Buffer; positions: number[] };
export const tenderOriginalDigest = (content: Buffer) => createHash('sha256').update(content).digest('hex');

export function readTenderOriginalUploads(input: unknown, rows: { tenderOrigin?: unknown; tenderOriginalKey?: unknown }[]) {
  const invalid = () => new QuoteEditError('quote_tender_original_invalid');
  if (input !== undefined && (!Array.isArray(input) || input.length > rows.length)) throw invalid();
  const originals = new Map<string, Original>();
  let total = 0;
  for (const value of (input ?? []) as unknown[]) {
    const file = readQuoteTenderFile(value);
    if (!file) throw invalid();
    const key = quoteTenderFileKey(file);
    const { contentBase64 } = value as Record<string, unknown>;
    total += file.byteSize;
    if (total > QUOTE_TENDER_ORIGINAL_BYTES || originals.has(key) || typeof contentBase64 !== 'string' ||
        contentBase64.length !== 4 * Math.ceil(file.byteSize / 3)) throw invalid();
    const content = Buffer.from(contentBase64, 'base64');
    if (content.length !== file.byteSize || content.toString('base64') !== contentBase64 || tenderOriginalDigest(content) !== file.sha256) throw invalid();
    originals.set(key, { ...file, id: randomUUID(), content, positions: [] });
  }
  for (const [index, row] of rows.entries()) {
    if (row.tenderOriginalKey === undefined) continue;
    const original = typeof row.tenderOriginalKey === 'string' ? originals.get(row.tenderOriginalKey) : undefined;
    if (!original || readQuoteTenderOrigin(row.tenderOrigin)?.sourceLabel !== original.fileName) throw invalid();
    original.positions.push(index + 1);
  }
  if ([...originals.values()].some(file => file.positions.length === 0)) throw invalid();
  return [...originals.values()];
}

export async function saveTenderOriginalUploads(tx: Prisma.TransactionClient, organizationId: string, quoteId: string, originals: Original[]) {
  await tx.quoteTenderOriginal.createMany({ data: originals.map(({ positions: _positions, ...file }) => ({ ...file, organizationId, quoteId })) });
  for (const original of originals) {
    const saved = await tx.quoteItem.updateMany({ where: { quoteId, position: { in: original.positions } }, data: { tenderOriginalId: original.id } });
    if (saved.count !== original.positions.length) throw new QuoteEditError('quote_tender_original_link_failed', 409);
  }
}
