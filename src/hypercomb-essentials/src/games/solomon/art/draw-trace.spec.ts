// The renderer's cut check: the draw calls for three frames of four golden
// scenarios must hash as they did before the renderer was split into files.
// Retired by the art work, whose redraw changes every log.

import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { SIM_DT } from '../engine/constants.js'
import { DrawLog, installRecorder } from './draw-trace.test.js'
import { GOLDEN_WRITE, runScript, scenarios, splitName } from '../places/golden-trace.test.js'
import { Renderer } from './renderer.js'

const DRAW_PATH = join(dirname(fileURLToPath(import.meta.url)), 'draw-traces.json')
const DRAWN = ['pen:mirror#a', 'pen:hush-kit-1#a', 'room:sunseed-porch-ii#b', 'level:0#c'] as const
const FRAMES = [200, 600, 1000] as const
const VIEW_W = 512
const VIEW_H = 384

describe('the renderer draws exactly as captured', () => {
  const log = new DrawLog()
  let undo = (): void => {}
  beforeAll(() => { undo = installRecorder(log) })
  afterAll(() => undo())

  it('hashes three frames of four scenarios', () => {
    const all = new Map(scenarios().map(s => [s.name, s]))
    const captured: Record<string, string[]> = {}
    for (const name of DRAWN) {
      const scenario = all.get(name)
      if (!scenario) throw new Error(`no golden scenario ${name}`)
      const renderer = new Renderer(log.context('screen'))
      const hashes: string[] = []
      const { room, script } = splitName(name)
      runScript(room, script, scenario.host(), (engine, tick) => {
        if (!(FRAMES as readonly number[]).includes(tick)) return
        const time = tick * SIM_DT
        renderer.drawWorld(engine, time)
        renderer.drawActors(engine, time)
        renderer.drawHud(engine, time, VIEW_W, VIEW_H)
        hashes.push(log.take())
      })
      captured[name] = hashes
    }
    const text = `${JSON.stringify(captured, null, 2)}\n`
    if (GOLDEN_WRITE) { writeFileSync(DRAW_PATH, text); return }
    expect(captured).toEqual(JSON.parse(readFileSync(DRAW_PATH, 'utf8')))
  }, 60_000)
})
