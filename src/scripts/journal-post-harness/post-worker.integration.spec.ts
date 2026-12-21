// @vitest-environment node
// scripts/journal-post-harness/post-worker.integration.spec.ts
//
// THE PHONE POST PAGE AGAINST THE REAL CLOUDFLARE HOST (W1-09). Every other
// spec of the page stands in for the host. This one runs the journal's post
// bee and its page, unchanged, over real HTTP against
// hypercomb-relay/blossom-worker/worker.js, the worker's own code, served on
// loopback by the journal fixtures (scripts/journal-fixtures/lib/worker-host.ts:
// in-memory R2 and KV, its fetch fenced to loopback, and its one package,
// `@noble/curves/secp256k1`, found the way the fixtures find it, installing
// nothing; documentation/journal-guest-branch-review.md, section 2).
//
// A leader opens their journal for posts with the hive's own flow (the
// opening record, the journal's form, the signed index write the host proves
// the pool from); a phone takes the code and posts a smoke in words through
// the page; a second phone posts the same cigar spelled another way; the
// first phone reads the room back; the leader closes the room and the host's
// refusal is said in the page's words. What a brought-home post would be is
// checked by the row contract (CT4) on the member the host kept.
//
// Stood in for, and why: the leader's signer and store (IoC, as the recipe
// integration spec does), the leader's own record and nonce store, the
// leader's page check (no visitor shell is built here), and the DOM, which is
// a jsdom window lent to Node's globals for the page.
//
// Run from src/:  npx vitest run scripts/journal-post-harness/post-worker.integration.spec.ts

import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { JSDOM } from 'jsdom'
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure'
import { EffectBus, POST_SHELL_MARK_CONTENT, POST_SHELL_MARK_NAME } from '@hypercomb/core'
import { REPO_TMP } from '../journal-fixtures/lib/paths.js'
import { startWorker, type WorkerHost } from '../journal-fixtures/lib/worker-host.js'

// ── a DOM for the page, in Node ─────────────────────────────────────────────

const dom = new JSDOM('<!doctype html><html lang="en"><head></head><body></body></html>', { pretendToBeVisual: true, url: 'http://localhost/' })
const lent = globalThis as Record<string, unknown>
for (const name of ['document', 'HTMLElement', 'HTMLLabelElement', 'HTMLInputElement', 'HTMLTextAreaElement', 'HTMLButtonElement', 'Element', 'Node', 'Event', 'MouseEvent', 'KeyboardEvent']) {
  lent[name] = (dom.window as unknown as Record<string, unknown>)[name]
}
lent['window'] ??= globalThis

// ── actors: the leader's signer and store, one at a time ────────────────────

const sha = async (bytes: Uint8Array): Promise<string> =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes.slice().buffer as ArrayBuffer)), b => b.toString(16).padStart(2, '0')).join('')
interface Actor { readonly secret: Uint8Array; readonly pubkey: string; readonly heap: Map<string, Uint8Array> }
const actor = (): Actor => { const secret = generateSecretKey(); return { secret, pubkey: getPublicKey(secret), heap: new Map() } }
const LEADER = actor()
const PUBLISHER = actor()
let current: Actor | null = null
let hostSync: unknown = null
;(globalThis as { ioc?: unknown }).ioc = {
  register: () => undefined,
  whenReady: () => undefined,
  get: (key: string): unknown => {
    const who = current
    if (key === '@diamondcoreprocessor.com/NostrSigner') {
      return who ? {
        getPublicKeyHex: async () => who.pubkey,
        knownPublicKeyHex: async () => who.pubkey,
        signEvent: async (evt: { kind: number; created_at: number; tags: string[][]; content: string }) => finalizeEvent(evt, who.secret) as unknown as Record<string, unknown>,
      } : undefined
    }
    if (key === '@hypercomb.social/Store') {
      if (!who) return undefined
      const blobOf = (sig: string): Blob | null => { const bytes = who.heap.get(sig); return bytes ? new Blob([bytes.slice()]) : null }
      return {
        putResource: async (blob: Blob): Promise<string> => { const bytes = new Uint8Array(await blob.arrayBuffer()); const sig = await sha(bytes); who.heap.set(sig, bytes); return sig },
        getResourceLocal: async (sig: string) => blobOf(sig),
        getResource: async (sig: string) => blobOf(sig),
      }
    }
    if (key === '@diamondcoreprocessor.com/HostSyncService') return hostSync
    return undefined
  },
}
const as = async <T>(who: Actor, run: () => Promise<T>): Promise<T> => { current = who; try { return await run() } finally { current = null } }

