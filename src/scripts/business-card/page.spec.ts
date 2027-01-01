// scripts/business-card/page.spec.ts
// @vitest-environment node
//
// The page as it behaves (documentation/business-card.md). build.spec.ts holds the page's text to what a card's
// door asks of it; here the built page is run: in a window of its own, and where a test says so mounted the way
// a hive mounts it. Each test is a fault readers found in how the page behaved, kept from coming back.
//
// CARD_PAGE=<a page.html> runs the same tests on that page instead of the one built here. A page built with an
// older card.js shows which test catches the fault it still had.

import { createHash, webcrypto } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { JSDOM, VirtualConsole, type DOMWindow } from 'jsdom'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cardPage } from './build.mjs'

type Words = Record<string, unknown>
type Row = { kind: string; id: string; card: Words }
/** What the page hands these tests: its own functions, under the names they have in card.js. */
type Handle = {
  life: AbortController
  chatPage: { keepGroups(next: Words[]): void; met(id: string, note: string): void; tell(text: string): void }
  keep(card: Words): unknown
  removeHeld(id: string): void
  checkHeld(): Promise<unknown>
  keepAddress(address: string): Promise<string>
  rowOption(row: Row, option: string): Promise<void>
  present(): Promise<void>
  importCards(file: { text(): Promise<string> }): Promise<void>
  readonly rows: Row[]
}
/** Who reads a card at its address. In the hive that is its CardReader. */
type Reader = { head(address: string): Promise<Words>; card(head: string, host: string): Promise<{ dataSig: string; text: string }>; bytes(): Promise<null> }
type Browser = { win: DOMWindow; faults: string[] }

// card.js ends by handing out `window.businessCard`. The handle for these tests goes in just before that, inside the
// page's own closure. The page's last two scripts are three.js and the 3D scene: a window here draws nothing, so the
// page is cut where they begin, and a scene that only answers stands in for them.
const ENDING = 'window.businessCard = { present', SCENE = '<script type="text/plain" id="three-src">'
const HANDLE = 'window.pageSpec = { life, chatPage, keep, removeHeld, checkHeld, keepAddress, rowOption, present, importCards, get rows() { return rows } }'
/** The scribble pad takes a mark once nothing more was drawn for this long. Read from the page, so a test never waits too short a time. */
const PAD_PAUSE = /idle = setTimeout\(\(\) => finish\(\{ points: pts \}\), (\d+)\)/
/** How much a window's store holds, in characters: little, so that a test fills it at once. */
const ROOM = 1 << 16

let page = '', padPause = 0
const windows: Browser[] = []

beforeAll(async () => {
  const other = process.env['CARD_PAGE']
  const built = other ? readFileSync(other, 'utf8') : await cardPage()
  for (const part of [ENDING, SCENE]) {
    const times = built.split(part).length - 1
    if (times !== 1) throw new Error(`the built page holds \`${part}\` ${times} times, and page.spec.ts needs it once: its handle goes in before the first, and the page is cut at the second. Look at how card.js ends and at page.shell.html, then at the top of page.spec.ts`)
  }
  const pause = PAD_PAUSE.exec(built)
  if (!pause) throw new Error(`page.spec.ts reads from card.js how long the scribble pad waits after a mark, and no longer finds ${PAD_PAUSE}. Look at scribblePad in card.js, then at PAD_PAUSE in page.spec.ts`)
  padPause = Number(pause[1])
  page = `${built.slice(0, built.indexOf(SCENE)).replace(ENDING, () => `${HANDLE}; ${ENDING}`)}</body></html>`
}, 60_000)

afterEach(() => {
  const faults = windows.flatMap(one => one.faults)
  for (const { win } of windows.splice(0)) win.close()
  expect(faults).toEqual([])   // nothing the page threw, and nothing it warned of
})

