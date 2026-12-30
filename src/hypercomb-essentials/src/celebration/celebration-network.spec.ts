// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure'
import { decrypt, getConversationKey } from 'nostr-tools/nip44'
import { SignatureService, register } from '@hypercomb/core'
import { openWaiting } from '../pools/waiting-seal.js'
import { JournalPages } from '../revolucionstyle.com/decor/scene/pages/journal-pages.js'
import { forgetStanding } from '../revolucionstyle.com/decor/scene/pages/pages-keep.js'
import { makeCelebration, makeCelebrationPage, type CelebrationPage, type CelebrationTemplate } from './celebration-document.js'
import { CELEBRATION_WAITING } from './celebration-waiting.js'
import { LIFE_LISTING_MEANING, celebrationKind } from './celebration-kinds.js'
import { celebrationList } from './celebration-list.js'

const KEY = 'c'.repeat(64)
const at = vi.hoisted(() => ({ roots: {} as Record<string, string>, atoms: new Map<string, Uint8Array>(), listed: [] as unknown[], asked: [] as string[][] }))
vi.mock('../sharing/hive-pointer.js', async original => ({
  ...await original<typeof import('../sharing/hive-pointer.js')>(),
  fetchHiveIndex: async () => ({ ok: true, manifest: { roots: at.roots } }),
}))
vi.mock('../pools/open-entries.js', async original => ({
  ...await original<typeof import('../pools/open-entries.js')>(),
  readEntryListing: async () => ({ reached: true, state: sent.state }), hostOffsetOf: () => 0,
  readEntryAtom: async (_origin: string, sig: string) => at.atoms.get(sig) ?? null,
}))
vi.mock('./celebration-pool.js', async original => ({
  ...await original<typeof import('./celebration-pool.js')>(),
  celebrationDoor: () => '', celebrationOwnHost: async () => 'memorial.example',
  readSharedPages: async (_doc: unknown, _forms: unknown, hosts: string[]) => { at.asked.push(hosts); return at.listed },
}))
const sent = vi.hoisted(() => ({ entries: [] as { content: string }[], keys: [] as Uint8Array[], desk: null as unknown, state: 'open' }))
vi.mock('../pools/waiting-read.js', () => ({ readWaitingDesk: async () => ({ found: sent.desk, manifest: null }) }))
vi.mock('../pools/open-entries-flows.js', async original => ({
  ...await original<typeof import('../pools/open-entries-flows.js')>(),
  postEntryMember: async (o: { entry: { content: string }; secretKey: Uint8Array }) => { sent.entries.push(o.entry); sent.keys.push(o.secretKey); return { ok: true } },
}))
const published = vi.hoisted(() => ({ calls: 0 }))
vi.mock('./celebration-waiting.js', async original => ({
  ...await original<typeof import('./celebration-waiting.js')>(),
  publishWaitingPage: async () => { published.calls++; return { ok: true } },
}))

import { askToJoin, listingHost, namedIn, readJoin, readNetwork, type NetworkRow } from './celebration-network.js'
import { networkRoom, networkWaiting } from './celebration-network-room.js'

const NETWORK = { id: 'a'.repeat(32) }
const utf8 = new TextEncoder()
const settle = async (): Promise<void> => { for (let i = 0; i < 8; i++) await new Promise(done => setTimeout(done, 0)) }
const put = async (bytes: Uint8Array): Promise<string> => {
  const sig = await SignatureService.sign(bytes.slice().buffer)
  at.atoms.set(sig, bytes)
  return sig
}
const json = (value: unknown): Uint8Array => utf8.encode(JSON.stringify(value))

let forms: CelebrationTemplate[]
beforeEach(async () => {
  at.roots = {}; at.atoms.clear(); at.listed = []; at.asked = []; published.calls = 0
  forms = (await celebrationKind('network')).templates.map(one => one.template)
})
afterEach(() => { vi.unstubAllGlobals(); document.body.replaceChildren() })

