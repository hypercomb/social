// @vitest-environment node
//
// scripts/journal-harness/manifest.spec.ts
//
// A run's manifest lists every file it holds and its SHA-256, in the shape
// `sha256sum -c` reads; two runs' stills are compared by it. Tried on a folder
// made for the spec under the ignored output.

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { MANIFEST_FILE, compareStills, identical, isStill, manifestOf, readManifest, writeManifest } from './manifest.js'
import { OUT, assertIgnored } from './paths.js'

let scratch = ''

beforeAll(() => {
  assertIgnored(OUT)
  mkdirSync(OUT, { recursive: true })
  scratch = mkdtempSync(resolve(OUT, 'spec-manifest-'))
})

afterAll(() => {
  if (scratch) rmSync(scratch, { recursive: true, force: true })
})

const sha = (text: string): string => createHash('sha256').update(text).digest('hex')

function putRun(name: string, files: Record<string, string>): string {
  const dir = resolve(scratch, name)
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(resolve(dir, path, '..'), { recursive: true })
    writeFileSync(resolve(dir, path), body)
  }
  return dir
}

describe('a run\'s manifest', () => {
  it('lists every file, sorted, with forward slashes, as sha256sum writes it', () => {
    const dir = putRun('one', { 'report.json': '{}', 'written/375x812-eval.png': 'a', 'default/1440x900-noeval.png': 'b', 'default.sheet.png': 'c' })
    expect(manifestOf(dir)).toBe([
      `${sha('c')}  default.sheet.png`,
      `${sha('b')}  default/1440x900-noeval.png`,
      `${sha('{}')}  report.json`,
      `${sha('a')}  written/375x812-eval.png`,
      '',
    ].join('\n'))
  })

  it('does not list itself, and reads back as it was written', () => {
    const dir = putRun('two', { 'report.json': '{}', 'default/1440x900-eval.png': 'a' })
    writeManifest(dir)
    writeManifest(dir)
    const read = readManifest(readFileSync(resolve(dir, MANIFEST_FILE), 'utf8'))
    expect([...read.keys()]).toEqual(['default/1440x900-eval.png', 'report.json'])
    expect(read.get('default/1440x900-eval.png')).toBe(sha('a'))
  })

  it('refuses a line that is not one', () => {
    expect(() => readManifest('abc  report.json\n')).toThrow(/not a manifest line/)
  })
})

describe('two runs\' stills', () => {
  const run = (files: Record<string, string>): Map<string, string> =>
    new Map(Object.entries(files).map(([path, body]) => [path, sha(body)]))

  it('are only the PNGs inside a fixture\'s folder', () => {
    expect(isStill('default/1440x900-eval.png')).toBe(true)
    expect(isStill('default/1440x900-eval.smoke-off.png')).toBe(true)
    expect(isStill('default.sheet.png')).toBe(false)
    expect(isStill('report.json')).toBe(false)
  })

  it('are the same when every still\'s bytes are, whatever the report and sheets say', () => {
    const a = run({ 'report.json': 'then', 'default.sheet.png': 'before', 'default/x.png': '1', 'default/x.smoke-off.png': '2' })
    const b = run({ 'report.json': 'now', 'default.sheet.png': 'after', 'default/x.png': '1', 'default/x.smoke-off.png': '2' })
    const compared = compareStills(a, b)
    expect(compared.same).toEqual(['default/x.png', 'default/x.smoke-off.png'])
    expect(identical(compared)).toBe(true)
  })

  it('differ when one still\'s bytes do, or only one run holds it', () => {
    const a = run({ 'default/x.png': '1', 'default/y.png': '2' })
    const b = run({ 'default/x.png': '1!', 'default/z.png': '3' })
    expect(compareStills(a, b)).toEqual({ same: [], differ: ['default/x.png'], onlyFirst: ['default/y.png'], onlySecond: ['default/z.png'] })
    expect(identical(compareStills(a, b))).toBe(false)
    // Two runs with no stills at all have shown nothing.
    expect(identical(compareStills(new Map(), new Map()))).toBe(false)
  })
})