const signed = (text: string): string => createHash('sha256').update(text).digest('hex')
const wait = (ms: number): Promise<void> => new Promise(done => setTimeout(done, ms))
/** Long enough for what the page put off until the press was over: a timer of no length, a removal it watches for. */
const turn = (): Promise<void> => wait(0)
/** Something that waits until the test lets it through. */
function gate(): { opened: Promise<void>; open(): void } {
  let open = (): void => {}
  const opened = new Promise<void>(done => { open = done })
  return { opened, open }
}

/** A window with the little the page asks of a browser that jsdom has not got, its store holding `kept`. */
function browser(html: string, kept: Words, more: Words = {}): Browser {
  const faults: string[] = [], heard = new VirtualConsole()
  heard.on('jsdomError', fault => faults.push(fault.message))
  heard.on('error', (...said: unknown[]) => faults.push(said.map(String).join(' ')))
  heard.on('warn', (...said: unknown[]) => faults.push(said.map(String).join(' ')))
  const pen = { scale() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {} }   // what the scribble pad draws with
  const { window: win } = new JSDOM(html, {
    url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, storageQuota: ROOM, virtualConsole: heard,
    beforeParse(fresh) {
      for (const [key, value] of Object.entries(kept)) fresh.localStorage.setItem(key, JSON.stringify(value))
      Object.defineProperty(fresh, 'crypto', { value: webcrypto })   // a card's bytes are checked against their signature
      Object.assign(fresh.HTMLCanvasElement.prototype, { getContext: () => pen })
      Object.assign(fresh, { matchMedia: () => ({ matches: false }), startCardAnimation: async () => ({ setCard() {} }), ...more })
    },
  })
  const one = { win, faults }
  windows.push(one)
  return one
}
const loaded = (win: DOMWindow): Promise<void> => new Promise(done => win.addEventListener('load', () => done(), { once: true }))
function handleOf({ win, faults }: Browser): Handle {
  if (!win['pageSpec']) throw new Error(`the page handed these tests no handle. HANDLE in page.spec.ts names functions of card.js: is one of them gone? The page said: ${faults.join(' | ') || 'nothing'}`)
  return win['pageSpec'] as Handle
}

/** The page on its own, as a browser opens it. */
async function alone(kept: Words): Promise<{ win: DOMWindow; page: Handle }> {
  const one = browser(page, kept)
  await loaded(one.win)
  return { win: one.win, page: handleOf(one) }
}

/** The page as a hive mounts it (hypercomb-essentials/src/presentation/tiles/site-view.drone.ts): its body moved into
 *  #hc-site-view-host, and each script made again there so that it runs. `reader` is the hive's CardReader. `mount`
 *  hands back the page that is up now; `leave` is the hive taking that page away, and is over once the page has seen it.
 *
 *  This hive never comes to the tile's own card, and a mounted page waits for that before it opens a card or looks
 *  at an address by itself. So it does neither here, however slow the machine: a test does, through the handle. */
async function hive(kept: Words, reader?: Reader): Promise<{ win: DOMWindow; mount(): Handle; leave(): Promise<void> }> {
  const never = new Promise<never>(() => {})
  const parts: Words = {
    '@hypercomb.social/Lineage': { explorerSegments: () => [] },
    '@diamondcoreprocessor.com/HistoryService': { sign: () => never, currentLayerAt: () => never },
    '@hypercomb.social/Store': { getResource: () => never },
    '@diamondcoreprocessor.com/CardReader': reader,
  }
  const one = browser('<!doctype html><title>a hive</title><body></body>', kept, { ioc: { get: (key: string) => parts[key] } })
  const { win } = one, doc = win.document
  await loaded(win)
  const mount = (): Handle => {
    const host = doc.createElement('div')
    host.id = 'hc-site-view-host'
    doc.body.append(host)
    host.append(...new win.DOMParser().parseFromString(page, 'text/html').body.childNodes)
    for (const inert of host.querySelectorAll('script')) {
      const live = doc.createElement('script')
      for (const { name, value } of inert.attributes) live.setAttribute(name, value)
      live.textContent = inert.textContent
      host.append(live)
    }
    return handleOf(one)
  }
  const leave = async (): Promise<void> => {
    const { life } = handleOf(one)
    doc.getElementById('hc-site-view-host')!.remove()
    await turn()
    if (!life.signal.aborted) throw new Error('the page did not see that the hive took it away')
  }
  return { win, mount, leave }
}

