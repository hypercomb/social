// revolucionstyle.com/journal/post/journal-post.drone.spec.ts : the journal's
// post bee and its page against a fake host that keeps the rule the way the
// Cloudflare host does (a listing with its headers, members by name, a PUT
// checked as a member of this pool and stamped against the host's clock).
// Real: the pool client and reader, the form check, the entry writer and
// reader, the parts tray and the page. Stood in for: the host.

import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EffectBus, I18N_IOC_KEY } from '@hypercomb/core'
import { generateSecretKey } from 'nostr-tools/pure'
import {
  ENTRY_LISTING_HEADERS, entryPoolAddress, entryPoolName, entryRecordBytes, forgetEntryMembers, readEntryMember, signEntryMember,
} from '../../../pools/open-entries.js'
import { forgetEntryPosts } from '../../../pools/open-entries-flows.js'
import { parseJournalPost } from '../entry/journal-document.js'
import { defaultJournalForm } from '../offer/journal-form.js'
import EXPERIENCE_WORDS from '../../experience/words/words.json'
import { forgetRoomPosts, journalPostEntry, type JournalPostFields } from './journal-post-entry.js'

;(window as unknown as { ioc: unknown }).ioc = { register: () => undefined, get: () => undefined }

const here = dirname(fileURLToPath(import.meta.url))
const { JournalPostDrone } = await import('./journal-post.drone.js')

const enc = new TextEncoder()
const sha = async (bytes: Uint8Array): Promise<string> =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes.slice().buffer as ArrayBuffer)), b => b.toString(16).padStart(2, '0')).join('')

const ORIGIN = 'https://lounge.example.com'
const LEADER = 'b'.repeat(64)
const NONCE = '0123456789abcdef0123456789abcdef'
const HOST_NOW = 1_800_000_000
/** This phone's clock is an hour slow: the host's time is what it stamps with. */
const LOCAL_MS = (HOST_NOW - 3_600) * 1000

type Pool = Awaited<ReturnType<typeof world>>

const world = async (state: 'open' | 'closed' | 'expired' | null = 'open', meaning = 'journal:entry') => {
  const made = await defaultJournalForm()
  if (!made.ok) throw new Error('the default form does not read')
  const template = made.sig
  const until = HOST_NOW + 86_400
  const record = entryRecordBytes({ meaning, title: 'Friday at the lounge', template, by: LEADER, until })
  const O = await sha(record)
  const A = await entryPoolAddress(O, NONCE)
  const H = await entryPoolName(A, LEADER, until)
  const atoms = new Map<string, Uint8Array>([[O, record], [template, made.bytes]])
  const members: string[] = []
  const held = new Map<string, Uint8Array>()
  const puts: { url: URL; body: Uint8Array }[] = []
  const pool = {
    O, A, H, until, template, atoms, members, held, puts,
    state: state as 'open' | 'closed' | 'expired' | null,
    refuse: null as null | { status: number; reason: string },
    fetch: vi.fn(async (url: string, init: RequestInit = {}): Promise<Response> => {
      const at = new URL(url)
      const words = (status: number, reason: string): Response => new Response(`${reason}\n`, { status, headers: { 'X-Reason': reason } })
      if (at.origin !== ORIGIN) return words(404, 'not this origin')
      if (init.method === 'PUT') {
        const body = new Uint8Array(init.body as ArrayBuffer)
        puts.push({ url: at, body })
        if (pool.refuse) return words(pool.refuse.status, pool.refuse.reason)
        if (pool.state !== 'open') return words(403, 'this one is closed')
        const name = at.pathname.split('/')[2] ?? ''
        const member = await readEntryMember(body, H, name)
        if (!member) return words(400, 'not a member of this pool')
        if (Math.abs(member.at - HOST_NOW) > 600) return words(409, 'entry stamp is more than ten minutes from this host\'s clock')
        if (held.has(name)) return words(200, `member ${name}`)
        held.set(name, body)
        members.push(name)
        return words(201, `member ${name}`)
      }
      if (at.pathname === `/${A}/` && at.searchParams.get(ENTRY_LISTING_HEADERS.by) === LEADER && at.searchParams.get('until') === String(until)) {
        const headers: Record<string, string> = { [ENTRY_LISTING_HEADERS.hostTime]: String(HOST_NOW) }
        if (pool.state) headers[ENTRY_LISTING_HEADERS.state] = pool.state
        return new Response(members.join('\n'), { status: pool.state ? 200 : 404, headers })
      }
      const member = /^\/([0-9a-f]{64})\/([0-9a-f]{64})$/.exec(at.pathname)
      if (member?.[1] === A && held.has(member[2] as string)) return new Response(held.get(member[2] as string)!.slice())
      const atom = /^\/([0-9a-f]{64})$/.exec(at.pathname)
      if (atom && atoms.has(atom[1] as string)) return new Response(atoms.get(atom[1] as string)!.slice())
      return words(404, 'not here')
    }),
    /** Someone else in the room posts, with a key of their own. */
    async seed(name: string, fields: Omit<JournalPostFields, 'name'>, at = HOST_NOW - 120): Promise<void> {
      const built = await journalPostEntry(made.form, { ...fields, name }, { when: at, salt: 'f'.repeat(32) })
      if (!built.ok) throw new Error(built.reason)
      const signed = await signEntryMember({ pool: H, page: (await sha(enc.encode(name))), name, title: built.title, content: built.content, createdAt: at }, generateSecretKey())
      if (!signed.ok) throw new Error(signed.reason)
      held.set(signed.name, signed.body)
      members.push(signed.name)
    },
  }
  return pool
}

