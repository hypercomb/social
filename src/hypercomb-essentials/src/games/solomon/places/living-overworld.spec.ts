import { describe, expect, it } from 'vitest'
import { BUILT_IN_LIVING } from './living-built-ins.js'
import {
  DAY_SECONDS, EMPTY_LIVING, HOUR_SECONDS, LivingClock, PERSON_SPEED, rumourKey, secretKey,
  type LivingContent, type LivingFind, type LivingPerson, type LivingSecret, type LivingStage,
} from './living-world.js'
import { RpgOverworld, SEVENFOLD_VALLEY, type WorldHooks, type WorldResident } from './rpg-overworld.js'
import { GREENWOOD } from './worlds.js'

/** The most characters a save keeps for one place (ADVENTURE_BOUNDS.placeBytes,
 *  in hive/adventure-save.ts, which this folder may not import). */
const PLACE_BYTES = 16384
const AT_NOON = 12 * HOUR_SECONDS

/** One world, its clock and what its traveller knows. */
function journey(living: LivingContent = BUILT_IN_LIVING, more: Partial<WorldHooks> = {}) {
  const clock = new LivingClock()
  const known = new Map<string, string>()
  const said: string[] = []
  const hooks: WorldHooks = {
    has: () => true, grantRelic: () => undefined, seat: () => false, onEntrance: () => undefined, holds: () => true,
    onMessage: text => { said.push(text) },
    living, clock, knows: id => known.has(id), learn: (id, text) => { known.set(id, text) }, ...more,
  }
  const island = new RpgOverworld(hooks, SEVENFOLD_VALLEY)
  const resident = (id: string): WorldResident => island.encounters.find((place): place is WorldResident => place.kind === 'resident' && place.id === id)!
  const beside = (id: string): WorldResident => {
    const who = resident(id)
    island.player.x = who.x; island.player.y = who.y
    return who
  }
  const run = (seconds: number): void => { for (let spent = 0; spent < seconds; spent += 0.25) island.update(0.25) }
  const again = (raw: unknown): RpgOverworld => { const next = new RpgOverworld(hooks, SEVENFOLD_VALLEY); next.restoreState(raw); return next }
  return { clock, known, said, island, resident, beside, run, again }
}

const ode = SEVENFOLD_VALLEY.residents.find(resident => resident.id === 'ode')!
const START = SEVENFOLD_VALLEY.start
const person = (over: Partial<LivingPerson> = {}): LivingPerson => ({
  id: 'zed', who: 'island/zed', name: 'Zed', role: 'Stranger', color: '#112233', temper: 'Quiet.', wants: 'Peace.', lines: [],
  stops: [{ hour: 0, world: 'island', x: START.x, y: START.y, doing: 'fishing' }], ...over,
})
const longId = (kind: string, index: number): string => `${kind}-${String(index).padStart(3, '0')}-`.padEnd(32, 'x')
const stages = (count: number): LivingStage[] => Array.from({ length: count }, (_, index) => ({
  id: longId('s', index), world: 'island', place: longId('p', index), step: 1, name: `Place ${index}`, needs: [], arrives: `Place ${index} grew.`,
  props: [], lines: [{ by: 'island/ode', text: `Have you seen place ${index}?` }],
}))
const news = (model: RpgOverworld): string[] => model.takeNews().filter(entry => entry.kind === 'stage').map(entry => entry.title)

describe('a place that grows', () => {
  it('says every step it came at once, lowest first, each once', () => {
    const { island, known, clock, run, said } = journey()
    const steps = BUILT_IN_LIVING.stages.filter(stage => stage.world === 'island' && stage.place === 'saltmere').sort((a, b) => a.step - b.step)
    run(1)
    expect(island.living.step('island/saltmere')).toBe(0)
    known.set(secretKey('eel-stone'), 'found')
    clock.seconds += DAY_SECONDS
    run(1)
    expect(island.living.step('island/saltmere')).toBe(2)
    const names = steps.slice(0, 2).map(stage => stage.name)
    expect(news(island).filter(title => steps.some(stage => stage.name === title))).toEqual(names)
    expect(said.filter(text => steps.some(stage => stage.arrives === text))).toEqual(steps.slice(0, 2).map(stage => stage.arrives))
    run(2)
    expect(news(island)).toEqual([])
  })

  it('is not announced again on loading, however many places there are or whatever the save left out', () => {
    const { island, run, again } = journey({ ...EMPTY_LIVING, stages: stages(256) })
    run(1)
    expect(news(island)).toHaveLength(256)
    const saved = island.exportState()
    expect(saved.stages).toHaveLength(256)
    for (const raw of [saved, { ...saved, stages: [] }, { ...saved, stages: undefined }]) {
      const loaded = again(raw)
      loaded.update(0.25); loaded.update(0.25); loaded.update(0.25)
      expect(news(loaded)).toEqual([])
    }
  })
})

