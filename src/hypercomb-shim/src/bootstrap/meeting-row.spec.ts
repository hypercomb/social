// hypercomb-shim/src/bootstrap/meeting-row.spec.ts — the meeting's row on the community page.
import { createHash } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MEETING_DOOR, RECORDS_MEANING, meetingKind, meetingRow, readMeeting } from './meeting-row'
import { showcase } from './showcase'

vi.mock('./tile-picture', () => ({ tilePicture: async () => null, pictureOrigins: () => [] }))

const sign = (text: string): string => createHash('sha256').update(text).digest('hex')
const record = (description: string, access = 'session'): string => JSON.stringify({ need: { format: 1, meaning: 'a:b', description }, access })
const text = (body: string, type = 'text/plain;charset=UTF-8'): Response => new Response(body, { headers: { 'content-type': type } })

/** A host that lists these names and serves these bytes; every address asked is kept. */
const host = (names: readonly string[], bytes: Record<string, string>, listing?: () => Response): string[] => {
  const asked: string[] = []
  vi.stubGlobal('fetch', async (input: string) => {
    asked.push(input)
    if (input === `/${sign(RECORDS_MEANING)}/?held`) return listing ? listing() : text(names.join('\n'))
    const held = bytes[input.slice(1)]
    return held === undefined ? new Response('', { status: 404 }) : text(held, 'application/json')
  })
  return asked
}
afterEach(() => vi.unstubAllGlobals())

describe('readMeeting', () => {
  it('reads what the meeting takes, in the order the host lists it, and nothing about who posted', async () => {
    const one = record('Sign the guestbook'), two = record('Share a recipe')
    const asked = host([sign(one), sign(two)], { [sign(one)]: one, [sign(two)]: two })
    expect(await readMeeting()).toEqual(['Sign the guestbook', 'Share a recipe'])
    expect(asked.sort()).toEqual([`/${sign(RECORDS_MEANING)}/?held`, `/${sign(one)}`, `/${sign(two)}`].sort())
  })
  it('leaves out bytes that are not what they are named, and records that need no invitation', async () => {
    const good = record('Say hello'), open = record('Read only', 'read'), swapped = record('Swapped')
    host([sign(good), sign(open), sign('other')], { [sign(good)]: good, [sign(open)]: open, [sign('other')]: swapped })
    expect(await readMeeting()).toEqual(['Say hello'])
  })
  it('finds no meeting on a host with no such pool, one that answers its own page, or one that cannot be reached', async () => {
    for (const listing of [() => new Response(null, { status: 204 }), () => text(sign('x'), 'text/html'), () => { throw new Error('offline') }]) {
      host([], {}, listing)
      expect(await readMeeting()).toEqual([])
    }
  })
  it('takes a description as plain words, cut to length', () => {
    expect(meetingKind(JSON.parse(record('  a\u200b \n b ')))).toBe('a b')
    expect(meetingKind(JSON.parse(record('x'.repeat(200))))).toHaveLength(80)
    expect(meetingKind(null)).toBe('')
  })
})

describe('the row', () => {
  const icon = (): Element => document.createElement('i')
  it('stands only while there is a meeting, and answers the search by its name and what it takes', () => {
    const row = meetingRow(icon, icon, () => undefined)
    expect(row.show(true, [])).toBe(false)
    row.set(['Share a recipe'])
    expect(row.show(true, [])).toBe(true)
    expect(row.show(true, ['recipe'])).toBe(true)
    expect(row.show(true, ['cigar'])).toBe(false)
    expect(row.show(false, [])).toBe(false)
    expect(row.element.hidden).toBe(true)
  })
  it('draws a host\'s words as text, and its door is the meeting on this domain', () => {
    const row = meetingRow(icon, icon, () => undefined)
    row.set(['<img src=x onerror=alert(1)>'])
    expect(row.element.querySelector('img')).toBeNull()
    expect(row.element.querySelector('.meeting-door')!.getAttribute('href')).toBe(MEETING_DOOR)
  })
})

describe('on the community page', () => {
  const page = (kinds: readonly string[]) => showcase({ self: 'jwize.com', title: 't', tagline: '', sources: [], ledger: Promise.resolve([]),
    readShared: async () => ({ offers: [], creations: [] }), readMeeting: async () => kinds })
  const settle = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 20))

  it('stands above the creations, and steps aside while managing', async () => {
    const { hero, bands } = page(['Share a recipe'])
    document.body.replaceChildren(hero, bands)
    await settle()
    const row = bands.querySelector('.meeting-row') as HTMLElement
    expect(row.hidden).toBe(false)
    expect(row.compareDocumentPosition(bands.querySelector('.hosted')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    ;(hero.querySelector('.page-tools button[aria-pressed]') as HTMLButtonElement).click()
    expect(row.hidden).toBe(true)
  })
  it('is found by the search, and a host with no meeting has no row', async () => {
    const { hero, bands } = page(['Share a recipe'])
    document.body.replaceChildren(hero, bands)
    await settle()
    const search = hero.querySelector('#showcase-search') as HTMLInputElement
    search.value = 'recipe'
    search.dispatchEvent(new Event('input', { bubbles: true }))
    expect((bands.querySelector('.hosted-nothing') as HTMLElement).hidden).toBe(true)
    const none = page([])
    await settle()
    expect((none.bands.querySelector('.meeting-row') as HTMLElement).hidden).toBe(true)
  })
})
