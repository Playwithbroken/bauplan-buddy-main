const ts = require('typescript');

const BRIDGE = 'src/components/modules/CentralWorkspacePage.tsx';
const PAGE_IMPORTS = ['@/pages/Quotes', '@/pages/Projects'];
const DIRECT_IMPORTS = ['react', 'react-router-dom', '@/components/ProtectedRoute', '@/utils/env'];

function isCentralWorkspaceReference(file, pageStem) {
  return file === BRIDGE && PAGE_IMPORTS.includes(`@/pages/${pageStem}`);
}

function validateCentralWorkspaceBridge(source) {
  const parsed = ts.createSourceFile(BRIDGE, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  if (parsed.parseDiagnostics.length) throw new Error('Invalid central workspace bridge syntax');
  const direct = []; const dynamic = [];
  function visit(node) {
    if (ts.isImportDeclaration(node) || (ts.isExportDeclaration(node) && node.moduleSpecifier)) {
      if (!node.moduleSpecifier || !ts.isStringLiteral(node.moduleSpecifier)) throw new Error('Nonliteral module import');
      direct.push(node.moduleSpecifier.text);
    }
    if (ts.isImportEqualsDeclaration(node)) throw new Error('Import-equals is not permitted in the bridge');
    if (ts.isCallExpression(node)) {
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword) {
        if (node.arguments.length !== 1 || !ts.isStringLiteral(node.arguments[0])) throw new Error('Nonliteral dynamic workspace import');
        dynamic.push(node.arguments[0].text);
      }
      if (ts.isIdentifier(node.expression) && node.expression.text === 'require') throw new Error('Require is not permitted in the bridge');
    }
    ts.forEachChild(node, visit);
  }
  visit(parsed);
  const sameSet = (actual, expected) => actual.length === expected.length && new Set(actual).size === expected.length && actual.every(value => expected.includes(value));
  if (!sameSet(direct, DIRECT_IMPORTS) || !sameSet(dynamic, PAGE_IMPORTS)) {
    throw new Error('Central workspace bridge must use only its reviewed direct dependencies and two lazy page imports');
  }
}

module.exports = { BRIDGE, PAGE_IMPORTS, isCentralWorkspaceReference, validateCentralWorkspaceBridge };