describe('the save of a living world', () => {
  const finds: LivingFind[] = Array.from({ length: 256 }, (_, index) => ({
    id: longId('f', index), world: 'island', cache: SEVENFOLD_VALLEY.caches[index % SEVENFOLD_VALLEY.caches.length]!.id, step: index + 1, needs: [], name: 'A find', lore: 'Found.', items: [],
  }))
  const spot = SEVENFOLD_VALLEY.residents[0]!
  const secrets: LivingSecret[] = Array.from({ length: 256 }, (_, index) => ({
    id: longId('h', index), world: 'island', name: 'A secret', tier: 1, x: spot.x, y: spot.y, reach: 3, verb: 'search', needs: [], hints: [],
    close: 'Close.', found: { words: 'Found.', items: [] }, gossip: '',
  }))

  it('never outgrows the save, and gives up what was said before how far places came', () => {
    const { island, run, beside, again } = journey({ persons: [], secrets, stages: stages(256), finds })
    run(1)
    beside('ode')
    for (let turn = 0; turn < 256; turn++) island.talk('ode')
    // Said and stages alone still fit once the oldest of what was said is gone.
    const talked = island.exportState()
    expect(JSON.stringify(talked).length).toBeLessThanOrEqual(PLACE_BYTES)
    expect(talked.stages).toHaveLength(256)
    expect(talked.said!.length).toBeGreaterThan(0)
    expect(talked.said!.length).toBeLessThan(256)
    expect(talked.said!.at(-1)).toBe(island.living.stageLines('island/ode').at(-1)!.key)

    // Everything the world can hold: every secret, chest and find, and every fact of the island itself.
    island.player.x = spot.x; island.player.y = spot.y
    for (const secret of secrets) expect(island.search().secret).toBe(secret)
    for (const cache of SEVENFOLD_VALLEY.caches) {
      island.player.x = cache.x; island.player.y = cache.y
      island.interact(cache.id)
      while (island.cacheFull(cache)) island.interact(cache.id)
    }
    for (const who of SEVENFOLD_VALLEY.people) {
      island.player.x = who.x; island.player.y = who.y
      who.answers.forEach((_, choice) => island.answer(who.id, choice))
    }
    for (const shrine of SEVENFOLD_VALLEY.shrines) {
      island.player.x = shrine.x; island.player.y = shrine.y
      shrine.components.forEach((_, index) => island.fillSocket(shrine.id, index))
    }
    const full = island.exportState()
    expect(JSON.stringify(full).length).toBeLessThanOrEqual(PLACE_BYTES)
    expect(full.said).toEqual([])
    expect(full.opened.filter(key => key.startsWith('find:'))).toHaveLength(256)
    const loaded = again(JSON.parse(JSON.stringify(full)))
    expect([...loaded.opened].sort()).toEqual([...island.opened].sort())
    expect([...loaded.met].sort()).toEqual([...island.met].sort())
    expect([...loaded.solved].sort()).toEqual([...island.solved].sort())
    expect([...loaded.filledSockets].sort()).toEqual([...island.filledSockets].sort())
    // The oldest stages had no room left, and are still no news on loading.
    expect(full.stages!.length).toBeGreaterThan(0)
    expect(full.stages!.length).toBeLessThan(256)
    for (let check = 0; check < 3; check++) loaded.update(0.25)
    expect(news(loaded)).toEqual([])
  })

  it('keeps the newest 256 lines said, and the bounds are the same both ways', () => {
    const { island, again } = journey(EMPTY_LIVING)
    const said = Array.from({ length: 300 }, (_, index) => `ode:${999 - index}`)
    const loaded = again({ ...island.exportState(), said })
    expect(loaded.exportState().said).toEqual(said.slice(-256))
  })

  it('fits what a world remembers for itself, too', () => {
    const { island, again } = journey(EMPTY_LIVING, { learn: undefined, knows: undefined })
    const learned = Array.from({ length: 128 }, (_, index) => [`secret:s${index}`, 'x'.repeat(600)])
    const saved = again({ ...island.exportState(), learned }).exportState()
    expect(JSON.stringify(saved).length).toBeLessThanOrEqual(PLACE_BYTES)
    expect(saved.learned!.at(-1)![0]).toBe('secret:s127')
  })
})

