// games/solomon/engine/events.spec.ts
//
// THE EVENTS ARE THE ROOM'S NEWS. Every counter the older shells diff
// (`killFlash`, `pickupFlash` …) is bumped by `emitEvent` and nowhere else,
// so a counter always equals the number of its events since the room last
// started over. The same inputs drain the same events. A world nobody drains
// keeps no queue. And nothing inside the engine reads a counter: they are
// news for the shells, never state a system steers by.
//
// The ratchet names only the counters. The timers `conjureFlash`,
// `hurtFlash`, `smashFlash` and `landFlash` count down seconds the art reads,
// and are exempt by name.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { SIM_DT } from './constants.js'
import type { Engine } from './engine.js'
import type { RoomEvent } from './events.js'
import { PENS, randomTape, restartIfStopped, startPen } from './pens.test.js'
import { Random, mixSeed } from './random.js'
import type { RoomWorld } from './types.js'

const ENGINE = dirname(fileURLToPath(import.meta.url))
const SEEDS = 6
const TICKS = 600
/** Tapes through every pen take a while on a busy machine. */
const TAPE_TIMEOUT = 300_000

/** Each counter, and the event that bumps it. */
const COUNTERS = {
  fireFlash: 'fire', pickupFlash: 'pickup', jumpFlash: 'jump', killFlash: 'kill', shotFlash: 'shot',
  spawnFlash: 'spawn', secretFlash: 'secret', revealFlash: 'reveal', resonanceFlash: 'resonance',
  hushFlash: 'hush-open', duelFlash: 'duel-won', strikeFlash: 'strike', staggerFlash: 'stagger',
  parryFlash: 'parry', wardFlash: 'ward', emberFlash: 'ember', batFlash: 'bat', clangFlash: 'clang',
  catchFlash: 'catch', gotFlash: 'got',
} as const satisfies Readonly<Partial<Record<keyof RoomWorld, RoomEvent['type']>>>

type Counter = keyof typeof COUNTERS
const COUNTER_NAMES = Object.keys(COUNTERS) as Counter[]

/** The files that may touch a counter: the one writer, the save, and the facade the shells read through. */
const READERS_ALLOWED = new Set(['events.ts', 'snapshot.ts', 'engine.ts'])

const counters = (world: RoomWorld): Record<Counter, number> =>
  Object.fromEntries(COUNTER_NAMES.map(name => [name, world[name]])) as Record<Counter, number>

const noCounts = (): Record<Counter, number> =>
  Object.fromEntries(COUNTER_NAMES.map(name => [name, 0])) as Record<Counter, number>

/** Runs a seeded tape, draining every step. Returns every event, in order. */
function drainedTape(seed: number, penIndex: number, onStep?: (engine: Engine, events: RoomEvent[], before: Record<Counter, number>, restarted: boolean) => void): RoomEvent[] {
  const engine = startPen(PENS[penIndex]!)
  const tape = randomTape(new Random(mixSeed(seed, penIndex)))
  engine.drainEvents()
  const all: RoomEvent[] = []
  for (let tick = 1; tick <= TICKS; tick++) {
    const stopped = engine.state !== 'playing'
    restartIfStopped(engine)
    const before = counters(engine.world)
    tape(engine)
    engine.update(SIM_DT)
    const events = engine.drainEvents()
    onStep?.(engine, events, before, stopped)
    all.push(...events)
  }
  return all
}

/** Every place a counter is read in a file's code (anything but the target of a plain `=`), as `file:line: name`. */
function counterReads(file: string, text: string): string[] {
  const names = new Set<string>(COUNTER_NAMES)
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)
  const found: string[] = []
  const isWriteTarget = (node: ts.Node): boolean => {
    const parent = node.parent
    return ts.isBinaryExpression(parent) && parent.operatorToken.kind === ts.SyntaxKind.EqualsToken && parent.left === node
  }
  const visit = (node: ts.Node): void => {
    if (ts.isPropertyAccessExpression(node) && names.has(node.name.text) && !isWriteTarget(node)) {
      const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1
      found.push(`${file}:${line}: ${node.name.text}`)
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return found
}

describe('the room tells its news as events', () => {
  it('drains the same events for the same inputs', () => {
    for (let index = 0; index < PENS.length; index++) {
      const first = drainedTape(1, index)
      const second = drainedTape(1, index)
      expect(JSON.stringify(second), PENS[index]!.name).toBe(JSON.stringify(first))
    }
  }, TAPE_TIMEOUT)

  it('keeps every counter equal to the count of its events since the room last started over', () => {
    let seen = 0
    for (let seed = 1; seed <= SEEDS; seed++) {
      for (let index = 0; index < PENS.length; index++) {
        drainedTape(seed, index, (engine, events, before, restarted) => {
          // A room started over before the step begins with every counter cleared.
          const tally = restarted ? noCounts() : { ...before }
          events.forEach((event, at) => {
            for (const name of COUNTER_NAMES) if (COUNTERS[name] === event.type) tally[name] += 1
            // A life lost starts the room over (clearing every counter) unless it ends the game.
            if (event.type === 'life-lost' && events[at + 1]?.type !== 'game-over') for (const name of COUNTER_NAMES) tally[name] = 0
          })
          expect(counters(engine.world), `${PENS[index]!.name} seed ${seed}`).toEqual(tally)
          seen += events.length
        })
      }
    }
    expect(seen).toBeGreaterThan(0)
  }, TAPE_TIMEOUT)

  it('sees every counted event at least once across the tapes and pens', () => {
    const types = new Set<string>()
    for (let seed = 1; seed <= SEEDS; seed++) {
      for (let index = 0; index < PENS.length; index++) for (const event of drainedTape(seed, index)) types.add(event.type)
    }
    const counted: readonly string[] = Object.values(COUNTERS)
    expect(counted.filter(type => types.has(type)).length).toBeGreaterThan(counted.length / 2)
  }, TAPE_TIMEOUT)

  it('grows no queue while nobody drains', () => {
    for (let index = 0; index < PENS.length; index++) {
      const engine = startPen(PENS[index]!)
      const tape = randomTape(new Random(mixSeed(1, index)))
      for (let tick = 1; tick <= TICKS; tick++) {
        restartIfStopped(engine)
        tape(engine)
        engine.update(SIM_DT)
      }
      expect(engine.world.keepEvents, PENS[index]!.name).toBe(false)
      expect(engine.world.events, PENS[index]!.name).toEqual([])
    }
  }, TAPE_TIMEOUT)

  it('reads no counter inside the engine outside the writer, the save and the facade', () => {
    const files = readdirSync(ENGINE)
      .filter(file => file.endsWith('.ts') && !file.endsWith('.spec.ts') && !file.endsWith('.test.ts') && file !== 'index.ts')
      .filter(file => !READERS_ALLOWED.has(file))
    expect(files).toEqual(expect.arrayContaining(['foes.ts', 'hush.ts', 'player.ts', 'step.ts', 'world.ts']))
    expect(files.flatMap(file => counterReads(file, readFileSync(join(ENGINE, file), 'utf8')))).toEqual([])
  })

  it('finds a counter read and passes a counter write, a timer and a comment', () => {
    const sample = [
      'world.killFlash = 0',
      'world.hurtFlash -= dt',
      '// world.killFlash > 0',
      'if (world.pickupFlash > 2) go()',
      'world.fireFlash += 1',
      'world.jumpFlash = world.landFlash = 0',
    ].join('\n')
    expect(counterReads('sample.ts', sample)).toEqual(['sample.ts:4: pickupFlash', 'sample.ts:5: fireFlash'])
  })
})