const listing = (address: string, person = 'Ada Marsh', of = NETWORK.id, when = 1_800_000_000): CelebrationPage =>
  ({ of, meaning: LIFE_LISTING_MEANING, values: { person, words: 'A gardener.', address }, when, salt: 'b'.repeat(16) })

/** A tile published at `lineage`, holding a celebration. */
async function publishes(lineage: string, title: string, id: string): Promise<void> {
  const doc = await makeCelebration({ id, title, words: 'Hers.', templates: (await celebrationKind()).templates.map(one => one.sig) })
  if (!doc.ok) throw new Error('fixture')
  await put(doc.bytes)
  at.roots[lineage] = await put(json({ name: lineage, celebration: [await put(json({ resource: doc.sig }))] }))
}
const ledger = (sites: { host: string; lineage: string }[]): void => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ sites: sites.map(site => ({ ...site, publishers: [{ pubkey: KEY }] })) })))
}

describe('who is on a network', () => {
  it('is every celebration its host publishes, and every host approved, by name; never itself or a page of another kind', async () => {
    await publishes('rose', 'Rose Bell', '1'.repeat(32))
    await publishes('memorial', 'The network', NETWORK.id)
    at.roots['shop'] = await put(json({ name: 'shop' }))
    ledger([{ host: 'rose.example', lineage: 'rose' }, { host: 'memorial.example', lineage: 'memorial' }, { host: 'shop.example', lineage: 'shop' }])
    at.listed = [{ sig: '2'.repeat(64), page: listing('ada.example') }, { sig: '3'.repeat(64), page: listing('rose.example', 'Not Rose') }, { sig: '4'.repeat(64), page: listing('localhost') }]
    const { rows, missing } = await readNetwork(NETWORK, forms)
    expect(missing).toBe(false)
    expect(rows.map(row => [row.title, row.host, row.listed])).toEqual([['Ada Marsh', 'ada.example', true], ['Rose Bell', 'rose.example', false]])
    // Another host's approvals are its own: only this network's is asked.
    expect(at.asked).toEqual([['memorial.example']])
  })

  it('says when its host did not answer, and still shows what was approved', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('down') }))
    at.listed = [{ sig: '2'.repeat(64), page: listing('ada.example') }]
    expect(await readNetwork(NETWORK, forms)).toMatchObject({ missing: true, rows: [{ title: 'Ada Marsh' }] })
  })

  it('is found by part of a name, in any case and without its accents', () => {
    const row = (title: string): NetworkRow => ({ sig: title, title, says: '', when: 0, host: 'x.example', listed: false })
    const rows = [row('Rose Bell'), row('Rose Marsh'), row('José Núñez')]
    const named = (typed: string): string[] => namedIn(typed, rows).map(one => one.title)
    expect(named('I am here for rose')).toEqual(['Rose Bell', 'Rose Marsh'])
    expect(named('Rose Bell')).toEqual(['Rose Bell'])
    expect(named('nunez')).toEqual(['José Núñez'])
    expect(named('how does this work?')).toEqual([])
  })

  it('takes only an address anybody can look up', () => {
    expect(listingHost({ address: 'ada.example' })).toBe('ada.example')
    for (const address of ['localhost', '10.0.0.1', '', undefined, 'nothing']) expect(listingHost({ address })).toBe('')
  })
})