describe('talking with someone', () => {
  /** Zed stands still until noon, then sets off for Ode's quay. */
  const walker = person({
    stops: [
      { hour: 6, world: 'island', x: START.x, y: START.y, doing: 'fishing', says: 'They bite before noon.' },
      { hour: 12, world: 'island', x: ode.x, y: ode.y, doing: 'mending', says: 'Nets, again.' },
    ],
  })

  it('keeps them where they stand until the talk is over, then they walk back to their day', () => {
    const { island, clock, beside, run } = journey({ ...EMPTY_LIVING, persons: [walker] })
    clock.seconds = AT_NOON - 1
    run(0.25)
    const zed = beside('zed')
    const stood = { x: zed.x, y: zed.y }
    island.speakingWith('zed')
    run(HOUR_SECONDS / 2)
    expect({ x: zed.x, y: zed.y }).toEqual(stood)
    expect(island.doing('zed')!.moving).toBe(false)
    expect(island.present('zed')).toBe(true)
    // A gather that lands during the talk does not move them either.
    island.setLiving({ ...EMPTY_LIVING, persons: [walker] })
    expect(island.encounters.find(place => place.id === 'zed')).toBe(zed)
    expect({ x: zed.x, y: zed.y }).toEqual(stood)
    island.player.x += 6
    expect(island.talk('zed').ok, 'they are still being spoken with').toBe(true)

    island.speakingWith(null)
    expect(island.talk('zed').ok, 'released, they are out of reach').toBe(false)
    let furthest = 0, reached = false
    for (let spent = 0; spent < 60 && !reached; spent += 0.25) {
      const before = { x: zed.x, y: zed.y }
      island.update(0.25)
      furthest = Math.max(furthest, Math.hypot(zed.x - before.x, zed.y - before.y))
      const presence = island.living.presences()[0]!
      reached = zed.x === presence.x && zed.y === presence.y
    }
    expect(reached, 'they catch up with their day').toBe(true)
    expect(furthest, 'on foot').toBeLessThanOrEqual(PERSON_SPEED * 2 * 0.25 + 1)
  })

  it('holds nobody after a load', () => {
    const { island, clock, beside, run } = journey({ ...EMPTY_LIVING, persons: [walker] })
    clock.seconds = AT_NOON - 1
    run(0.25)
    const zed = beside('zed')
    island.speakingWith('zed')
    const stood = zed.x
    clock.seconds = AT_NOON + HOUR_SECONDS / 3
    island.restoreState(island.exportState())
    expect(zed.x).not.toBe(stood)
  })

  it('works out their aside before the first thing they say, for the moment they say it', () => {
    const { island, clock, beside, run } = journey()
    run(0.25)
    const first = beside('ode')
    expect(first.aside).toBeUndefined()
    island.talk('ode')
    expect(island.takeNews().some(entry => entry.kind === 'rumour')).toBe(true)
    const member = BUILT_IN_LIVING.persons.find(candidate => candidate.who === 'island/ode')!
    expect(first.aside).toContain(member.temper)
    expect(first.aside).toContain(member.wants)
    const doings = new Set<string>()
    for (let hour = 0; hour < 24; hour++) {
      clock.seconds += HOUR_SECONDS
      run(0.25)
      if (!island.present('ode')) continue
      beside('ode')
      island.talk('ode')
      doings.add(island.doing('ode')!.doing)
      expect(first.aside).toContain(`Right now you are ${island.doing('ode')!.doing}.`)
    }
    expect(doings.size).toBeGreaterThan(1)
  })

  it('never has anyone say an empty line', () => {
    const still = journey({ ...EMPTY_LIVING, persons: [person()] })
    still.beside('zed')
    expect(still.island.talk('zed')).toMatchObject({ ok: true, message: 'Zed is busy fishing and only nods.' })

    const { island, clock, beside, run } = journey({ ...EMPTY_LIVING, persons: [walker] })
    run(0.25)
    beside('zed')
    expect(island.talk('zed').message).toBe('They bite before noon.')
    clock.seconds = AT_NOON + 2
    run(0.25)
    beside('zed')
    expect(island.talk('zed').message).toBe('Zed is on the way somewhere and only nods.')
  })
})

