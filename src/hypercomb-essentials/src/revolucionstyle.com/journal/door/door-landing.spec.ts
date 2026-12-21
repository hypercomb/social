// revolucionstyle.com/journal/door/door-landing.spec.ts
//
// The door's landing (W3-10): on a door, when the journal is what the visitor
// looks at and they stand in the journal itself, the door's wall
// (journal/wall/door/door-face.ts, the one wall card) is laid as its face,
// over the room, and can always be left, at a writer's own door's root too;
// left, it stays down while the visitor is anywhere in that journal (into an
// entry and back included) and comes back only once they walk out of it and
// in again; never over an entry, another view, a journal its publisher
// withheld, or off a door; a card opens its entry on this door and the face
// comes down as the hive walks there; which cards a tile here holds is read
// once, before the wall is drawn, and the face is told (once the face asks,
// a guest's card offers no way in); a card pressed that no tile here holds
// says why on its own tag; and it never invites writing.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { EffectBus, type RosterHistory, type RosterLayer } from '@hypercomb/core'
import { JOURNAL_VIEW } from '../../decor/kit/decor.js'
import { JOURNAL_DOOR_HOST_ID } from '../wall/door/door-face.js'
import type { WallCard, WallGroup } from '../wall/wall-read.js'
import { JOURNAL_DOOR_OPEN } from './door-open.js'
import {
  journalDoorFaceDeps, journalDoorSayOnCard, liveJournalDoorLanding, watchJournalDoor,
  type JournalDoorFaceLike, type JournalDoorLandingDeps,
} from './door-landing.js'
import type { JournalDoorStanding } from './door-standing.js'

const settle = async (): Promise<void> => { for (let i = 0; i < 8; i++) await Promise.resolve(); await new Promise(resolve => setTimeout(resolve, 0)) }
const key = (c: string): string => c.repeat(64)

const standingOf = (over: Partial<JournalDoorStanding> = {}) => (at: readonly string[]): JournalDoorStanding => ({
  door: true, root: ['cigar-journal'], own: true, lit: true, sealed: at.length <= 1, ...over,
})

/** A hive the landing watches: where the visitor stands, the face shown, and the faces made. */
function hive(over: Partial<JournalDoorLandingDeps> = {}, entries: ReadonlySet<string> = new Set(['cigar-journal/padron-2026-12-18-a1'])) {
  const changes = new EventTarget()
  const state = { here: ['cigar-journal'] as string[], mode: JOURNAL_VIEW }
  const faces: Array<{ at: string[]; face: JournalDoorFaceLike & { opened: number } }> = []
  const deps: JournalDoorLandingDeps = {
    // These pin a door that asks for its wall first; the live door opens on the desk (D-43, the first test).
    wallFirst: true,
    standing: standingOf(),
    here: () => state.here,
    mode: () => state.mode,
    onChange: changed => { changes.addEventListener('change', changed); return () => changes.removeEventListener('change', changed) },
    isEntry: async at => [...entries].some(entry => at.join('/').startsWith(entry)),
    face: at => {
      const face = { isOpen: false, opened: 0, open() { face.isOpen = true; face.opened++ }, close() { face.isOpen = false } }
      faces.push({ at: [...at], face })
      return face
    },
    ...over,
  }
  const walk = async (to: string[], mode = state.mode): Promise<void> => {
    state.here = to
    state.mode = mode
    changes.dispatchEvent(new Event('change'))
    await settle()
  }
  return { deps, faces, walk, state }
}