// ── the modules, after the IoC and the DOM are in place ─────────────────────

type Modules = {
  entries: typeof import('../../hypercomb-essentials/src/pools/open-entries.js')
  flows: typeof import('../../hypercomb-essentials/src/pools/open-entries-flows.js')
  form: typeof import('../../hypercomb-essentials/src/revolucionstyle.com/journal/offer/journal-form.js')
  row: typeof import('../../hypercomb-essentials/src/revolucionstyle.com/journal/entry/journal-row.js')
  post: typeof import('../../hypercomb-essentials/src/revolucionstyle.com/journal/post/journal-post-entry.js')
  drone: typeof import('../../hypercomb-essentials/src/revolucionstyle.com/journal/post/journal-post.drone.js')
}
let m: Modules
let worker: WorkerHost
let WORKER = ''
const scratchDir = join(REPO_TMP, 'W1-09', `fixtures-${process.pid}`)
const before = process.env['JOURNAL_FIXTURES_TMP']

beforeAll(async () => {
  // The fixtures' scratch (the worker's bundle) under this package's own scratch, left nowhere else.
  rmSync(scratchDir, { recursive: true, force: true })
  mkdirSync(scratchDir, { recursive: true })
  process.env['JOURNAL_FIXTURES_TMP'] = scratchDir
  worker = await startWorker({ port: 0, publisher: PUBLISHER.pubkey, friends: [LEADER.pubkey] })
  WORKER = worker.zone
  hostSync = (await import('../../hypercomb-essentials/src/sharing/host-sync.service.js')).hostSyncService
  m = {
    entries: await import('../../hypercomb-essentials/src/pools/open-entries.js'),
    flows: await import('../../hypercomb-essentials/src/pools/open-entries-flows.js'),
    form: await import('../../hypercomb-essentials/src/revolucionstyle.com/journal/offer/journal-form.js'),
    row: await import('../../hypercomb-essentials/src/revolucionstyle.com/journal/entry/journal-row.js'),
    post: await import('../../hypercomb-essentials/src/revolucionstyle.com/journal/post/journal-post-entry.js'),
    drone: await import('../../hypercomb-essentials/src/revolucionstyle.com/journal/post/journal-post.drone.js'),
  }
}, 60_000)

