import { sha256 } from "@noble/hashes/sha256";

const MAX_SIGNATURE_BYTES = 512 * 1024;
const bytesToHex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

export function parseDeliverySignatureDataUrl(value: unknown) {
  if (typeof value !== "string") return null;
  const match = /^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) return null;
  try {
    const decoded = atob(match[1]);
    if (decoded.length < 100 || decoded.length > MAX_SIGNATURE_BYTES) return null;
    const bytes = Uint8Array.from(decoded, (character) => character.charCodeAt(0));
    const pngMagic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    if (!pngMagic.every((byte, index) => bytes[index] === byte)) return null;
    return { dataUrl: value, sha256: bytesToHex(sha256(bytes)) };
  } catch {
    return null;
  }
}