describe('a secret that asks for someone beside it', () => {
  it('counts them where they are drawn while a talk holds them, not where the clock has them', () => {
    const brick = BUILT_IN_LIVING.secrets.find(secret => secret.id === 'unlaid-brick')!
    const { island, clock, known, run, resident } = journey()
    known.set(rumourKey('unlaid-brick', 0), 'heard')
    const dig = (): string | undefined => { island.player.x = brick.x; island.player.y = brick.y; return island.living.search(brick.x, brick.y, 0).kind }
    // Late in his digging hours Hollis stands at the wall and the brick can be dug.
    clock.seconds = 16.9 * HOUR_SECONDS
    run(0.25)
    const hollis = resident('hollis')
    expect(Math.hypot(hollis.x - brick.x, hollis.y - brick.y)).toBeLessThan(1)
    expect(dig()).toBe('found')
    // A talk keeps him there after his day moves on: he is drawn at the wall, so he still counts.
    island.speakingWith('hollis')
    clock.seconds = 17.6 * HOUR_SECONDS
    run(0.25)
    expect(Math.hypot(hollis.x - brick.x, hollis.y - brick.y)).toBeLessThan(1)
    expect(dig()).toBe('found')
    // Let go, he walks off; once he is drawn far away he no longer counts.
    island.speakingWith(null)
    for (let spent = 0; spent < 40 && Math.hypot(hollis.x - brick.x, hollis.y - brick.y) <= 5.5; spent += 0.25) island.update(0.25)
    expect(Math.hypot(hollis.x - brick.x, hollis.y - brick.y)).toBeGreaterThan(5)
    expect(dig()).toBe('close')
  })
})

describe('new members while a world is walked', () => {
  it('says the cast changed when someone already here gets a day or a new name, not only a newcomer', () => {
    const { island } = journey(EMPTY_LIVING)
    expect(island.setLiving(EMPTY_LIVING), 'nothing changed').toBe(false)
    const day = BUILT_IN_LIVING.persons.find(candidate => candidate.who === 'island/ode')!
    expect(island.setLiving({ ...EMPTY_LIVING, persons: [day] }), 'Ode now walks a day').toBe(true)
    expect(island.setLiving({ ...EMPTY_LIVING, persons: [day] }), 'the same again').toBe(false)
    expect(island.setLiving({ ...EMPTY_LIVING, persons: [person()] }), 'a newcomer, and Ode stands still again').toBe(true)
    expect(island.setLiving({ ...EMPTY_LIVING, persons: [person({ name: 'Zedd' })] }), 'a new name').toBe(true)
  })
})