describe('the door\'s landing', () => {
  it('a door opens on the desk: with no wall asked for first, no face is laid and nothing is watched (D-43)', async () => {
    const { deps, faces, walk } = hive({ wallFirst: undefined })
    const stop = watchJournalDoor(deps)
    await settle()
    await walk(['cigar-journal'])
    expect(faces).toHaveLength(0)
    stop()
  })

  it('at a writer\'s own door\'s root the door\'s wall is the journal\'s face, laid over the room', async () => {
    const { deps, faces } = hive()
    const stop = watchJournalDoor(deps)
    await settle()
    expect(faces).toHaveLength(1)
    expect(faces[0]!.at).toEqual(['cigar-journal'])
    expect(faces[0]!.face.isOpen).toBe(true)
    stop()
    expect(faces[0]!.face.isOpen).toBe(false)
  })

  it('walking into an entry takes the face down, and back up to the journal lays it again', async () => {
    const { deps, faces, walk } = hive()
    const stop = watchJournalDoor(deps)
    await settle()
    await walk(['cigar-journal', 'padron-2026-12-18-a1'])
    expect(faces[0]!.face.isOpen).toBe(false)
    expect(faces).toHaveLength(1)
    await walk(['cigar-journal'])
    expect(faces).toHaveLength(2)
    expect(faces[1]!.face.isOpen).toBe(true)
    stop()
  })

  it('left at the root, the room stays: into an entry and back (one press back) lands in the room, not the wall', async () => {
    const { deps, faces, walk } = hive()
    const stop = watchJournalDoor(deps)
    await settle()
    // The visitor closes the wall at the door's root: the room is there.
    faces[0]!.face.close()
    // The hive says something changed while they are still here: the face they left stays down.
    await walk(['cigar-journal'])
    expect(faces).toHaveLength(1)
    // Into an entry from the room, and back: the room they left, not the wall.
    await walk(['cigar-journal', 'padron-2026-12-18-a1'])
    await walk(['cigar-journal'])
    expect(faces).toHaveLength(1)
    // Another face and back, in the journal: still the room.
    await walk(['cigar-journal'], 'hexagons')
    await walk(['cigar-journal'], JOURNAL_VIEW)
    expect(faces).toHaveLength(1)
    stop()
  })

  it('a face left anywhere is remembered: closed, then the visitor walks straight into an entry and back', async () => {
    const { deps, faces, walk } = hive({ standing: standingOf({ own: false, sealed: false }) })
    const stop = watchJournalDoor(deps)
    await settle()
    faces[0]!.face.close()
    // No change was heard at the journal between the close and the walk.
    await walk(['cigar-journal', 'padron-2026-12-18-a1'])
    await walk(['cigar-journal'])
    expect(faces).toHaveLength(1)
    stop()
  })

  it('left, it comes back only once the visitor walks out of that journal and in again', async () => {
    const { deps, faces, walk, state } = hive({ standing: standingOf({ root: ['revolucion'], own: false, sealed: false }) })
    state.here = ['revolucion', 'cigar-journal']
    const stop = watchJournalDoor(deps)
    await settle()
    expect(faces[0]!.at).toEqual(['revolucion', 'cigar-journal'])
    faces[0]!.face.close()
    // Out to the site, and back into the journal: the wall again.
    await walk(['revolucion'], 'site')
    await walk(['revolucion', 'cigar-journal'], JOURNAL_VIEW)
    expect(faces).toHaveLength(2)
    expect(faces[1]!.face.isOpen).toBe(true)
    stop()
  })

  it('never over another face: the hexagons or another view take it down, the journal brings it back', async () => {
    const { deps, faces, walk } = hive()
    const stop = watchJournalDoor(deps)
    await settle()
    await walk(['cigar-journal'], 'hexagons')
    expect(faces[0]!.face.isOpen).toBe(false)
    await walk(['cigar-journal'], 'site')
    expect(faces.filter(one => one.face.isOpen)).toHaveLength(0)
    await walk(['cigar-journal'], JOURNAL_VIEW)
    expect(faces.at(-1)!.face.isOpen).toBe(true)
    stop()
  })

  it('never over an entry or a trait of one, nor where the publisher withheld the journal, nor off a door', async () => {
    const entry = hive()
    entry.state.here = ['cigar-journal', 'padron-2026-12-18-a1']
    const stopEntry = watchJournalDoor(entry.deps)
    await settle()
    await entry.walk(['cigar-journal', 'padron-2026-12-18-a1', 'cigar'])
    expect(entry.faces).toHaveLength(0)
    stopEntry()

    const withheld = hive({ standing: standingOf({ lit: false }) })
    const stopWithheld = watchJournalDoor(withheld.deps)
    await settle()
    expect(withheld.faces).toHaveLength(0)
    stopWithheld()

    let listened = false
    const away = hive({ standing: standingOf({ door: false }), onChange: () => { listened = true; return () => undefined } })
    watchJournalDoor(away.deps)
    await settle()
    expect(away.faces).toHaveLength(0)
    expect(listened).toBe(false)
  })

  it('a place that cannot be read is taken for an entry: nothing is laid', async () => {
    const { deps, faces } = hive({ isEntry: async () => { throw new Error('the store is gone') } })
    const stop = watchJournalDoor(deps)
    await settle()
    expect(faces).toHaveLength(0)
    stop()
  })

  it('a visitor who walks on before the place is read is never shown a face for where they were', async () => {
    let answer: (entry: boolean) => void = () => undefined
    const { deps, faces, walk } = hive({ isEntry: () => new Promise<boolean>(resolve => { answer = resolve }) })
    const stop = watchJournalDoor(deps)
    const late = answer
    await walk(['cigar-journal', 'padron-2026-12-18-a1'])
    late(false)
    await settle()
    expect(faces).toHaveLength(0)
    stop()
  })
})