/** What the window's store holds under a key. */
const stored = (win: DOMWindow, key: string): any => JSON.parse(win.localStorage.getItem(key) ?? 'null')
/** Takes up what room the window's store has left, so that its next write is refused. Removing `fill` gives the room back. */
function fill(win: DOMWindow): void {
  let filling = ''
  for (let more = ROOM; more >= 1; more >>= 1) { try { win.localStorage.setItem('fill', filling + 'x'.repeat(more)); filling += 'x'.repeat(more) } catch { /* too much: half of it next */ } }
}
/** Every toast the window shows from now on. */
function toasts(win: DOMWindow): string[] {
  const said: string[] = []
  new win.MutationObserver(records => { for (const one of records) for (const node of one.addedNodes) said.push(node.textContent ?? '') })
    .observe(win.document.querySelector('#toast')!, { childList: true })
  return said
}
/** The list as it is drawn: each row's name and the line under it. */
const rows = (win: DOMWindow): string[] => [...win.document.querySelectorAll('#list .mini[data-row] .who')].map(one => `${one.querySelector('b')!.textContent}, ${one.querySelector('small')!.textContent}`)
/** The classes the page has on the document. */
const classes = (win: DOMWindow): string[] => [...win.document.documentElement.classList].sort()

const ADA = { v: 1, n: 'Ada One', e: 'ada@ada.example' }, BEN = { v: 1, n: 'Ben Two', e: 'ben@ben.example' }, CHO = { v: 1, n: 'Cho Three', e: 'cho@cho.example' }, ZED = { v: 1, n: 'Zed Four', e: 'zed@zed.example' }
/** A store that has seen the how-to and keeps these people, or addresses not read yet, and these cards of your own. */
const keeping = (held: Words[], mine: Words[] = []): Words => ({
  'bc.howto': true,
  'bc.cards': mine.map((card, at) => ({ id: `c${at + 1}`, card, mark: null })),
  'bc.hyperdex': held.map((one, at) => ({ id: `d${at + 1}`, met: '', ...(typeof one['address'] === 'string' ? { address: one['address'], versions: [] } : { card: one }) })),
})

describe('the page, when this browser has no room left', () => {
  it('says so once, keeps what was refused when room comes back, and says so again the next time', async () => {
    const { win, page } = await alone(keeping([ADA, BEN, CHO])), said = toasts(win)
    const noRoom = (): number => said.filter(one => /no room left/.test(one)).length
    const makers = { id: 'g1', name: 'Makers', of: ['d1', 'd2'] }, note = 'At the fair, by the door'

    fill(win)
    page.chatPage.keepGroups([makers])   // a group: nothing writes its key again
    page.chatPage.met('d1', note)
    page.chatPage.met('d2', note)
    await turn()
    expect(noRoom()).toBe(1)
    expect(stored(win, 'bc.groups')).toBeNull()

    win.localStorage.removeItem('fill')
    page.keep(ZED)   // room again, and a write that fits
    expect(stored(win, 'bc.groups')).toEqual([makers])
    expect(stored(win, 'bc.hyperdex').map((one: { card: { n: string }; met: string }) => `${one.card.n}: ${one.met}`)).toEqual(['Zed Four: ', `Ada One: ${note}`, `Ben Two: ${note}`, 'Cho Three: '])
    win.document.querySelector<HTMLElement>('#chatTab')!.click()
    const opening = win.document.querySelector('#chatView [data-by="app"]')!.textContent
    expect(opening).toContain('Press one, or type what you want')
    expect(opening).not.toContain('forgets what you add')

    fill(win)
    page.chatPage.met('d3', note)
    await turn()
    expect(noRoom()).toBe(2)
  })
})

