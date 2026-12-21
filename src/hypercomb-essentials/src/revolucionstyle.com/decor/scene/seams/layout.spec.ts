// revolucionstyle.com/decor/scene/seams/layout.spec.ts
//
// THE HEADER'S COMPANION IS FOUND BY ITS ROLE (CT1 `beside-header`, CT6):
// whatever stands in that role goes small to the left of the journal's
// words, whatever its word; an artifact that does not, whatever its word, is
// laid out with the rest. Today's spots for today's artifacts are held by the
// characterisation specs (../../characterisation/journal-layout.spec.ts).

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DecorRole } from '../../kit/decor.js'
import { EVENING_LOOK } from '../../look/journal-look.js'
import { eveningLounge } from '../../settings/evening-lounge/rig.js'
import type { DecorSpot } from '../../stage/decor-stage.js'
import type { StageStanding } from '../../stage/stage-room.js'
import { sceneLayout, type SceneRoom } from './layout.js'

const WIDTH = 1440, HEIGHT = 900
const HEADER = { width: 560, height: 62, top: Math.round(HEIGHT * 0.11) }

/** A surface measured as a browser would, with the stage's say on each
 *  artifact: carried (on the shelf) or standing. */
function roomOf(artifacts: Record<string, { role: DecorRole; portable?: boolean }>): SceneRoom {
  const names = Object.keys(artifacts)
  return {
    host: { clientWidth: WIDTH, clientHeight: HEIGHT } as HTMLElement,
    header: { offsetWidth: HEADER.width, offsetHeight: HEADER.height, offsetTop: HEADER.top, style: {} } as HTMLElement,
    stage: {
      names,
      shape: () => ({ x: 1, y: 1.4, z: 0.1 }),
      portable: name => !!artifacts[name]?.portable,
      spot: () => undefined,
    },
    roleOf: name => artifacts[name]?.role,
    named: name => ({ label: name }),
  }
}

describe('the layout seam', () => {
  it('stands whatever is beside the header to the left of the words, by its role', () => {
    const arranged = sceneLayout.arrange(roomOf({
      page: { role: 'surface' },
      ashtray: { role: 'beside-header' },
      mark: { role: 'seal', portable: true },
    }))!
    const size = Math.max(96, Math.min(230, WIDTH * 0.15))
    const gap = size * 0.16
    const words = Math.max(8 + size + gap, (WIDTH - HEADER.width) / 2)
    const left = words - gap - size
    expect(arranged.headerLeft).toBe(words)
    expect(arranged.placements[0]).toEqual({
      name: 'ashtray',
      spot: { x: left + size / 2, y: HEADER.top + HEADER.height * 0.4, width: size },
    })
    expect(arranged.placements.map(placed => placed.name)).toEqual(['ashtray', 'page', 'mark'])
  })

  it('never by its word: a cigar in another role is laid out with the rest, and the words are centred', () => {
    const arranged = sceneLayout.arrange(roomOf({
      cigar: { role: 'prop' },
      page: { role: 'surface' },
    }))!
    expect(arranged.headerLeft).toBe(Math.max(8, (WIDTH - HEADER.width) / 2))
    expect(arranged.placements.map(placed => placed.name)).toEqual(['cigar', 'page'])
    expect(arranged.placements.every(placed => placed.spot.y > HEADER.top + HEADER.height)).toBe(true)
  })

  it('names each carried artifact on the shelf when there is room, and takes charge of the names', () => {
    const arranged = sceneLayout.arrange(roomOf({
      page: { role: 'surface' },
      mark: { role: 'seal', portable: true },
    }))!
    expect(arranged.shelved).toBe(true)
    expect(arranged.placements.find(placed => placed.name === 'mark')?.label).toBeDefined()
    expect(arranged.placements.find(placed => placed.name === 'page')?.label).toBeUndefined()
  })

  it('leaves a lone artifact to fill the room, and the names alone', () => {
    const arranged = sceneLayout.arrange(roomOf({ page: { role: 'surface' } }))!
    expect(arranged.shelved).toBe(false)
    expect(arranged.placements).toEqual([{ name: 'page', spot: { x: WIDTH / 2, y: HEIGHT / 2, width: Math.min(WIDTH * 0.8, HEIGHT * 0.8 * (1 / 1.4)) } }])
  })

  it('says nothing while the surface has no size', () => {
    const room = roomOf({ page: { role: 'surface' } })
    expect(sceneLayout.arrange({ ...room, host: { clientWidth: 0, clientHeight: 0 } as HTMLElement })).toBeNull()
  })
})

// ── the room: each role at its anchor ──────────────────────────────────

/** A room whose stage stands things at the setting's anchors, noting what
 *  it was asked: where each thing would fall, and what was stood where. */
