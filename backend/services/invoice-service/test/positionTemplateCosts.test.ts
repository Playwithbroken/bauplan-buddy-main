import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validCatalogAmount, validCatalogCosts } from '../src/domain/positionTemplateCosts';

test('strict decimal money accepts zero, cents and boundary but refuses coercion/precision errors', () => {
  for (const value of [0, '0', 0.29, '65.50', '0.4567', 1000000000000]) assert(validCatalogAmount(value));
  for (const value of [null, undefined, false, true, '', ' ', -1, NaN, Infinity, '1e2', '1,50', '01', 1.00001, 1000000000001]) assert(!validCatalogAmount(value));
  assert(!validCatalogAmount(101, 100));
  assert(!validCatalogAmount(19.001, 100, 2));
});
test('unknown costs remain distinct from explicit zero and cost notes are bounded', () => {
  assert(validCatalogCosts(undefined, undefined)); assert(validCatalogCosts(null, null)); assert(validCatalogCosts(0, 'basis'));
  assert(!validCatalogCosts('', null)); assert(!validCatalogCosts(false, null)); assert(!validCatalogCosts(1, 42)); assert(!validCatalogCosts(1, 'x'.repeat(501)));
});