describe('a request to be listed', () => {
  const secret = generateSecretKey(), key = getPublicKey(secret)
  const asks = async (page: CelebrationPage, kind = 27_237): Promise<string> => {
    const made = await makeCelebrationPage(page)
    if (!made.ok) throw new Error('fixture')
    return JSON.stringify({ 'celebration:join': 1, event: finalizeEvent({ kind, created_at: 1_800_000_000, tags: [], content: new TextDecoder().decode(made.bytes) }, secret) })
  }

  it('is read only when it is signed, as it was signed, for this network', async () => {
    const said = await asks(listing('ada.example'))
    expect(await readJoin(said, NETWORK, forms)).toMatchObject({ host: 'ada.example', key })
    expect(await readJoin(said.replace('ada.example', 'eve.example'), NETWORK, forms), 'changed on the way').toBeNull()
    expect(await readJoin(said, { id: 'd'.repeat(32) }, forms), 'for another network').toBeNull()
    expect(await readJoin(await asks(listing('ada.example'), 27_236), NETWORK, forms), 'signed as something else').toBeNull()
    expect(await readJoin(await asks(listing('localhost')), NETWORK, forms)).toBeNull()
    const made = await makeCelebrationPage(listing('ada.example'))
    if (made.ok) expect(await readJoin(new TextDecoder().decode(made.bytes), NETWORK, forms), 'signed by nobody').toBeNull()
    for (const text of ['', 'null', '{"celebration:join":1}']) expect(await readJoin(text, NETWORK, forms)).toBeNull()
  })

  it('goes from a hive that signs to the network it names, where only its keeper opens it', async () => {
    const life = '1'.repeat(32), keeper = generateSecretKey()
    await publishes('rose', 'Rose Bell', life)
    const doc = await makeCelebration({ id: NETWORK.id, title: 'The network', words: '', templates: (await celebrationKind('network')).templates.map(one => one.sig) })
    if (!doc.ok) throw new Error('fixture')
    await put(doc.bytes)
    at.roots['memorial'] = await put(json({ name: 'memorial', celebration: [await put(json({ resource: doc.sig }))] }))
    ledger([{ host: 'rose.example', lineage: 'rose' }, { host: 'memorial.example', lineage: 'memorial' }])
    sent.entries = []; sent.keys = []; sent.state = 'open'
    sent.desk = { path: { page: 'https://memorial.example/' }, pool: {}, desk: { sealTo: [getPublicKey(keeper)] }, nonce: 'n' }
    const about = { id: life, title: 'Rose Bell', words: '記'.repeat(900) }
    const ask = (typed: string, address: string, one = about) => askToJoin(typed, address, one).then(done => done.came)

    expect(await ask('memorial.example', 'https://rose.example/'), 'no key').toBe('key')
    register('@diamondcoreprocessor.com/NostrSigner', { signEvent: async (event: object) => finalizeEvent(event as never, secret) })
    expect(await ask('memorial.example', 'https://rose.example/', { ...about, id: '9'.repeat(32) }), 'another stands there').toBe('first')
    expect(await ask('rose.example', 'https://rose.example/'), 'a celebration, not a network').toBe('none')
    expect(await ask('not a host', 'https://rose.example/')).toBe('bad')
    sent.state = 'closed'
    expect(await ask('memorial.example', 'https://rose.example/')).toBe('closed')
    expect(sent.entries).toEqual([])

    sent.state = 'open'
    expect(await ask('https://memorial.example/', 'https://rose.example/')).toBe('sent')
    const { content } = sent.entries[0]!
    expect(content).not.toContain('rose.example')
    expect(utf8.encode(content).length, 'within what a host keeps for a stranger').toBeLessThan(4096)
    const opened = await openWaiting(CELEBRATION_WAITING, content, 0, async payload => decrypt(payload, getConversationKey(keeper, getPublicKey(sent.keys[0]!))))
    expect(await readJoin(opened!, NETWORK, forms)).toMatchObject({ host: 'rose.example', key, page: { values: { person: 'Rose Bell', words: '記'.repeat(400) } } })
  })

  it('is listed only when the domain says the key is its own', async () => {
    const said = (await readJoin(await asks(listing('ada.example')), NETWORK, forms))!
    const follow = vi.fn(async () => undefined)
    const says = async (vouches: 'theirs' | 'not' | 'unreached') => {
      const waiting = networkWaiting({ place: {} as never, templates: forms, title: '', locale: 'en', share: (async () => undefined) as never, cannot: () => '', vouches: async () => vouches, follow })
      return waiting.publish({ title: '', words: '', when: 0, marks: null, one: { said } as never })
    }
    expect(await says('not')).toMatchObject({ ok: false })
    expect(await says('unreached')).toMatchObject({ ok: false })
    expect(published.calls).toBe(0)
    expect(await says('theirs')).toEqual({ ok: true })
    expect(published.calls).toBe(1)
    expect(follow).toHaveBeenCalledExactlyOnceWith('ada.example')
  })
})