describe('a page the hive has taken away', () => {
  it('writes nothing, draws nothing and says nothing when its look at an address ends after it left', async () => {
    const answer = gate(), asked: string[] = []
    const reader: Reader = {
      head: async address => { asked.push(address); await answer.opened; const host = new URL(address).host; return { head: signed(`head of ${host}`), host, pubkey: signed(`key of ${host}`), lineage: 'card', publishedAt: 5 } },
      card: async (_head, host) => { const text = JSON.stringify({ v: 1, n: `Card of ${host}` }); return { dataSig: signed(text), text } },
      bytes: async () => null,
    }
    const addresses = ['ada', 'ben', 'cho', 'dee'].map(name => `https://${name}.example/`)
    const { win, mount, leave } = await hive(keeping([...addresses.map(address => ({ address })), ADA, BEN]), reader)

    const first = mount(), looking = first.checkHeld()   // three looks at a time: the fourth address waits for one to end
    expect(asked).toEqual(addresses.slice(0, 3))
    await leave()
    const second = mount()
    expect(second).not.toBe(first)
    second.keep(ZED)
    second.removeHeld(second.rows.find(row => row.card['n'] === 'Ben Two')!.id)
    const kept = stored(win, 'bc.hyperdex'), drawn = rows(win), said = toasts(win)
    expect(kept.map((one: { address?: string; card?: { n: string } }) => one.address ?? one.card!.n)).toEqual(['Zed Four', ...addresses, 'Ada One'])

    answer.open()
    await looking   // the looks of the page that is gone end now
    first.chatPage.tell('Said by a page that is gone.')
    await turn()
    expect(stored(win, 'bc.hyperdex')).toEqual(kept)   // Zed stays kept and Ben stays removed
    expect(rows(win)).toEqual(drawn)
    expect(said).toEqual([])
    expect(asked).toEqual(addresses.slice(0, 3))   // and it looks at nobody else
  })

  it('keeps nothing half of an upgrade that was pressed just before it left', async () => {
    const texts = [JSON.stringify({ v: 1, n: 'Ada Remote', e: 'ada@ada.example' }), JSON.stringify({ v: 1, n: 'Ada Remote', t: 'Newer', e: 'ada@ada.example' })]
    const heads = texts.map(text => signed(`head of ${text}`)), newer = gate(), asked: string[] = []
    let published = 0
    const reader: Reader = {
      head: async () => ({ head: heads[published], host: 'ada.example', pubkey: signed('key of ada.example'), lineage: 'card', publishedAt: published + 1 }),
      card: async head => { asked.push(head); const at = heads.indexOf(head); if (at) await newer.opened; return { dataSig: signed(texts[at]!), text: texts[at]! } },
      bytes: async () => null,
    }
    const { win, mount, leave } = await hive(keeping([]), reader)

    const first = mount()
    await first.keepAddress('https://ada.example/')   // kept, bytes and all
    published = 1
    await first.checkHeld()   // the page's look finds the newer card, and offers it
    const upgrading = first.rowOption(first.rows.find(row => row.card['n'] === 'Ada Remote')!, 'upgrade')
    expect(asked.at(-1)).toBe(heads[1])   // the newer card's bytes are on their way
    await leave()
    mount()
    const said = toasts(win)

    newer.open()
    await upgrading
    await turn()
    const versions: { sig: string; data: string }[] = stored(win, 'bc.hyperdex')[0].versions, bytes = stored(win, 'bc.sigs')
    expect(versions.map(one => one.sig)).toEqual([heads[0]])
    expect(versions.filter(one => !(one.data in bytes))).toEqual([])
    expect(said).toEqual([])
  })

  it('finishes nothing on its scribble pad, and the page mounted in its place keeps its own pad shut', async () => {
    const { win, mount, leave } = await hive(keeping([], [{ v: 1, n: 'Ada One', t: 'Engineer' }, { v: 1, n: 'Ada One', t: 'Poet' }]))

    void mount().present()   // two cards of your own: the pad asks which
    expect(classes(win)).toEqual(['pad-open'])
    for (const [type, x, y] of [['pointerdown', 100, 100], ['pointermove', 140, 160], ['pointermove', 180, 120], ['pointerup', 180, 120]] as const)
      win.document.querySelector('#padCanvas')!.dispatchEvent(new win.PointerEvent(type, { bubbles: true, clientX: x, clientY: y, pointerId: 1 }))
    expect(win.document.querySelector<HTMLElement>('#padHint')!.style.opacity).toBe('0')   // a mark is drawn, and the pad waits to see whether more comes
    await leave()
    expect(classes(win)).toEqual([])
    mount()
    const said = toasts(win)

    await wait(padPause + 50)   // the pause is over
    expect(classes(win)).toEqual([])
    expect(said).toEqual([])
    expect(win.document.querySelector('#pad')!.classList.contains('hidden')).toBe(true)
  })
})

