// games/solomon/rooms/pack-rows.test.ts
//
// The member texts every pack ships, read from the packs' own `*.rows.ts`
// sources as text (a rooms spec may not import a pack, which sits above it).
// Each exported array of string literals is read element by element, with
// where each element stands in its file, so an authoring run can write a
// re-proven text back in its place. Template literals with a `${}` inside
// are not texts a pack may ship and are refused.

import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as ts from 'typescript'

const PACKS = join(dirname(fileURLToPath(import.meta.url)), '..', 'packs')
const ROWS_FILE = /\.rows\.ts$/

export interface PackRow {
  /** The pack's folder name. */
  readonly pack: string
  readonly file: string
  /** The array the text stands in, and its place there. */
  readonly array: string
  readonly index: number
  readonly text: string
  /** Where the literal starts and ends in its file's source. */
  readonly start: number
  readonly end: number
}

/** Every text in every exported array of one rows source. */
export function rowsOfSource(pack: string, file: string, source: string): PackRow[] {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.ES2022, true)
  const rows: PackRow[] = []
  for (const statement of tree.statements) {
    if (!ts.isVariableStatement(statement)) continue
    if (!statement.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.ExportKeyword)) continue
    for (const declaration of statement.declarationList.declarations) {
      let value = declaration.initializer
      while (value && (ts.isAsExpression(value) || ts.isParenthesizedExpression(value) || ts.isSatisfiesExpression(value))) value = value.expression
      if (!value || !ts.isArrayLiteralExpression(value)) continue
      const array = declaration.name.getText(tree)
      value.elements.forEach((element, index) => {
        if (!ts.isStringLiteral(element) && !ts.isNoSubstitutionTemplateLiteral(element)) {
          throw new Error(`${file}: ${array}[${index}] is not a plain string literal`)
        }
        rows.push({ pack, file, array, index, text: element.text, start: element.getStart(tree), end: element.getEnd() })
      })
    }
  }
  return rows
}

/** Every pack's rows source files, by pack. */
export function packRowFiles(): { pack: string; file: string }[] {
  const files: { pack: string; file: string }[] = []
  for (const pack of readdirSync(PACKS).sort()) {
    const folder = join(PACKS, pack)
    if (!statSync(folder).isDirectory()) continue
    for (const name of readdirSync(folder).sort()) if (ROWS_FILE.test(name)) files.push({ pack, file: join(folder, name) })
  }
  return files
}

/** Every text every pack ships. */
export function packRows(): PackRow[] {
  return packRowFiles().flatMap(({ pack, file }) => rowsOfSource(pack, file, readFileSync(file, 'utf8')))
}

/** A text as a single-quoted literal, the way the packs write them. */
export function literalOf(text: string): string {
  return `'${JSON.stringify(text).slice(1, -1).replace(/\\"/g, '"').replace(/'/g, "\\'")}'`
}

/** A source with some of its texts replaced, each by its place. */
export function replaceRows(source: string, replacements: readonly { row: PackRow; text: string }[]): string {
  let out = source
  for (const { row, text } of [...replacements].sort((a, b) => b.row.start - a.row.start)) {
    out = out.slice(0, row.start) + literalOf(text) + out.slice(row.end)
  }
  return out
}

/** Write re-proven texts back into their packs' sources (an authoring run only). */
export function writeRows(replacements: readonly { row: PackRow; text: string }[]): void {
  const byFile = new Map<string, { row: PackRow; text: string }[]>()
  for (const replacement of replacements) {
    const list = byFile.get(replacement.row.file) ?? []
    list.push(replacement)
    byFile.set(replacement.row.file, list)
  }
  for (const [file, list] of byFile) writeFileSync(file, replaceRows(readFileSync(file, 'utf8'), list))
}
