import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex } from '@noble/hashes/utils';
import { QUOTE_TENDER_ORIGINAL_BYTES, readQuoteTenderFile, tenderFileName, type QuoteTenderFile } from '../../backend/common/src/quoteTenderOrigin';

export const digestTenderFile = async (blob: Blob) => bytesToHex(sha256(new Uint8Array(await blob.arrayBuffer())));

export async function inspectTenderFile(file: File) {
  if (!file.size || file.size > QUOTE_TENDER_ORIGINAL_BYTES) return null;
  return readQuoteTenderFile({ fileName: tenderFileName(file.name), byteSize: file.size, sha256: await digestTenderFile(file) });
}

export async function encodeTenderFile(file: File, original: QuoteTenderFile) {
  const content = await file.arrayBuffer();
  if (content.byteLength !== original.byteSize || bytesToHex(sha256(new Uint8Array(content))) !== original.sha256) {
    throw new Error('tender_file_changed');
  }
  const contentBase64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const data = typeof reader.result === 'string' ? reader.result : '';
      const comma = data.indexOf(',');
      if (comma < 0) return reject(new Error('tender_file_read_failed'));
      resolve(data.slice(comma + 1));
    };
    reader.onerror = reader.onabort = () => reject(new Error('tender_file_read_failed'));
    reader.readAsDataURL(new Blob([content]));
  });
  return { ...original, contentBase64 };
}