const secret = generateSecretKey()
const made: { markDisposed(): void }[] = []

const bee = (pool: Pool, over: Record<string, unknown> = {}) => {
  const drone = new JournalPostDrone({
    origin: () => ORIGIN, visitor: () => true, fetch: pool.fetch, now: () => LOCAL_MS,
    newSecretKey: () => secret, newPage: () => 'c'.repeat(64), newSalt: () => '1'.repeat(32), ...over,
  })
  made.push(drone)
  return drone
}

const announce = (pool: Pool): void => { EffectBus.emit('entries:code', { record: pool.O, nonce: NONCE }) }
const page = (): HTMLElement | null => document.querySelector('.hc-jpost')
const stateText = (): string => page()?.querySelector('.hc-jpost-state')?.textContent ?? ''
const said = (): string => page()?.querySelector('.hc-jpost-said')?.textContent ?? ''
const formShown = (): boolean => !!page() && !(page()!.querySelector('[role="form"]') as HTMLElement).hidden
/** The stamp the smoke is posted with (stamp-page.ts, W3-R17): the page has no post button of its own. */
const stampPress = (): HTMLButtonElement => page()!.querySelector<HTMLButtonElement>('.hc-jstamp-press')!
/** Turn the stamp's card up, if it is down: the first press of the stamp. */
const turnUp = (): void => { if (stampPress().getAttribute('aria-expanded') !== 'true') stampPress().click() }
/** Post: the stamp pressed with its card up. */
const postNow = (): void => { turnUp(); stampPress().click() }
/** The wax on the room's token, there only while the smoke is posted. */
const waxSeal = (): HTMLButtonElement | null => page()!.querySelector<HTMLButtonElement>('.hc-jstamp-seal')
/** A press of the stamp, card up, posts now. */
const canPost = (): boolean => { turnUp(); return stampPress().getAttribute('aria-disabled') !== 'true' }
const type = (field: HTMLInputElement | HTMLTextAreaElement, value: string): void => {
  field.value = value
  field.dispatchEvent(new Event('input'))
}
const putOn = (key: string): void => {
  page()!.querySelector<HTMLButtonElement>(`.hc-parts-offer[data-part="${key}"]`)!.click()
  page()!.querySelector<HTMLButtonElement>('.hc-parts-add')!.click()
}
/** An aspect's words are behind "Write your own": press it, then write. */
const writeAspect = (word: string, value: string): void => {
  const part = page()!.querySelector<HTMLElement>(`.hc-jpost-part[data-part="aspect:${word}"]`)!
  const write = part.querySelector<HTMLButtonElement>('.hc-jpost-write')!
  if (write.getAttribute('aria-expanded') !== 'true') write.click()
  type(part.querySelector<HTMLInputElement>(`input[data-aspect="${word}"]`)!, value)
}
/** A language service that speaks Spanish for the moment's labels, and answers every other key with the key. */
const speakSpanish = (): (() => void) => {
  const ioc = (window as unknown as { ioc: { get: (key: string) => unknown } }).ioc
  const before = ioc.get
  const es = (EXPERIENCE_WORDS as unknown as Record<string, Record<string, string>>)['es']!
  const provider = { locale: 'es', t: (key: string) => es[key] ?? key, registerTranslations: () => undefined }
  ioc.get = (key: string) => (key === I18N_IOC_KEY ? provider : undefined)
  return () => { ioc.get = before }
}
const open = async (pool: Pool): Promise<void> => {
  await bee(pool).pulse('')
  announce(pool)
  // The first page a run opens reads its modules cold: under a loaded suite that can take past a second.
  await vi.waitFor(() => expect(stateText()).toBe('This one is open. Add your smoke below.'), { timeout: 5000 })
}

