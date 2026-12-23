// revolucionstyle.com/journal/door/door-scene.spec.ts
//
// THE SCENE ON A DOOR READS ONLY (W3-10). The real journal scene, booted in
// the characterisation world (decor/characterisation/), on a published door:
// the page is read and invites nothing; the pen opens no box; an aspect
// pressed or carried onto the page offers nothing and writes nothing; and
// nothing at all is kept, put or committed. The same presses on a
// participant's own hive do open the box and offer the answers, so the
// presses here are live ones.
//
// The gate is the door's (door-reads.ts `journalDoorRefuses`); wiring it
// into the scene's seams is the scene's owners' (integrator note: writing,
// choices, draft, setting and layout; the patch is .tmp/W3-10/integrate/).
// Until a seam imports the gate, this file waits, skipped, and says so; it
// runs by itself as soon as one does, and then every press must be refused.
// `JOURNAL_DOOR_SCENE=1` runs it whatever the seams say (the proof run that
// applies the patches in memory).

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { bootToday, type Journal } from '../../decor/characterisation/today.test.js'
import { World, settle, type FakeStage } from '../../decor/characterisation/world.test.js'

// The desk itself is pinned here, not the pages over it (D-49).
vi.mock('../../decor/scene/seams/pages.js', async load => (await import('../../decor/characterisation/desk-seen.test.js')).deskSeen(load))

const here = dirname(fileURLToPath(import.meta.url))
const SEAMS = join(here, '..', '..', 'decor', 'scene', 'seams')
/** The seams the door's gate goes into. */
const GATED = ['writing', 'choices', 'draft', 'setting', 'layout']
const gate = /from\s+['"](?:\.\.\/)+journal\/door\/door-reads\.js['"]/
const wired = GATED.some(seam => {
  const file = join(SEAMS, `${seam}.ts`)
  return existsSync(file) && gate.test(readFileSync(file, 'utf8'))
})
const forced = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.['JOURNAL_DOOR_SCENE'] === '1'

const JOURNAL = ['cigar-journal']
const SCROLL = [...JOURNAL, 'scroll']
const WORDS = 'Padron 1964\nStrength: Medium'

let world: World | null = null
let journal: Journal | null = null

afterEach(() => {
  journal?.close()
  journal = null
  world = null
  delete (globalThis as { __HC_READONLY__?: unknown }).__HC_READONLY__
})

/** The journal with a written page, opened; on a door that only reads (a shell started read-only) when `door`. */
async function opened(door: boolean): Promise<{ world: World; stage: FakeStage; before: { puts: number; asked: number } }> {
  world = new World()
  journal = await bootToday(world)
  world.hive.page(SCROLL, WORDS)
  if (door) (globalThis as { __HC_READONLY__?: unknown }).__HC_READONLY__ = true
  const stage = await journal.open(JOURNAL)
  return { world, stage, before: { puts: world.hive.puts.length, asked: world.hive.asked.length } }
}

describe.skipIf(!(wired || forced))(`the scene on a door reads only${wired || forced ? '' : ' (waiting: no scene seam imports the door\'s gate yet)'}`, () => {
  it('a participant\'s own hive: the same presses open the box and offer the answers', async () => {
    const { world, stage } = await opened(false)
    expect(stage.said.get('scroll')?.invitation).not.toBe('')
    stage.press('scroll', 'write')
    await settle()
    expect(world.box).not.toBeNull()
    world.box!.blur()
    await settle()
    stage.press('strength', 'use')
    await settle()
    expect(world.panel).not.toBeNull()
  })

  it('on a door the page is read and invites nothing; the pen opens no box', async () => {
    const { world, stage, before } = await opened(true)
    expect(stage.said.get('scroll')).toEqual({ words: WORDS, invitation: '' })
    stage.press('scroll', 'write')
    stage.press('scroll', 'write')
    await settle()
    expect(world.box).toBeNull()
    expect(world.hive.puts.length).toBe(before.puts)
    expect(world.hive.asked.length).toBe(before.asked)
  })

  it('on a door an aspect pressed, or carried onto the page, offers nothing and writes nothing', async () => {
    const { world, stage, before } = await opened(true)
    stage.press('strength', 'use')
    stage.press('humidor', 'use')
    stage.press('flavour', 'use')
    await settle()
    expect(world.panel).toBeNull()
    expect(world.box).toBeNull()
    stage.drop('wrapper', 'scroll', { x: 500, y: 400 })
    stage.drop('burn', 'scroll', { x: 600, y: 880 })
    await settle()
    expect(world.panel).toBeNull()
    expect(world.box).toBeNull()
    expect(stage.said.get('scroll')?.words).toBe(WORDS)
    expect(world.hive.puts.length).toBe(before.puts)
    expect(world.hive.asked.length).toBe(before.asked)
    expect(world.hive.slotEdits).toEqual([])
  })

  it('on a door, leaving the scene keeps nothing', async () => {
    const { world, before } = await opened(true)
    world.view.setMode('hexagons')
    await settle()
    expect(world.hive.puts.length).toBe(before.puts)
    expect(world.hive.asked.length).toBe(before.asked)
    expect(world.hive.slotEdits).toEqual([])
  })
})
