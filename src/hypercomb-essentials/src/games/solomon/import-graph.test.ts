// games/solomon/import-graph.test.ts
//
// The imports a file makes, read from its syntax tree, for the folder-order
// check (dag.spec.ts) and the drone's closure check (drone-closure.spec.ts).
// Comments and strings never count: only import and export statements,
// import() calls and import types do.

import * as ts from 'typescript'

/** How an import reaches its file: `static` runs when the importer loads,
 *  `type` is erased by the compiler, `dynamic` runs only when the call does. */
export type ImportKind = 'static' | 'type' | 'dynamic'

export interface FileImport {
  readonly specifier: string
  readonly kind: ImportKind
}

export function importsOf(fileName: string, text: string): FileImport[] {
  const source = ts.createSourceFile(fileName, text, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS)
  const found: FileImport[] = []
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      found.push({ specifier: node.moduleSpecifier.text, kind: importIsTypeOnly(node) ? 'type' : 'static' })
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      found.push({ specifier: node.moduleSpecifier.text, kind: exportIsTypeOnly(node) ? 'type' : 'static' })
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const [first] = node.arguments
      if (first && ts.isStringLiteralLike(first)) found.push({ specifier: first.text, kind: 'dynamic' })
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteral(node.argument.literal)) {
      found.push({ specifier: node.argument.literal.text, kind: 'type' })
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return found
}

/** An import the compiler erases: `import type`, or named imports that are all `type`. */
function importIsTypeOnly(node: ts.ImportDeclaration): boolean {
  const clause = node.importClause
  if (!clause) return false
  if (clause.isTypeOnly) return true
  if (clause.name) return false
  const bindings = clause.namedBindings
  if (!bindings || ts.isNamespaceImport(bindings)) return false
  return bindings.elements.length > 0 && bindings.elements.every(element => element.isTypeOnly)
}

function exportIsTypeOnly(node: ts.ExportDeclaration): boolean {
  if (node.isTypeOnly) return true
  const clause = node.exportClause
  if (!clause || !ts.isNamedExports(clause)) return false
  return clause.elements.length > 0 && clause.elements.every(element => element.isTypeOnly)
}
