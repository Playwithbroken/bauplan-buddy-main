import { createHash } from 'node:crypto';

export const parsePngSignature = (value: unknown) => {
  if (typeof value !== 'string') return null;
  const match = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(value);
  if (!match) return null;
  const content = Buffer.from(match[1], 'base64');
  if (content.length < 100 || content.length > 512_000 || content.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') return null;
  return { content, sha256: createHash('sha256').update(content).digest('hex') };
};