describe('a page that left as its card came up', () => {
  it('does not show its scene after it is gone', async () => {
    const { win, mount, leave } = await hive(keeping([], [{ v: 1, n: 'Ada One', t: 'Engineer' }]))

    void mount().present()   // one card of your own: it opens
    await wait(5)
    expect(classes(win)).toContain('card-open')
    await leave()
    expect(classes(win)).toEqual([])

    await wait(250)   // the frame and the pause its showing waits for are over
    expect(classes(win)).toEqual([])
  })
})

describe('cards brought from a file', () => {
  it('come each to a row and groups of its own, never twice, and a card here stands for the one nearest to it', async () => {
    const engineer = { v: 1, n: 'Ada One', t: 'Engineer', e: 'ada@ada.example', p: '111' }, poet = { ...engineer, t: 'Poet' }
    const file = { text: async () => JSON.stringify({ v: 1, cards: [{ id: 'c7', card: engineer }, { id: 'c9', card: poet }], groups: [{ id: 'g1', name: 'Work', of: ['c7'] }, { id: 'g2', name: 'Verse', of: ['c9'] }] }) }
    /** A page holding `mine`, once the file was brought to it as many times: its cards, its groups, its list and what it said. */
    const brought = async (mine: Words[], times = 1): Promise<{ cards: string[]; groups: string[]; list: string[]; said: string[] }> => {
      const { win, page } = await alone(keeping([], mine)), said = toasts(win)
      for (let time = 0; time < times; time++) await page.importCards(file)
      await turn()
      return {
        cards: stored(win, 'bc.cards').map((one: { id: string; card: { t: string; p: string } }) => `${one.id}: ${one.card.t}, ${one.card.p}`),
        groups: stored(win, 'bc.groups').map((one: { name: string; of: string[] }) => `${one.name}: ${one.of}`),
        list: rows(win), said,
      }
    }

    // two cards with one name and email, and the same file again
    expect(await brought([], 2)).toEqual({
      cards: ['c1: Engineer, 111', 'c2: Poet, 111'], groups: ['Work: c1', 'Verse: c2'], list: ['Ada One, Engineer', 'Ada One, Poet'],
      said: ['Brought 2 cards and 0 contacts', 'Brought 0 cards and 0 contacts'],
    })
    // the card here is the second of them with another phone: the first still comes
    expect(await brought([{ ...poet, p: '999' }])).toEqual({
      cards: ['c1: Poet, 999', 'c2: Engineer, 111'], groups: ['Work: c2', 'Verse: c1'], list: ['Ada One, Poet', 'Ada One, Engineer'],
      said: ['Brought 1 card and 0 contacts'],
    })
    // both are here, each with another phone, the second first
    expect(await brought([{ ...poet, p: '999' }, { ...engineer, p: '888' }])).toEqual({
      cards: ['c1: Poet, 999', 'c2: Engineer, 888'], groups: ['Work: c2', 'Verse: c1'], list: ['Ada One, Poet', 'Ada One, Engineer'],
      said: ['Brought 0 cards and 0 contacts'],
    })
  })
})
