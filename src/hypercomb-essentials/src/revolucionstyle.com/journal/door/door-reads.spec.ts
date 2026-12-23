// revolucionstyle.com/journal/door/door-reads.spec.ts
//
// The one question every writer of the journal asks before it writes (W3-10):
// does this shell only read. It is light, so the kit's settings, the cigar
// catalog, the cigar chooser and the scene's seams can ask it without
// bringing the door's standing (the root, the mount, the lights) with them;
// and the standing calls a shell a door exactly where this says it reads
// only. The presses themselves are proved in door-standing.spec.ts.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { afterEach, describe, expect, it } from 'vitest'
import { JOURNAL_VIEW } from '../../decor/kit/decor.js'
import { JOURNAL_SENDING_PRESSES, JOURNAL_WRITING_PRESSES, journalDoorRefuses, journalReadsOnly, journalStartedReadOnly, journalVisitorsDesk } from './door-reads.js'
import { journalDoorStanding } from './door-standing.js'

const here = dirname(fileURLToPath(import.meta.url))

/** Every module a file names: static imports, re-exports and `import()`, types included. */
function importsOf(file: string): string[] {
  const source = ts.createSourceFile(file, readFileSync(join(here, file), 'utf8'), ts.ScriptTarget.ES2022, true)
  const out: string[] = []
  const visit = (node: ts.Node): void => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) out.push(node.moduleSpecifier.text)
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isStringLiteral(node.arguments[0])) out.push(node.arguments[0].text)
    ts.forEachChild(node, visit)
  }
  visit(source)
  return out
}

afterEach(() => {
  delete document.documentElement.dataset['hypercombMode']
  ;(globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ = undefined
})

describe('does this shell only read', () => {
  it('brings nothing but the visitor mark\'s reader: no bus, no index, no kit, no standing', () => {
    expect(importsOf('door-reads.ts')).toEqual(['../../../sharing/behavior-enablement.js'])
  })

  it('reads the two marks a door carries, and nothing else', () => {
    expect(journalReadsOnly()).toBe(false)
    expect(journalStartedReadOnly()).toBe(false)
    ;(globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ = true
    expect(journalStartedReadOnly()).toBe(true)
    expect(journalReadsOnly()).toBe(true)
    ;(globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ = undefined
    document.documentElement.dataset['hypercombMode'] = 'visitor'
    expect(journalReadsOnly()).toBe(true)
  })

  it('a shell started read-only refuses every writing press', () => {
    for (const press of JOURNAL_WRITING_PRESSES) expect(journalDoorRefuses(press, { visitor: () => false, readOnly: () => true }), press).toBe(true)
  })

  it('a visitor\'s desk is theirs for the visit: only a press that sends is refused (D-44)', () => {
    for (const readOnly of [true, false]) {
      const deps = { visitor: () => true, readOnly: () => readOnly }
      expect(journalVisitorsDesk(deps)).toBe(true)
      for (const press of JOURNAL_WRITING_PRESSES) {
        expect(journalDoorRefuses(press, deps), press).toBe((JOURNAL_SENDING_PRESSES as readonly string[]).includes(press))
      }
    }
    expect([...JOURNAL_SENDING_PRESSES]).toEqual(['post'])
    expect(journalVisitorsDesk({ visitor: () => false, readOnly: () => true })).toBe(false)
    expect(journalVisitorsDesk({ visitor: () => { throw new Error('unread') } })).toBe(false)
  })

  it('the standing calls a shell a door exactly where it reads only', () => {
    const marks = [
      { visitor: () => false, readOnly: () => false },
      { visitor: () => true, readOnly: () => false },
      { visitor: () => false, readOnly: () => true },
      { visitor: () => true, readOnly: () => true },
    ]
    for (const deps of marks) {
      const standing = journalDoorStanding(['cigar-journal'], { ...deps, mount: () => null, viewOf: () => JOURNAL_VIEW, dormant: () => false })
      expect(standing.door).toBe(journalReadsOnly(deps))
    }
  })
})
