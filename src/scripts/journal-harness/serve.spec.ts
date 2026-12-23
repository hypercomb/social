// @vitest-environment node
//
// scripts/journal-harness/serve.spec.ts
//
// The loopback server: what it serves, what it refuses, and the policy the
// no-eval page goes out under. It serves a small folder made for the spec
// under the ignored output, on whatever loopback port is free; the port the
// driver uses (4352) is left alone.

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { HARNESS, HOST, OUT, ROOT, assertIgnored } from './paths.js'
import { VISITOR_POLICY, serveBundle, type Served } from './serve.js'

let dir = ''
let served: Served

beforeAll(async () => {
  assertIgnored(OUT)
  mkdirSync(OUT, { recursive: true })
  dir = mkdtempSync(resolve(OUT, 'spec-serve-'))
  writeFileSync(resolve(dir, 'eval.html'), '<!doctype html><title>eval</title>')
  writeFileSync(resolve(dir, 'noeval.html'), '<!doctype html><title>noeval</title>')
  writeFileSync(resolve(dir, 'journal.eval.js'), 'window.x = 1')
  writeFileSync(resolve(dir, '.hidden'), 'no')
  mkdirSync(resolve(dir, 'deep'))
  writeFileSync(resolve(dir, 'deep', 'file.js'), 'no')
  served = await serveBundle(dir, 0)
})

afterAll(async () => {
  await served?.close()
  if (dir) rmSync(dir, { recursive: true, force: true })
})

describe('the bundle, served on loopback', () => {
  it('binds to 127.0.0.1 and says where', () => {
    expect(served.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/)
  })

  it('writes its bind address out in the call, as the doctrine ratchet reads it', () => {
    // doctrine.spec.ts ("no listener binds every interface by default") reads
    // every `.listen(port, second)` under scripts/ as text and passes only a
    // string literal there. A name, even one that holds loopback, is drift.
    const code = readFileSync(resolve(HARNESS, 'serve.ts'), 'utf8')
    const calls = [...code.matchAll(/\.listen\s*\(\s*[^,)]+\s*(?:\)|,\s*([^,)]+))/g)].map(match => (match[1] ?? '').trim())
    expect(calls).toEqual([`'${HOST}'`])
    expect(HOST).toBe('127.0.0.1')
  })

  it('serves a page and a script as what they are, never cached', async () => {
    const page = await fetch(`${served.url}/eval.html?fixture=default`)
    expect(page.status).toBe(200)
    expect(page.headers.get('content-type')).toBe('text/html; charset=utf-8')
    expect(page.headers.get('cache-control')).toBe('no-store')
    expect(await page.text()).toContain('<title>eval</title>')
    const script = await fetch(`${served.url}/journal.eval.js`)
    expect(script.headers.get('content-type')).toBe('text/javascript; charset=utf-8')
    expect(await script.text()).toBe('window.x = 1')
  })

  it('sends the no-eval page under the visitor hosts\' policy, and the eval page under none', async () => {
    const noEval = await fetch(`${served.url}/noeval.html`)
    expect(noEval.headers.get('content-security-policy')).toBe(VISITOR_POLICY)
    const plain = await fetch(`${served.url}/eval.html`)
    expect(plain.headers.get('content-security-policy')).toBeNull()
    await noEval.text()
    await plain.text()
  })

  it('refuses what is not a file of the folder itself', async () => {
    for (const path of ['/', '/missing.js', '/deep/file.js', '/.hidden', '/..%2Fpaths.ts', '/deep']) {
      const response = await fetch(`${served.url}${path}`)
      expect(response.status, path).toBe(404)
      await response.text()
    }
  })

  it('answers GET and nothing else', async () => {
    const response = await fetch(`${served.url}/eval.html`, { method: 'POST', body: 'x' })
    expect(response.status).toBe(404)
    await response.text()
  })

  it('does not move to another port when its own is taken', async () => {
    const port = Number(new URL(served.url).port)
    await expect(serveBundle(dir, port)).rejects.toThrow(/could not serve on 127\.0\.0\.1/)
  })

  it('lets go of its port when it is closed', async () => {
    const other = await serveBundle(dir, 0)
    const port = Number(new URL(other.url).port)
    await other.close()
    const again = await serveBundle(dir, port)
    expect(again.url).toBe(other.url)
    await again.close()
  })
})

describe('the visitor policy', () => {
  it('forbids evaluating a string as code', () => {
    expect(VISITOR_POLICY).not.toContain('unsafe-eval')
    expect(VISITOR_POLICY).toContain("script-src 'self' 'unsafe-inline' blob:")
  })

  it('is, word for word, the one a published host sends a visitor', () => {
    const worker = readFileSync(resolve(ROOT, 'hypercomb-relay/blossom-worker/worker.js'), 'utf8')
    // If this fails the hosts changed their policy: copy the new one into
    // serve.ts so the no-eval stills are taken under what a visitor gets.
    expect(worker.includes(VISITOR_POLICY)).toBe(true)
  })
})