describe('the live landing, with the wall\'s own face', () => {
  const ioc = globalThis as { ioc?: unknown }
  afterEach(() => {
    delete ioc.ioc
    document.getElementById(JOURNAL_DOOR_HOST_ID)?.remove()
  })

  const ZONE = 'cigar-journal.door.example'
  const cardOf = (sig: string, journal: string, name: string): WallCard => ({
    sig, name, journal, cigar: key('c'), cigarSaid: 'Padrón 1964 Torpedo', when: 1_800_000_000,
    writer: { key: key('1'), host: ZONE, domain: true }, nodes: [{ kind: 'domain', id: ZONE }], hosts: [ZONE],
  })

  /**
   * A door at its root: the journal, one entry of the publisher's (and, when
   * asked, a second one, `later`, holding the document `8`, which `forget`
   * takes away again), the view mode and the lineage.
   */
  function liveDoor(cards: WallCard[], later = false) {
    const viewMode = Object.assign(new EventTarget(), { mode: JOURNAL_VIEW })
    const lineage = Object.assign(new EventTarget(), { here: ['cigar-journal'] as string[], explorerSegments(): string[] { return this.here } })
    const cells = later ? [key('1'), key('2')] : [key('1')]
    const journal: RosterLayer = { name: 'cigar-journal', cells }
    const entry: RosterLayer = { name: 'padron-2026-12-18-a1', journal: [key('b')] }
    const second: RosterLayer = { name: 'opus-x-2026-12-18-b2', journal: [key('8')] }
    const at: Record<string, RosterLayer> = { '["cigar-journal"]': journal, '["cigar-journal","padron-2026-12-18-a1"]': entry }
    const history: RosterHistory = {
      sign: async lineage => JSON.stringify([...lineage.explorerSegments()]),
      currentLayerAt: async sig => at[sig] ?? null,
      getLayerBySig: async sig => sig === key('1') ? entry : sig === key('2') && cells.includes(key('2')) ? second : null,
    }
    const forget = (): void => { cells.splice(cells.indexOf(key('2')), 1) }
    const services: Record<string, unknown> = { '@hypercomb.social/ViewMode': viewMode, '@hypercomb.social/Lineage': lineage }
    ioc.ioc = { get: (name: string) => services[name] }
    const groups: WallGroup[] = [{ cigar: key('c'), label: 'Padrón 1964 Torpedo', cards, writers: 1, hosts: 1 }]
    const asked: string[] = []
    const said: string[] = []
    const deps = liveJournalDoorLanding({
      open: { history, bytes: { getResource: async () => null }, notice: text => said.push(text), say: word => word },
      face: { zone: () => ZONE, read: async zone => { asked.push(zone); return { zone, groups } }, say: word => word },
    })
    const stop = watchJournalDoor({ ...deps, standing: standingOf(), wallFirst: true })
    return { lineage, asked, said, stop, forget }
  }

  const turnAndPress = (host: HTMLElement, sig: string): HTMLElement => {
    host.querySelector<HTMLElement>(`[data-sig="${sig}"] [data-part="front"]`)?.click()
    const place = [...host.querySelectorAll<HTMLElement>('[data-sig]')].find(one => one.dataset['sig'] === sig && one.querySelector('[data-part="open"]'))
    const press = place?.querySelector<HTMLElement>('[data-part="open"]')
    expect(press, 'the card\'s open tag').toBeTruthy()
    press!.click()
    return press!
  }

  it('at a writer\'s own door\'s root it can be left for the room: Close is there, and Escape takes it down', async () => {
    const { asked, stop } = liveDoor([cardOf(key('a'), key('b'), 'By the window')])
    await settle()
    await settle()
    const host = document.getElementById(JOURNAL_DOOR_HOST_ID)
    expect(host).not.toBeNull()
    expect(asked).toEqual([ZONE])
    expect(host!.querySelector('[data-part="close"]')).not.toBeNull()
    // Nothing invites writing.
    expect(host!.querySelector('[data-part="write"]')).toBeNull()
    // Escape on the wall itself (the table the face put up) takes it down.
    host!.firstElementChild!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await settle()
    expect(document.getElementById(JOURNAL_DOOR_HOST_ID)).toBeNull()
    stop()
  })

  it('a card opens its entry on this door, and the face comes down as the hive walks there', async () => {
    const opened: unknown[] = []
    const off = EffectBus.on(JOURNAL_DOOR_OPEN, payload => { if (payload) opened.push(payload) })
    const { lineage, stop } = liveDoor([cardOf(key('a'), key('b'), 'By the window')])
    await settle()
    await settle()
    const host = document.getElementById(JOURNAL_DOOR_HOST_ID)!
    expect(host.querySelectorAll(`[data-sig="${key('a')}"]`).length).toBeGreaterThan(0)
    turnAndPress(host, key('a'))
    await settle()
    expect(opened).toEqual([expect.objectContaining({ view: JOURNAL_VIEW, segments: ['cigar-journal', 'padron-2026-12-18-a1'] })])
    // The hive walks there: the face comes down, the entry is the scene's.
    lineage.here = ['cigar-journal', 'padron-2026-12-18-a1']
    lineage.dispatchEvent(new Event('change'))
    await settle()
    expect(document.getElementById(JOURNAL_DOOR_HOST_ID)).toBeNull()
    stop()
    off()
    EffectBus.emit(JOURNAL_DOOR_OPEN, null)
  })

  it('a card whose entry is no longer here when it is pressed says why on its own tag, marked refused and keeping its focus, and in the hive', async () => {
    const opened: unknown[] = []
    const off = EffectBus.on(JOURNAL_DOOR_OPEN, payload => { if (payload) opened.push(payload) })
    const { said, stop, forget } = liveDoor([cardOf(key('a'), key('b'), 'By the window'), cardOf(key('7'), key('8'), 'With Ben on the porch')], true)
    await settle()
    await settle()
    // The tile that held it goes after the wall was drawn (the hive changed under it).
    forget()
    const host = document.getElementById(JOURNAL_DOOR_HOST_ID)!
    const press = turnAndPress(host, key('7'))
    press.focus()
    // Found nowhere, then said on the next turn.
    await settle()
    await settle()
    expect(opened).toEqual([])
    expect(said).toEqual(['journal.door.elsewhere'])
    const note = press.parentElement!.querySelector<HTMLElement>('[data-part="elsewhere"]')
    expect(note?.textContent).toBe('journal.door.elsewhere')
    expect(note?.getAttribute('role')).toBe('status')
    expect(press.getAttribute('aria-disabled')).toBe('true')
    expect(press.getAttribute('aria-describedby')).toBe(note!.id)
    expect(press.hasAttribute('disabled')).toBe(false)
    expect(document.activeElement).toBe(press)
    // Pressed again, it says it again on the one note, never a second.
    press.click()
    await settle()
    expect(press.parentElement!.querySelectorAll('[data-part="elsewhere"]')).toHaveLength(1)
    // The publisher's own card still opens.
    turnAndPress(host, key('a'))
    await settle()
    expect(opened).toHaveLength(1)
    stop()
    off()
    EffectBus.emit(JOURNAL_DOOR_OPEN, null)
  })
})