beforeEach(() => {
  forgetEntryMembers()
  forgetEntryPosts()
  forgetRoomPosts()
})

afterEach(() => {
  for (const drone of made.splice(0)) drone.markDisposed()
  document.body.replaceChildren()
  EffectBus.emit('entries:code', null)
})

describe('the bee sleeps until a code arrives', () => {
  it('is filed by the build as a sleeper woken by the code, never as awake', async () => {
    const root = resolve(here, '..', '..', '..')
    const others = new Map<string, string>()
    const walk = (dir: string): void => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name)
        if (entry.isDirectory()) walk(full)
        else if (/\.ts$/.test(entry.name) && !/\.spec\.ts$/.test(entry.name) && !/^(essentials-keys|side-effects|sleeping-effects|preload-effects)\.ts$/.test(entry.name)) {
          others.set(relative(root, full).replace(/\\/g, '/'), readFileSync(full, 'utf8'))
        }
      }
    }
    walk(root)
    const classifier = pathToFileURL(join(root, '..', 'scripts', 'passive-queen.ts')).href
    type Verdict = { sleeps: boolean; why?: string; wakesOn?: string[] }
    type Judge = (file: string, source: string, others: ReadonlyMap<string, string>) => Verdict
    const { effectSleeper } = await import(/* @vite-ignore */ classifier) as { effectSleeper: Judge }
    const file = 'revolucionstyle.com/journal/post/journal-post.drone.ts'
    expect(effectSleeper(file, others.get(file) as string, others)).toEqual({ sleeps: true, wakesOn: ['entries:code'] })
  })
})

