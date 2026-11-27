const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { BRIDGE, isCentralWorkspaceReference, validateCentralWorkspaceBridge } = require('./central-workspace-boundary.cjs');
const source = fs.readFileSync(path.join(__dirname, '..', BRIDGE), 'utf8');

test('the actual central bridge has exactly two lazy pages and the reviewed dependencies', () => {
  validateCentralWorkspaceBridge(source);
});

test('compatibility references are allowed only on two exact edges, never for other importers or pages', () => {
  for (const page of ['Quotes', 'Projects']) {
    assert.equal(isCentralWorkspaceReference(BRIDGE, page), true);
    for (const importer of ['src/WebApp.tsx', 'src/components/Other.tsx', BRIDGE + '.backup', 'docs/example.md']) assert.equal(isCentralWorkspaceReference(importer, page), false);
  }
  for (const page of ['Admin', 'Chat', 'Invoices', 'QuotesWithSidebar', 'Quotes/Other']) assert.equal(isCentralWorkspaceReference(BRIDGE, page), false);
});

test('eager page imports and extra direct dependencies cannot enter the bridge', () => {
  for (const extra of ["import Quotes from '@/pages/Quotes';", "export { default as Admin } from '@/pages/Admin';", "import api from '@/services/api';"]) assert.throws(() => validateCentralWorkspaceBridge(source + '\n' + extra));
});

test('computed, extra, duplicate and require-based lazy imports fail closed', () => {
  for (const changed of [
    source.replace("import('@/pages/Quotes')", "import(pageName)"),
    source.replace("import('@/pages/Quotes')", "import('@/pages/Admin')"),
    source.replace("import('@/pages/Projects')", "import('@/pages/Quotes')"),
    source + "\nconst hidden = () => import('@/pages/Chat');",
    source + "\nconst hidden = require('@/pages/Admin');",
  ]) assert.throws(() => validateCentralWorkspaceBridge(changed));
});

test('incomplete and malformed bridge source is rejected', () => {
  for (const changed of ['', source.replace("import('@/pages/Quotes')", "Promise.resolve({})"), source + '\nconst broken = <']) assert.throws(() => validateCentralWorkspaceBridge(changed));
});
