import assert from 'node:assert/strict';
import test from 'node:test';
import { parsePngSignature } from '../src/domain/signatureEvidence';

const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(120, 1)]);

test('accepts bounded PNG signature evidence and hashes it', () => {
  const parsed = parsePngSignature(`data:image/png;base64,${png.toString('base64')}`);
  assert.equal(parsed?.content.equals(png), true);
  assert.match(parsed?.sha256 ?? '', /^[a-f0-9]{64}$/);
});

test('rejects spoofed, empty and oversized signatures', () => {
  assert.equal(parsePngSignature('data:image/png;base64,dGV4dA=='), null);
  assert.equal(parsePngSignature('data:image/jpeg;base64,' + png.toString('base64')), null);
  assert.equal(parsePngSignature(`data:image/png;base64,${Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(512_001)]).toString('base64')}`), null);
});