describe('the network as the app', () => {
  const rows: NetworkRow[] = [
    { sig: '1'.repeat(64), title: 'Ada Marsh', says: 'A gardener.', when: 0, host: 'ada.example', listed: true },
    { sig: '2'.repeat(64), title: 'Rose Bell', says: '', when: 0, host: 'rose.example', listed: false },
  ]
  let pages: JournalPages | null = null
  const open = vi.fn(), off = vi.fn(async () => true)
  const mount = async (reads = true): Promise<void> => {
    const host = document.createElement('div')
    document.body.append(host)
    pages = new JournalPages(networkRoom({
      host, reads, locale: 'en', open, read: async () => ({ rows, missing: false }),
      index: celebrationList({
        about: sig => ({ kind: '', says: rows.find(one => one.sig === sig)?.says ?? '' }), open: sig => open(rows.find(one => one.sig === sig)),
        ...(reads ? {} : { off: sig => rows.find(one => one.sig === sig)?.listed ? { label: 'Take off', ask: 'Sure?', act: off } : null }),
        pictureSrc: async () => '', words: { none: '', busy: 'One moment', unreached: '', shared: '', untitled: '' },
      }),
    }))
    await settle()
  }
  const press = async (label: string): Promise<void> => {
    const found = [...document.querySelectorAll('button')].find(one => one.textContent === label)
    if (!found) throw new Error(`no ${label}`)
    found.click()
    await settle()
  }
  const text = (): string => document.body.textContent ?? ''
  const tab = async (view: string): Promise<void> => { document.querySelector<HTMLElement>(`[role="tab"][data-view="${view}"]`)!.click(); await settle() }
  beforeEach(() => { forgetStanding(); open.mockClear(); off.mockClear() })
  afterEach(() => { pages?.drop(); pages = null })

  it('leads somebody who types a name to that person\'s own page', async () => {
    await mount()
    const box = document.querySelector('textarea')!
    box.value = 'rose'
    box.form!.requestSubmit()
    await settle()
    await press('Rose Bell')
    expect(open).toHaveBeenCalledExactlyOnceWith(rows[1])
  })

  it('helps with a memory for somebody, and says what a celebration of one\'s own takes', async () => {
    await mount()
    await press('Add a memory or a message for someone')
    await press('Ada Marsh')
    expect(open).toHaveBeenCalledExactlyOnceWith(rows[0])
    await press('Add a celebration of your own')
    expect(text()).toContain('signed with their own key')
    expect(text()).toContain('Open a hive of your own')
  })

  it('has every celebration as its App, each row opening that one, and nothing to write', async () => {
    await mount()
    await press('See every celebration')
    expect([...document.querySelectorAll('.hc-cel-entry-name')].map(one => one.textContent)).toEqual(['Ada Marsh', 'Rose Bell'])
    document.querySelector<HTMLElement>('.hc-cel-list li button')!.click()
    expect(open).toHaveBeenCalledExactlyOnceWith(rows[0])
    expect(document.querySelector('.hc-cel-entry-off')).toBeNull()
    expect(document.querySelectorAll('.hc-journal-pages-strip > *')).toHaveLength(1)
  })

  it('lets its keeper take a listing off, asked twice, and only a listing', async () => {
    await mount(false)
    await tab('app')
    const offs = document.querySelectorAll<HTMLButtonElement>('.hc-cel-entry-off')
    expect(offs).toHaveLength(1)
    offs[0]!.click()
    expect(off).not.toHaveBeenCalled()
    offs[0]!.click()
    await settle()
    expect(off).toHaveBeenCalledTimes(1)
    expect(document.querySelectorAll('.hc-cel-entry-name')).toHaveLength(1)
  })
})