describe('a world walked out of by the spot it was walked into', () => {
  /** The Greenwood, with a way back out, and how often it was taken. */
  function wood(living: LivingContent, known = new Map<string, string>()) {
    const clock = new LivingClock()
    let left = 0
    const model = new RpgOverworld({
      has: () => true, grantRelic: () => undefined, seat: () => false, onEntrance: () => undefined, holds: () => true,
      living, clock, knows: id => known.has(id), learn: (id, text) => { known.set(id, text) }, onReturn: () => { left++ },
    }, GREENWOOD)
    const from = (): number => Math.hypot(model.player.x - GREENWOOD.start.x, model.player.y - GREENWOOD.start.y)
    /** Walks off north until well clear of the arrival spot, then back onto it. */
    const awayAndBack = (): void => {
      for (let step = 0; step < 80 && from() < 2; step++) model.update(0.05, { up: true })
      expect(from(), 'walked clear of the arrival spot').toBeGreaterThanOrEqual(2)
      for (let step = 0; step < 80 && from() > 0.5 && left === 0; step++) model.update(0.05, { down: true })
    }
    return { model, known, from, awayAndBack, left: () => left }
  }
  const atTheGate = (over: Partial<LivingSecret> = {}): LivingSecret => ({
    id: 'gate-secret', world: GREENWOOD.id, name: 'At the Gate', tier: 2, x: GREENWOOD.start.x, y: GREENWOOD.start.y, reach: 3, verb: 'wait', needs: [],
    hints: [{ by: 'greenwood/moss', text: 'Wait at the gate.', needs: [] }], close: 'Not yet.', found: { words: 'Found.', items: [] }, gossip: '', ...over,
  })

  it('leaves when the traveller walks back onto it', () => {
    const { awayAndBack, left } = wood(EMPTY_LIVING)
    awayAndBack()
    expect(left()).toBe(1)
  })

  it('waits while something heard of would give itself up there, and leaves as ever once it is found', () => {
    for (const secret of [atTheGate(), atTheGate({ needs: [{ still: 4 }] })]) {
      const { model, known, from, awayAndBack, left } = wood({ ...EMPTY_LIVING, secrets: [secret] })
      known.set(rumourKey('gate-secret', 0), 'heard')
      awayAndBack()
      expect(left(), 'the way out waited').toBe(0)
      expect(from()).toBeLessThanOrEqual(0.7)
      // Standing there as long as it asks, the secret is taken.
      for (let waited = 0; waited < 5; waited += 0.25) model.update(0.25)
      expect(model.interact()).toMatchObject({ ok: true, message: 'At the Gate' })
      // A step on the spot does not throw them out; walking off and back does.
      model.update(0.05, { down: true }); model.update(0.05, { up: true })
      expect(left()).toBe(0)
      awayAndBack()
      expect(left(), 'found, the way out is the way out again').toBe(1)
    }
  })

  it('does not wait for something not yet heard of, or not yet ready', () => {
    const unheard = wood({ ...EMPTY_LIVING, secrets: [atTheGate()] })
    unheard.awayAndBack()
    expect(unheard.left()).toBe(1)
    const early = wood({ ...EMPTY_LIVING, secrets: [atTheGate({ needs: [{ days: 9 }] })] })
    early.known.set(rumourKey('gate-secret', 0), 'heard')
    early.awayAndBack()
    expect(early.left()).toBe(1)
  })

  it('lets the Heart of the Wood be waited for at the gate, as its rumour says', () => {
    const heart = BUILT_IN_LIVING.secrets.find(secret => secret.id === 'heart-of-the-wood')!
    expect([heart.x, heart.y], 'it lies on the arrival spot itself').toEqual([GREENWOOD.start.x, GREENWOOD.start.y])
    const { model, known, from, left } = wood(BUILT_IN_LIVING)
    known.set(rumourKey('heart-of-the-wood', 1), 'heard')
    for (const id of ['hollow-toll', 'black-morel', 'ring-carp', 'owl-post', 'tarn-stars']) known.set(secretKey(id), 'found')
    // Dawn of the second day: the pond's signpost, the middle of Fernhollow, then the gate.
    model.clock.seconds = DAY_SECONDS + 5.2 * HOUR_SECONDS
    for (const [x, y] of [[27.5, 28.5], [37.5, 34.5]] as const) {
      model.player.x = x; model.player.y = y
      model.update(0.05, { left: true }); model.update(0.05, { right: true })
    }
    model.player.x = GREENWOOD.start.x; model.player.y = GREENWOOD.start.y - 2
    for (let step = 0; step < 80 && from() > 0.5 && left() === 0; step++) model.update(0.05, { down: true })
    expect(left(), 'walking onto the gate does not throw the traveller out').toBe(0)
    expect(from()).toBeLessThanOrEqual(0.7)
    expect(model.interact()).toMatchObject({ ok: true, message: 'The Heart of the Wood' })
  })
})

describe('someone away in another world', () => {
  it('does not stand in the way where they were last seen, even with a place behind them', () => {
    const crosser = person({
      stops: [
        { hour: 0, world: 'island', x: START.x + 2, y: START.y, doing: 'fishing' },
        { hour: 12, world: 'greenwood', x: 37.5, y: 48.5, doing: 'trading' },
      ],
    })
    const { island, clock, run } = journey({ ...EMPTY_LIVING, persons: [crosser] }, { seat: id => id === 'zed' })
    run(0.25)
    const zed = island.encounters.find(place => place.id === 'zed')!
    expect(island.present('zed')).toBe(true)
    expect(island.walkable(zed.x, zed.y), 'here, the way in behind them is solid').toBe(false)
    clock.seconds = 13 * HOUR_SECONDS
    run(0.25)
    expect(island.present('zed')).toBe(false)
    expect(island.walkable(zed.x, zed.y), 'gone, the ground is open').toBe(true)
  })
})

describe('a secret beside an empty plot', () => {
  it('answers with its own close line once heard of, and leaves the plot its say before that', () => {
    const plot = SEVENFOLD_VALLEY.plots[0]!
    const secret: LivingSecret = {
      id: 'plot-secret', world: 'island', name: 'Under the Plot', tier: 2, x: plot.x, y: plot.y, reach: 2, verb: 'search', needs: [{ days: 9 }],
      hints: [{ by: 'island/ode', text: 'Look by the plot.', needs: [] }], close: 'Not yet, but here.', found: { words: 'Found.', items: [] }, gossip: '',
    }
    const { island, known } = journey({ ...EMPTY_LIVING, secrets: [secret] })
    island.player.x = plot.x; island.player.y = plot.y
    expect(island.nearest()?.id).toBe(plot.id)
    expect(island.interact().message).toBe(plot.name)
    known.set(rumourKey('plot-secret', 0), 'heard')
    expect(island.interact()).toMatchObject({ ok: false, message: 'Not yet, but here.' })
    expect(island.interact(plot.id).message, 'a plot pointed at is still looked at').toBe(plot.name)
  })
})
