import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';
import type { CalculationAssistantPosition } from './calculationAssistantDraft';
import type { TenderLineItem } from './tenderLv';

const fingerprint = (text: string) => bytesToHex(sha256(utf8ToBytes(text)));
export const tenderTextFingerprint = (text: string) => fingerprint(text.replace(/\r\n?/g, '\n').trim());
const anchor = (ordinal: string, page?: number) => JSON.stringify([ordinal, page ?? null]);

export function trackTenderPositions(documentKey: string, items: TenderLineItem[]) {
  const occurrences = new Map<string, number>();
  return new Map(items.map(item => {
    const location = anchor(item.ordinal, item.pdfPages?.start);
    const occurrence = (occurrences.get(location) ?? 0) + 1;
    occurrences.set(location, occurrence);
    return [item, fingerprint(JSON.stringify([documentKey, location, occurrence]))];
  }));
}

export function alreadyAdoptedTenderPositions(documentKey: string | null, tracked: ReadonlyMap<TenderLineItem, string>, positions: CalculationAssistantPosition[]) {
  const adopted = new Set(positions.flatMap(position => position.tenderImportKey ? [position.tenderImportKey] : []));
  if (!documentKey) return adopted;
  // Older drafts only carry the original file and position locator. Resolve unique locators only.
  const locations = new Map<string, string | null>();
  for (const [item, key] of tracked) {
    const location = anchor(item.ordinal, item.pdfPages?.start);
    locations.set(location, locations.has(location) ? null : key);
  }
  for (const position of positions) {
    if (position.tenderImportKey || position.tenderFile?.sha256 !== documentKey || !position.tenderOrigin) continue;
    const { ordinal, pdfPages } = position.tenderOrigin;
    const key = locations.get(anchor(ordinal, pdfPages?.start));
    if (key) adopted.add(key);
  }
  return adopted;
}