afterAll(async () => {
  await worker?.stop()
  if (before === undefined) delete process.env['JOURNAL_FIXTURES_TMP']
  else process.env['JOURNAL_FIXTURES_TMP'] = before
  rmSync(scratchDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  dom.window.close()
})

// ── the page, as a phone uses it ────────────────────────────────────────────

const page = (): HTMLElement | null => document.querySelector('.hc-jpost')
const text = (selector: string): string => page()?.querySelector(selector)?.textContent ?? ''
const waitFor = async (check: () => boolean, what: string, ms = 15_000): Promise<void> => {
  const end = Date.now() + ms
  while (!check()) {
    if (Date.now() > end) throw new Error(`waited ${ms} ms for ${what}; the page says: ${text('.hc-jpost-state')} / ${text('.hc-jpost-said')}`)
    await new Promise(resolve => setTimeout(resolve, 25))
  }
}
const type = (field: HTMLInputElement | HTMLTextAreaElement, value: string): void => {
  field.value = value
  field.dispatchEvent(new dom.window.Event('input'))
}
const putOn = (key: string): void => {
  page()!.querySelector<HTMLButtonElement>(`.hc-parts-offer[data-part="${key}"]`)!.click()
  page()!.querySelector<HTMLButtonElement>('.hc-parts-add')!.click()
}
/** The stamp the smoke is posted with (stamp-page.ts): the page has no post button of its own. */
const stampPress = (): HTMLButtonElement => page()!.querySelector<HTMLButtonElement>('.hc-jstamp-press')!
/** Post: the stamp pressed with its card up (the first press turns it up), as journal-post.drone.spec.ts does. */
const postNow = (): void => {
  if (stampPress().getAttribute('aria-expanded') !== 'true') stampPress().click()
  stampPress().click()
}

describe('a phone posts a smoke to a room on the real worker', () => {
  it('posts in words through the page, reads the room back, and is refused in its own words once the room closes', async () => {
    // THE LEADER opens the journal for posts: the default form, kept in their hive and sent to the host.
    const made = await m.form.defaultJournalForm()
    expect(made.ok).toBe(true)
    if (!made.ok) return
    LEADER.heap.set(made.sig, made.bytes)
    const records: Parameters<typeof m.flows.openedRecordBytes>[0][number][] = []
    const nonces = new Map<string, string>()
    const visitorPage = `<!doctype html><meta name="${POST_SHELL_MARK_NAME}" content="${POST_SHELL_MARK_CONTENT}">`
      + `<script id="hc-install" type="application/json">${JSON.stringify({ text: `${'e'.repeat(64)}\n` })}</script>`
    const deps = {
      records: { read: async () => [...records], write: async (pools: readonly (typeof records)[number][]) => { records.splice(0, records.length, ...pools); return true } },
      nonces: { get: (pool: string) => nonces.get(pool) ?? '', set: (pool: string, nonce: string) => { nonces.set(pool, nonce); return true }, drop: (pool: string) => { nonces.delete(pool) } },
      page: async () => ({ status: 200, html: visitorPage }),
      postBee: async () => 'has' as const,
      sleep: (ms: number) => new Promise<void>(resolve => setTimeout(resolve, Math.min(ms, 200))),
    }
    const opened = await as(LEADER, () => m.flows.openEntryPool({ host: WORKER, page: WORKER, title: 'Friday at the lounge', meaning: 'journal:entry', template: made.sig }, deps))
    expect(opened.ok, `the room opens: ${JSON.stringify(opened)}`).toBe(true)
    if (!opened.ok) return
    const code = m.entries.entryCodeOf(opened.link)!
    const { pool, until } = opened.pool

    // THE PHONE: the bee, woken by the code, on a published visitor page at the host's origin.
    const drone = new m.drone.JournalPostDrone({ origin: () => worker.origin, visitor: () => true, mount: () => document.body })
    await drone.pulse('')
    EffectBus.emit('entries:code', code)
    await waitFor(() => text('.hc-jpost-state') === 'This one is open. Add your smoke below.', 'the room to open')
    expect(text('.hc-jpost-title')).toBe('Friday at the lounge')
    expect(page()!.textContent).toContain('Nothing has been posted tonight yet. Yours can be the first.')

    putOn('name'); putOn('cigar'); putOn('aspect:moment'); putOn('lines'); putOn('ratings')
    const root = page()!
    type(root.querySelector<HTMLInputElement>('[data-part="name"] input')!, 'Ana')
    type(root.querySelector<HTMLInputElement>('input[data-cigar="brand"]')!, 'Padrón')
    type(root.querySelector<HTMLInputElement>('input[data-cigar="vitola"]')!, 'Petit Corona')
    // The moment's words are behind "Write your own".
    root.querySelector<HTMLButtonElement>('.hc-jpost-part[data-part="aspect:moment"] .hc-jpost-write')!.click()
    type(root.querySelector<HTMLInputElement>('input[data-aspect="moment"]')!, 'Evening, Patio')
    type(root.querySelector<HTMLTextAreaElement>('textarea')!, 'Cedar first, then cocoa.\nAn even burn.')
    root.querySelector<HTMLButtonElement>('[data-rating="overall"][data-mark="5"]')!.click()
    postNow()
    const host = new URL(worker.origin).host
    await waitFor(() => text('.hc-jpost-said') === `Posted to Friday at the lounge at ${host}.`, 'the post to land')
    await waitFor(() => text('.hc-jpost-card-yours') === 'Yours', 'the post to be read back as yours')

    // THE HOST KEPT IT, as any reader reads it, and it is the row the leader's hive brings home (CT4).
    const address = await m.entries.entryPoolAddress(code.record, code.nonce)
    const path = { page: WORKER, address, by: LEADER.pubkey, until }
    const read = await m.entries.readEntryPool(path, pool)
    expect(read.state).toBe('open')
    const mine = read.rows.find(row => row.label === 'Ana')!
    expect(mine.title).toBe('Padrón Petit Corona')
    const row = await m.row.journalRowOfPost({ title: mine.title, content: mine.content })
    expect(row.ok, JSON.stringify(row)).toBe(true)

    // A SECOND PHONE posts the same cigar, spelled its own way, with its own key.
    const second = await m.post.journalPostEntry(made.form, { name: 'Ben', cigar: { brand: 'PADRÓN', vitola: 'petit-corona' }, aspects: { moment: 'evening, Rooftop' } }, {
      when: Math.floor(Date.now() / 1000), salt: 'b'.repeat(32),
    })
    expect(second.ok).toBe(true)
    if (!second.ok) return
    const listing = await m.entries.readEntryListing(path)
    const posted = await m.flows.postEntryMember({
      path, pool, secretKey: generateSecretKey(), offset: m.entries.hostOffsetOf(listing, Date.now()),
      entry: { page: m.entries.newEntryPage(), name: second.name, title: second.title, content: second.content },
    })
    expect(posted, JSON.stringify(posted)).toMatchObject({ ok: true, held: false })

    // THE FIRST PHONE changes its smoke: the page reads the room again and finds the other one of the same cigar.
    type(root.querySelector<HTMLTextAreaElement>('textarea')!, 'Cedar first, then cocoa.\nAn even burn, a long finish.')
    postNow()
    await waitFor(() => text('.hc-jpost-said') === `Your change is posted to Friday at the lounge at ${host}.`, 'the change to land')
    const sections = (): HTMLElement[] => [...page()!.querySelectorAll<HTMLElement>('.hc-jpost-section')]
    await waitFor(() => sections()[0]!.querySelectorAll('.hc-jpost-card').length === 2, 'two posts tonight')
    await waitFor(() => [...sections()[1]!.querySelectorAll('.hc-jpost-card-by')].map(by => by.textContent).join() === 'by Ben', 'the same cigar')
    expect([...sections()[2]!.querySelectorAll('.hc-jpost-token')].map(tag => tag.textContent)).toEqual(['Evening (2)', 'Patio (1)', 'Rooftop (1)'])

    // THE LEADER CLOSES THE ROOM: the next press is refused by the host, said in the page's words.
    const closed = await as(LEADER, () => m.flows.closeEntryPool({ pool, record: code.record, host: WORKER, page: WORKER, until }, deps))
    expect(closed).toEqual({ ok: true, proved: true })
    type(root.querySelector<HTMLTextAreaElement>('textarea')!, 'One more line.')
    postNow()
    await waitFor(() => text('.hc-jpost-said') === 'This one is closed, so your smoke was not posted.', 'the host\'s refusal')
    await waitFor(() => text('.hc-jpost-state') === 'This one is closed. Here is what was posted.', 'the closed room')
    expect(worker.refused, 'the worker reached nothing beyond loopback').toEqual([])
    drone.markDisposed()
  }, 90_000)
})