describe('the page a phone sees', () => {
  it('draws nothing for a code that is not the journal\'s, and lets it go', async () => {
    const pool = await world('open', 'recipe:entry')
    await bee(pool).pulse('')
    announce(pool)
    await vi.waitFor(() => expect(pool.fetch).toHaveBeenCalled())
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(page()).toBeNull()
  })

  it('draws nothing off a published visitor page', async () => {
    const pool = await world()
    await bee(pool, { visitor: () => false }).pulse('')
    announce(pool)
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(pool.fetch).not.toHaveBeenCalled()
    expect(page()).toBeNull()
  })

  it('opens empty, with the parts on a rail: the name, the cigar, the form\'s aspects, a few lines and the ratings', async () => {
    const pool = await world()
    await open(pool)
    expect(page()!.querySelector('.hc-jpost-title')!.textContent).toBe('Friday at the lounge')
    // Opening focus is on the dialog itself, never a ring on its heading.
    expect(page()!.getAttribute('role')).toBe('dialog')
    expect(document.activeElement).toBe(page())
    expect(formShown()).toBe(true)
    const rail = [...page()!.querySelectorAll<HTMLButtonElement>('.hc-parts-offer')].map(offer => offer.dataset['part'])
    expect(rail).toEqual(['name', 'cigar', 'aspect:moment', 'aspect:flavour', 'aspect:strength', 'aspect:pairing', 'lines', 'ratings'])
    // Every part wears a drawn mark, the aspects included: never a bare letter.
    for (const mark of page()!.querySelectorAll('.hc-parts-offer .hc-parts-mark')) {
      expect(mark.querySelector('svg')).not.toBeNull()
      expect(mark.textContent).toBe('')
    }
    expect(page()!.querySelector('.hc-jpost-surface')!.classList.contains('is-empty')).toBe(true)
    // A fresh page says nothing of the room left: only near or over is said.
    expect((page()!.querySelector('.hc-jpost-measure') as HTMLElement).hidden).toBe(true)
    // An empty open room invites; the choices are not shown when none were made.
    expect(page()!.querySelector('.hc-jpost-room')!.textContent).toContain('Nothing has been posted tonight yet. Yours can be the first.')
    expect((page()!.querySelectorAll<HTMLElement>('.hc-jpost-section')[2]!).hidden).toBe(true)
  })

  it('posts the cigar, the moment, a few lines and ratings as words, says where it went, and reads it back as yours', async () => {
    const pool = await world()
    await open(pool)
    putOn('name')
    putOn('cigar')
    putOn('aspect:moment')
    putOn('lines')
    putOn('ratings')
    const root = page()!
    type(root.querySelector<HTMLInputElement>('[data-part="name"] input')!, 'Ana')
    type(root.querySelector<HTMLInputElement>('input[data-cigar="brand"]')!, 'Padrón')
    type(root.querySelector<HTMLInputElement>('input[data-cigar="vitola"]')!, 'Robusto')
    // The words are behind "Write your own", never first.
    const writing = root.querySelector<HTMLElement>('.hc-jpost-part[data-part="aspect:moment"] .hc-jpost-writing')!
    expect(writing.hidden).toBe(true)
    writeAspect('moment', 'Evening, Patio')
    expect(writing.hidden).toBe(false)
    expect(document.activeElement).toBe(root.querySelector('input[data-aspect="moment"]'))
    type(root.querySelector<HTMLTextAreaElement>('textarea')!, 'Even burn, a long finish.')
    root.querySelector<HTMLButtonElement>('[data-rating="overall"][data-mark="4"]')!.click()
    postNow()
    await vi.waitFor(() => expect(said()).toBe('Posted to Friday at the lounge at lounge.example.com.'))
    // What went well says so in plain ink with a tick.
    expect(page()!.querySelector('.hc-jpost-said.is-good > svg.hc-jpost-sign')).not.toBeNull()
    expect(pool.puts).toHaveLength(1)
    const member = await readEntryMember(pool.puts[0]!.body, pool.H)
    expect(member).not.toBeNull()
    expect(member!.label).toBe('Ana')
    expect(member!.title).toBe('Padrón Robusto')
    expect(member!.at).toBe(HOST_NOW)
    const read = await parseJournalPost(member!.content)
    expect(read.ok).toBe(true)
    if (read.ok) {
      expect(read.said.cigar).toEqual({ brand: 'Padrón', vitola: 'Robusto' })
      expect(read.said.aspects).toEqual({ moment: ['evening', 'patio'] })
      expect(read.said.ratings).toEqual({ overall: 4 })
      expect(read.said.words?.text).toBe('Even burn, a long finish.')
    }
    await vi.waitFor(() => expect(page()!.querySelector('.hc-jpost-card-yours')?.textContent).toBe('Yours'))
    expect(stampPress().getAttribute('aria-label')).toBe('Post the change')
    expect(waxSeal()).not.toBeNull()
    expect(waxSeal()!.getAttribute('aria-label')).toBe('Take it back')
    expect(page()!.querySelector('.hc-jpost-measure')!.textContent).toBe('7 of 8 changes left.')
    // Taken back: the host keeps the take-back, the reader draws nothing of it.
    waxSeal()!.click()
    await vi.waitFor(() => expect(said()).toBe('Your smoke is taken back from Friday at the lounge at lounge.example.com.'))
    await vi.waitFor(() => expect(page()!.querySelector('.hc-jpost-card-yours')).toBeNull())
  })

  it('refuses in words where the missing part is offered, and posts nothing', async () => {
    const pool = await world()
    await open(pool)
    putOn('lines')
    type(page()!.querySelector<HTMLTextAreaElement>('textarea')!, 'Lovely.')
    postNow()
    await vi.waitFor(() => expect(page()!.querySelector('.hc-parts-said')!.textContent).toBe('Write the name you go by: one line of 1 to 48 characters.'))
    expect(page()!.querySelector('.hc-parts-details')!.getAttribute('data-chosen')).toBe('name')
    expect(page()!.querySelector('.hc-parts-said > svg.hc-jpost-sign')).not.toBeNull()
    expect(pool.puts).toHaveLength(0)
  })

  it('says when the post is nearly full, and will not post one that is over', async () => {
    const pool = await world()
    await open(pool)
    putOn('name')
    putOn('lines')
    type(page()!.querySelector<HTMLInputElement>('[data-part="name"] input')!, 'Ana')
    const lines = page()!.querySelector<HTMLTextAreaElement>('textarea')!
    type(lines, 'x'.repeat(3000))
    const measure = page()!.querySelector('.hc-jpost-measure') as HTMLElement
    expect(measure.hidden).toBe(false)
    expect(measure.classList.contains('is-near')).toBe(true)
    expect(measure.textContent).toMatch(/^Nearly full: \d+% of the room for one post is left\.$/)
    expect(canPost()).toBe(true)
    type(lines, 'x'.repeat(4000))
    expect(measure.classList.contains('is-over')).toBe(true)
    expect(measure.textContent).toMatch(/^Too long to post, by about \d+%/)
    // Alert ink is never alone: the sign stands beside it.
    expect(measure.querySelector('svg.hc-jpost-sign')).not.toBeNull()
    expect(canPost()).toBe(false)
  })

  it('reads the room back: the pool\'s posts, the same cigar as the one typed, and the choices used as tags that fly onto the part', async () => {
    const pool = await world()
    await pool.seed('Ben', { aspects: { moment: 'Evening', pairing: 'Rum' }, cigar: { brand: 'Padrón', vitola: 'Petit Corona' }, ratings: { overall: 5 } })
    await pool.seed('Cleo', { aspects: { moment: 'evening, Rooftop' }, cigar: { brand: 'Cohiba' } }, HOST_NOW - 60)
    await pool.seed('Dee', { aspects: { moment: 'Morning' }, cigar: { brand: 'Cohiba' } }, HOST_NOW - 13 * 3600)
    await open(pool)
    const root = page()!
    // The pool is the evening: a post thirteen hours old in an open pool is still tonight's.
    await vi.waitFor(() => expect(root.querySelectorAll('.hc-jpost-section')[0]!.querySelectorAll('.hc-jpost-card')).toHaveLength(3))
    const tonight = [...root.querySelectorAll('.hc-jpost-section')[0]!.querySelectorAll('.hc-jpost-card-by')].map(by => by.textContent)
    // Newest first.
    expect(tonight).toEqual(['by Cleo', 'by Ben', 'by Dee'])
    const sameBox = root.querySelectorAll('.hc-jpost-section')[1]!
    expect(sameBox.textContent).toContain('Add your cigar to see who else smoked it tonight.')
    // Choices used, joined by the fold: Evening twice.
    const choiceBox = root.querySelectorAll<HTMLElement>('.hc-jpost-section')[2]!
    expect(choiceBox.hidden).toBe(false)
    expect([...choiceBox.querySelectorAll('.hc-jpost-token')].map(tag => tag.textContent)).toEqual(['Evening (2)', 'Morning (1)', 'Rooftop (1)', 'Rum (1)'])
    // The cigar typed finds its others by its record, however it is spelled.
    putOn('cigar')
    type(root.querySelector<HTMLInputElement>('input[data-cigar="brand"]')!, 'PADRÓN')
    type(root.querySelector<HTMLInputElement>('input[data-cigar="vitola"]')!, 'petit-corona')
    await vi.waitFor(() => expect([...sameBox.querySelectorAll('.hc-jpost-card-by')].map(by => by.textContent)).toEqual(['by Ben']))
    // An aspect on the surface offers the room's answers as tags; pressing one sets it on the part.
    putOn('aspect:moment')
    const part = root.querySelector<HTMLElement>('.hc-jpost-part[data-part="aspect:moment"]')!
    const tag = part.querySelector<HTMLButtonElement>('.hc-jpost-used button.hc-jpost-token')!
    expect(tag.getAttribute('aria-label')).toBe('Add Evening')
    tag.click()
    const picked = [...part.querySelectorAll<HTMLButtonElement>('.hc-jpost-tokens.is-picked button')]
    expect(picked.map(one => one.textContent)).toEqual(['Evening'])
    expect(document.activeElement).toBe(picked[0])
    expect([...part.querySelectorAll('.hc-jpost-used button')].map(one => one.textContent)).toEqual(['Morning (1)', 'Rooftop (1)'])
    // The written words were never opened: the tag alone is the answer.
    expect(root.querySelector<HTMLInputElement>('input[data-aspect="moment"]')!.value).toBe('')
    // Pressing it again sends it back among the room's.
    picked[0]!.click()
    expect(part.querySelectorAll('.hc-jpost-tokens.is-picked button')).toHaveLength(0)
    expect([...part.querySelectorAll('.hc-jpost-used button')].map(one => one.textContent)).toEqual(['Evening (2)', 'Morning (1)', 'Rooftop (1)'])
  })

  it('in another language, a tag pressed posts the value\'s id, and the room counts it with everyone else\'s (CT6)', async () => {
    const quiet = speakSpanish()
    try {
      const pool = await world()
      await pool.seed('Ben', { aspects: { moment: 'Evening' } })
      await open(pool)
      putOn('name')
      putOn('aspect:moment')
      const root = page()!
      type(root.querySelector<HTMLInputElement>('[data-part="name"] input')!, 'Ana')
      const part = root.querySelector<HTMLElement>('.hc-jpost-part[data-part="aspect:moment"]')!
      await vi.waitFor(() => expect(part.querySelector('.hc-jpost-used button')?.textContent).toBe('Anochecer (1)'))
      part.querySelector<HTMLButtonElement>('.hc-jpost-used button')!.click()
      postNow()
      await vi.waitFor(() => expect(said()).toBe('Posted to Friday at the lounge at lounge.example.com.'))
      const member = await readEntryMember(pool.puts[0]!.body, pool.H)
      const read = await parseJournalPost(member!.content)
      expect(read.ok && read.said.aspects).toEqual({ moment: ['evening'] })
      const choiceBox = root.querySelectorAll<HTMLElement>('.hc-jpost-section')[2]!
      await vi.waitFor(() => expect([...choiceBox.querySelectorAll('.hc-jpost-token')].map(tag => tag.textContent)).toEqual(['Anochecer (2)']))
    } finally { quiet() }
  })

  it('a closed room with nothing in it says so, and invites no one to post', async () => {
    const pool = await world('closed')
    await bee(pool).pulse('')
    announce(pool)
    await vi.waitFor(() => expect(stateText()).toBe('This one is closed. Here is what was posted.'))
    expect(formShown()).toBe(false)
    await vi.waitFor(() => expect(page()!.querySelector('.hc-jpost-room')!.textContent).toContain('Nothing was posted here.'))
    expect(page()!.querySelector('.hc-jpost-room')!.textContent).not.toContain('Yours can be the first')
  })

  it('a closed room shows what was posted and no form', async () => {
    const pool = await world('closed')
    await pool.seed('Ben', { aspects: {}, lines: 'Good night.' })
    await bee(pool).pulse('')
    announce(pool)
    await vi.waitFor(() => expect(stateText()).toBe('This one is closed. Here is what was posted.'))
    expect(formShown()).toBe(false)
    await vi.waitFor(() => expect(page()!.querySelector('.hc-jpost-card-lines')?.textContent).toBe('Good night.'))
  })

  it('says the host\'s refusal in the page\'s words', async () => {
    const pool = await world()
    await open(pool)
    putOn('name')
    putOn('lines')
    type(page()!.querySelector<HTMLInputElement>('[data-part="name"] input')!, 'Ana')
    type(page()!.querySelector<HTMLTextAreaElement>('textarea')!, 'Hello.')
    pool.refuse = { status: 413, reason: 'an entry is at most 4096 bytes' }
    postNow()
    await vi.waitFor(() => expect(said()).toBe('Your smoke is too long for this host.'))
  })

  it('closing lets the code go, and gives back what it set aside', async () => {
    const pool = await world()
    const under = document.createElement('div')
    document.body.append(under)
    await open(pool)
    expect(under.hasAttribute('inert')).toBe(true)
    page()!.querySelector<HTMLButtonElement>('.hc-jpost-head .hc-jpost-tool')!.click()
    expect(page()).toBeNull()
    expect(under.hasAttribute('inert')).toBe(false)
    announce(pool)
    await vi.waitFor(() => expect(stateText()).toBe('This one is open. Add your smoke below.'))
  })
})