describe('which cards open here', () => {
  /** A door's journal with one entry of the publisher's, holding the document `b`. */
  const doorHistory = (): RosterHistory => {
    const journal: RosterLayer = { name: 'cigar-journal', cells: [key('1')] }
    const entry: RosterLayer = { name: 'padron-2026-12-18-a1', journal: [key('b')] }
    const at: Record<string, RosterLayer> = { '["cigar-journal"]': journal, '["cigar-journal","padron-2026-12-18-a1"]': entry }
    return {
      sign: async lineage => JSON.stringify([...lineage.explorerSegments()]),
      currentLayerAt: async sig => at[sig] ?? null,
      getLayerBySig: async sig => sig === key('1') ? entry : null,
    }
  }
  const cardOf = (journal: string): WallCard => ({
    sig: key('a'), name: 'By the window', journal, cigar: key('c'), when: 1_800_000_000,
    writer: { key: key('1'), host: 'door.example', domain: true }, nodes: [{ kind: 'domain', id: 'door.example' }], hosts: ['door.example'],
  })

  it('is read once as the face is laid, and the wall is read only once it is known', async () => {
    let reads = 0
    const deps = journalDoorFaceDeps(['cigar-journal'], { history: doorHistory(), bytes: { getResource: async () => null } }, {
      read: async zone => { reads++; return { zone, groups: [] } },
    })
    // It can be left, it opens cards, and it never invites writing.
    expect(deps.leavable).toBe(true)
    expect(typeof deps.open).toBe('function')
    expect(deps.write).toBeUndefined()
    expect(await deps.read!('door.example')).toEqual({ zone: 'door.example', groups: [] })
    expect(reads).toBe(1)
    expect(deps.openable!(cardOf(key('b')))).toBe(true)
    expect(deps.openable!(cardOf(key('8')))).toBe(false)
    expect(deps.openable!(cardOf('not a signature'))).toBe(false)
  })

  it('where the hive cannot be read nothing opens here, as a press would find nothing either', async () => {
    const deps = journalDoorFaceDeps(['cigar-journal'], { history: null, bytes: null }, { read: async zone => ({ zone, groups: [] }) })
    await deps.read!('door.example')
    expect(deps.openable!(cardOf(key('b')))).toBe(false)
  })

  // Once the wall asks which cards open (journal/wall/door/door-face.ts
  // `openable`, the wall owners'), a guest's card offers no way in at all.
  const FACE = join(dirname(fileURLToPath(import.meta.url)), '..', 'wall', 'door', 'door-face.ts')
  const asked = /\bopenable\b/.test(readFileSync(FACE, 'utf8'))
  const forced = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.['JOURNAL_DOOR_SCENE'] === '1'
  it.skipIf(!(asked || forced))(`once the face asks, only a card a tile here holds offers "Open the entry"${asked || forced ? '' : ' (waiting: the wall does not ask yet)'}`, async () => {
    const viewMode = Object.assign(new EventTarget(), { mode: JOURNAL_VIEW })
    const lineage = Object.assign(new EventTarget(), { here: ['cigar-journal'] as string[], explorerSegments(): string[] { return this.here } })
    ;(globalThis as { ioc?: unknown }).ioc = { get: (name: string) => ({ '@hypercomb.social/ViewMode': viewMode, '@hypercomb.social/Lineage': lineage } as Record<string, unknown>)[name] }
    const publisher = { ...cardOf(key('b')), sig: key('a') }
    const guest = { ...cardOf(key('8')), sig: key('7') }
    const groups: WallGroup[] = [{ cigar: key('c'), label: 'Padrón 1964 Torpedo', cards: [publisher, guest], writers: 2, hosts: 1 }]
    const deps = liveJournalDoorLanding({
      open: { history: doorHistory(), bytes: { getResource: async () => null }, notice: () => undefined, say: word => word },
      face: { zone: () => 'door.example', read: async zone => ({ zone, groups }), say: word => word },
    })
    const stop = watchJournalDoor({ ...deps, standing: standingOf(), wallFirst: true })
    await settle()
    await settle()
    const host = document.getElementById(JOURNAL_DOOR_HOST_ID)!
    const opens = (sig: string): boolean => [...host.querySelectorAll<HTMLElement>('[data-sig]')]
      .some(one => one.dataset['sig'] === sig && !!one.querySelector('[data-part="open"]'))
    for (const sig of [publisher.sig, guest.sig]) host.querySelector<HTMLElement>(`[data-sig="${sig}"] [data-part="front"]`)?.click()
    await settle()
    expect(opens(publisher.sig)).toBe(true)
    expect(opens(guest.sig)).toBe(false)
    stop()
    delete (globalThis as { ioc?: unknown }).ioc
    document.getElementById(JOURNAL_DOOR_HOST_ID)?.remove()
  })
})

describe('the card says why', () => {
  it('with no door wall up, nothing is touched', () => {
    expect(journalDoorSayOnCard({ sig: key('a') }, 'why')).toBe(false)
  })
})