function roomInTheSetting(artifacts: Record<string, { role?: DecorRole; label?: string; labelKey?: string }>) {
  const asked: string[] = []
  const stood = new Map<string, StageStanding>()
  const spotted = new Map<string, DecorSpot>()
  const host = document.createElement('div')
  Object.defineProperty(host, 'clientWidth', { value: WIDTH })
  Object.defineProperty(host, 'clientHeight', { value: HEIGHT })
  const header = document.createElement('h1')
  Object.defineProperty(header, 'offsetWidth', { value: HEADER.width })
  const room: SceneRoom = {
    host,
    header,
    stage: {
      names: Object.keys(artifacts),
      shape: () => ({ x: 1, y: 1, z: 0.1 }),
      portable: () => false,
      spot: (name, spot) => { spotted.set(name, spot) },
      framing: 'room',
      setting: eveningLounge,
      stand: (name, anchor, index = 0) => { stood.set(name, { anchor, index }) },
      // Each anchor falls at its own place on the surface, a row a step apart.
      foresee: standings => {
        asked.push([...standings].map(([name, at]) => `${name}@${at.anchor}#${at.index}`).join(' '))
        return new Map([...standings].map(([name, at]) => [name, { x: 100 + 10 * at.index, y: 50 * (Object.keys(eveningLounge.anchors).indexOf(at.anchor) + 1), width: 40 }]))
      },
    },
    roleOf: name => artifacts[name]?.role,
    named: name => artifacts[name] && { label: artifacts[name].label ?? name, labelKey: artifacts[name].labelKey },
  }
  return { room, asked, stood, spotted, host }
}

describe('the layout seam, in a room', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  it('stands each artifact at its role\'s anchor, by the rule of CT1, where the stage says it falls', () => {
    const { room, asked } = roomInTheSetting({
      cigar: { role: 'beside-header' },
      scroll: { role: 'surface' },
      cutter: { role: 'tool' },
      lighter: { role: 'tool' },
      wax: { role: 'seal' },
      gold: { role: 'seal' },
    })
    const arranged = sceneLayout.arrange(room)!
    expect(asked).toEqual(['cigar@beside-header#0 scroll@surface#0 cutter@tool#0 lighter@shelf#0 wax@seal#0 gold@seal#1'])
    expect(arranged.placements.map(placed => [placed.name, placed.standing])).toEqual([
      ['cigar', { anchor: 'beside-header', index: 0 }],
      ['scroll', { anchor: 'surface', index: 0 }],
      ['cutter', { anchor: 'tool', index: 0 }],
      ['lighter', { anchor: 'shelf', index: 0 }],
      ['wax', { anchor: 'seal', index: 0 }],
      ['gold', { anchor: 'seal', index: 1 }],
    ])
    // What waits on the shelf is named; the rest are not, and a seal wears
    // its own tag (W3-R10), so it has no name beside it in its row either.
    expect(arranged.placements.filter(placed => placed.label).map(placed => placed.name)).toEqual(['lighter'])
    expect(arranged.headerLeft).toBe((WIDTH - HEADER.width) / 2)
    expect(arranged.shelved).toBe(true)
  })

  it('shows them by standing them at their anchors, keeping where each falls', () => {
    const { room, stood, spotted } = roomInTheSetting({ scroll: { role: 'surface' }, wax: { role: 'seal' } })
    const spots = new Map<string, DecorSpot>()
    sceneLayout.show(room, sceneLayout.arrange(room)!, spots)
    expect([...stood]).toEqual([['scroll', { anchor: 'surface', index: 0 }], ['wax', { anchor: 'seal', index: 0 }]])
    expect(spotted.size).toBe(0)
    expect([...spots.keys()]).toEqual(['scroll', 'wax'])
  })

  it('reads the page when the stage says nothing of a room', () => {
    const { room } = roomInTheSetting({ scroll: { role: 'surface' }, wax: { role: 'seal' } })
    const page = sceneLayout.arrange({ ...room, stage: { ...room.stage, framing: 'page' } })!
    expect(page.placements.every(placed => placed.standing === undefined)).toBe(true)
  })
})

describe('the names on the shelf', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  it('are said in the hive\'s language where the artifact gives a key, and as given otherwise', () => {
    vi.stubGlobal('ioc', { get: () => ({ t: (key: string) => key === 'journal.artifact.wax.label' ? 'Cera' : key }) })
    // Tools past the one place the room keeps for a tool, so they wait on
    // the shelf, named (a seal wears its own tag and is named by none).
    const { room, host } = roomInTheSetting({
      cutter: { role: 'tool' },
      wax: { role: 'tool', label: 'Wax', labelKey: 'journal.artifact.wax.label' },
      gold: { role: 'tool', label: 'Gold', labelKey: 'journal.artifact.unknown' },
      band: { role: 'tool', label: 'Band' },
    })
    sceneLayout.show(room, sceneLayout.arrange(room)!, new Map())
    expect([...host.querySelectorAll('.hc-journal-scene-aspect')].map(label => label.textContent)).toEqual(['Cera', 'Gold', 'Band'])
  })

  it('take their colour and type from the look, never a value of their own', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const COLOUR = /(?<![\w.])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b(?!\s*[=(:?!])|\b0x[0-9a-f]{6}\b|\b(?:rgba?|hsla?|oklch|oklab|color-mix)\(/i
    expect(readFileSync(join(here, 'layout.ts'), 'utf8').match(COLOUR)?.[0]).toBeUndefined()
    const { room, host } = roomInTheSetting({ wax: { role: 'seal' }, gold: { role: 'seal' } })
    sceneLayout.show(room, sceneLayout.arrange(room)!, new Map())
    const sheet = host.querySelector('style[data-journal-sheet="layout"]')!.textContent!
    // The look's quiet ink, as the frame sets it; where the frame has set no
    // variables, the dim frame's own quiet ink, so a name is never left
    // without one.
    expect(sheet).toContain(`color:var(--journal-ink-quiet,${EVENING_LOOK.inkQuiet})`)
    expect(sheet).toContain('font-family:"Source Serif 4"')
  })
})
