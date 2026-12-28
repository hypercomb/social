import { describe, expect, it } from 'vitest'
import { BUILT_IN_LIVING } from './living-built-ins.js'
import {
  CROSSING_SECONDS, DAY_SECONDS, EMPTY_LIVING, HOUR_SECONDS, LivingClock, LivingGround, LivingWorld, PERSON_SPEED, PROPS_MAX,
  phaseAt, rumourKey, secretKey,
  type LivingContent, type LivingNeed, type LivingPerson, type LivingSecret, type LivingStage, type LivingStop,
} from './living-world.js'
import { RpgOverworld, SEVENFOLD_VALLEY, islandOf, type WorldDefinition, type WorldHooks } from './rpg-overworld.js'
import { GREENWOOD } from './worlds.js'

const WORLDS: Readonly<Record<string, WorldDefinition>> = { island: SEVENFOLD_VALLEY, greenwood: GREENWOOD }
const QUARTER = HOUR_SECONDS / 4

/** A journey across both worlds: one clock, one set of things known. */
function journey() {
  const clock = new LivingClock()
  const known = new Map<string, string>()
  const hooks: WorldHooks = {
    has: () => false, grantRelic: () => undefined, seat: () => false, onEntrance: () => undefined,
    living: BUILT_IN_LIVING, clock, knows: id => known.has(id), learn: (id, text) => { known.set(id, text) },
    // The story is taken as told: every story need holds.
    holds: () => true,
  }
  const models = Object.fromEntries(Object.entries(WORLDS).map(([id, world]) => [id, new RpgOverworld(hooks, world)])) as Record<string, RpgOverworld>
  const tick = (): void => { for (const model of Object.values(models)) model.update(0.001) }
  const secretOf = (id: string): LivingSecret => BUILT_IN_LIVING.secrets.find(secret => secret.id === id)!

  /** Lets the clock run a quarter hour at a time until something is so. */
  const until = (test: () => boolean, days = 30): boolean => {
    for (let step = 0; step < days * 96; step++) {
      tick()
      if (test()) return true
      clock.seconds += QUARTER
    }
    return false
  }

  const satisfy = (needs: readonly LivingNeed[]): void => {
    for (const need of needs) {
      if ('heard' in need) { const [secret, index] = need.heard.split('.'); hear(secretOf(secret!), Number(index)) }
      else if ('secret' in need) find(secretOf(need.secret))
      else if ('stage' in need) {
        const [world, place] = need.stage.split('/')
        for (const stage of BUILT_IN_LIVING.stages.filter(candidate => candidate.world === world && candidate.place === place && candidate.step <= need.min)) satisfy(stage.needs)
      } else if ('days' in need) { while (clock.day < need.days) clock.seconds += DAY_SECONDS / 4 }
    }
  }

  /** Finds whoever gives a hint, wherever the hour has them, and talks until they let it slip. */
  const hear = (secret: LivingSecret, index: number): void => {
    const key = rumourKey(secret.id, index)
    if (known.has(key)) return
    const hint = secret.hints[index]!
    satisfy(hint.needs)
    const heard = until(() => {
      for (const model of Object.values(models)) {
        if (!model.living.rumours(hint.by).some(rumour => rumour.key === key)) continue
        const resident = model.encounters.find(place => place.kind === 'resident' && model.present(place.id)
          && model.living.person(hint.by) && model.living.presence(model.living.person(hint.by)!).here
          && Math.hypot(place.x - model.living.presence(model.living.person(hint.by)!).x, place.y - model.living.presence(model.living.person(hint.by)!).y) < 0.01
          && place.name === model.living.person(hint.by)!.name)
        if (!resident) continue
        model.player.x = resident.x; model.player.y = resident.y
        for (let turn = 0; turn < 16 && !known.has(key); turn++) model.talk(resident.id)
        if (known.has(key)) return true
      }
      return false
    })
    expect(heard, `${secret.id} hint ${index} can be heard`).toBe(true)
  }

  /** Does everything a secret asks, then searches its spot. */
  const find = (secret: LivingSecret): void => {
    if (known.has(secretKey(secret.id))) return
    satisfy(secret.needs)
    // Nothing anyone speaks of is stumbled on: the first rumour is heard before the ground gives it up.
    if (secret.hints.length && !secret.hints.some((_, index) => known.has(rumourKey(secret.id, index)))) hear(secret, 0)
    const model = models[secret.world]!
    const trail = secret.needs.find((need): need is { trail: readonly (readonly [number, number])[] } => 'trail' in need)?.trail ?? []
    const still = secret.needs.find((need): need is { still: number } => 'still' in need)?.still ?? 0
    const found = until(() => {
      for (const [x, y] of trail) { model.player.x = x; model.player.y = y; model.update(0.001) }
      model.player.x = secret.x; model.player.y = secret.y
      for (let waited = 0; waited < still + 0.5; waited += 0.25) model.update(0.25)
      // Through E itself, as a traveller presses it: whoever stands beside the spot must not be in the way.
      return model.interact().secret === secret
    })
    expect(found, `${secret.id} can be found`).toBe(true)
    expect(known.has(secretKey(secret.id))).toBe(true)
  }

  return { clock, known, models, find, hear, until, tick }
}

describe('the living world', () => {
  it('runs one clock through dawn, day, dusk and night', () => {
    expect([5, 12, 18.5, 23, 2].map(phaseAt)).toEqual(['dawn', 'day', 'dusk', 'night', 'night'])
    const clock = new LivingClock()
    expect(clock.phase).toBe('day')
    expect(clock.weather).toBe('clear')
    clock.advance(DAY_SECONDS)
    expect(clock.day).toBe(1)
    const seen = new Set<string>()
    for (let step = 0; step < 400; step++) { clock.advance(HOUR_SECONDS * 3); seen.add(clock.weather) }
    expect([...seen].sort()).toEqual(['clear', 'mist', 'rain'])
  })

  it('gives every world at least five secrets, from close at hand to all but lost', () => {
    for (const world of Object.keys(WORLDS)) {
      const secrets = BUILT_IN_LIVING.secrets.filter(secret => secret.world === world)
      expect(secrets.length, world).toBeGreaterThanOrEqual(5)
      expect(new Set(secrets.map(secret => secret.tier)), world).toEqual(new Set([1, 2, 3, 4]))
      // A deep secret asks for something learned in the other world.
      for (const secret of secrets.filter(candidate => candidate.tier >= 3)) {
        expect(secret.hints.some(hint => !hint.by.startsWith(`${world}/`)), secret.id).toBe(true)
      }
    }
    const ids = BUILT_IN_LIVING.secrets.map(secret => secret.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('stands every secret, trail and stop on ground a traveller can reach', () => {
    for (const [id, world] of Object.entries(WORLDS)) {
      const ground = new LivingGround(islandOf(world.island), world.areas.flatMap(area => area.cells))
      const reach = (x: number, y: number, within: number, what: string): void => {
        const spot = ground.snap(x, y)
        expect(Math.hypot(spot.x - x, spot.y - y), `${what} stands near ground`).toBeLessThanOrEqual(within)
        const walked = ground.route(world.start.x, world.start.y, spot.x, spot.y).length
        expect(walked > 0 || Math.hypot(spot.x - world.start.x, spot.y - world.start.y) < 1, `${what} can be walked to`).toBe(true)
      }
      for (const secret of BUILT_IN_LIVING.secrets.filter(candidate => candidate.world === id)) {
        reach(secret.x, secret.y, secret.reach - 0.5, secret.id)
        for (const need of secret.needs) if ('trail' in need) for (const [x, y] of need.trail) reach(x, y, 1, `${secret.id} trail`)
      }
      for (const person of BUILT_IN_LIVING.persons) for (const stop of person.stops.filter(candidate => candidate.world === id)) {
        reach(stop.x, stop.y, 3, `${person.id} at ${stop.hour}`)
      }
    }
  })

  it('walks everyone through a whole day without a jump, and across worlds in time', () => {
    const { clock, models, tick } = journey()
    const last = new Map<string, { x: number; y: number; here: boolean }>()
    const step = 1
    for (let second = 0; second < DAY_SECONDS * 2; second += step) {
      clock.seconds += step
      tick()
      for (const [world, model] of Object.entries(models)) for (const presence of model.living.presences()) {
        const key = `${world}:${presence.who}`
        const before = last.get(key)
        if (before?.here && presence.here) {
          expect(Math.hypot(presence.x - before.x, presence.y - before.y), `${key} at ${clock.hour.toFixed(2)}`).toBeLessThanOrEqual(PERSON_SPEED * step + 1.01)
        }
        last.set(key, { x: presence.x, y: presence.y, here: presence.here })
      }
    }
    // Someone who crosses reaches the way out before they are gone from this world.
    for (const person of BUILT_IN_LIVING.persons) person.stops.forEach((stop, index) => {
      const before = person.stops[(index - 1 + person.stops.length) % person.stops.length]!
      if (before.world === stop.world) return
      const ground = models[before.world]!.living.ground
      const via = stop.via ?? [before.x, before.y]
      expect(ground.route(before.x, before.y, via[0], via[1]).length / PERSON_SPEED, `${person.id} leaving at ${stop.hour}`).toBeLessThanOrEqual(CROSSING_SECONDS)
    })
  })

  it('has people in two worlds over a day, and never in both at once', () => {
    const { clock, models, tick } = journey()
    const seen = new Map<string, Set<string>>()
    for (let quarter = 0; quarter < 96; quarter++) {
      clock.seconds += QUARTER
      tick()
      const here = new Map<string, number>()
      for (const [world, model] of Object.entries(models)) for (const presence of model.living.presences()) {
        if (!presence.here) continue
        here.set(presence.who, (here.get(presence.who) ?? 0) + 1)
        seen.set(presence.who, (seen.get(presence.who) ?? new Set()).add(world))
      }
      for (const [who, count] of here) expect(count, who).toBe(1)
    }
    // Everyone whose day has stops in both worlds is seen in both.
    const crossers = BUILT_IN_LIVING.persons.filter(person => new Set(person.stops.map(stop => stop.world)).size > 1)
    expect(crossers.map(person => person.who.split('/')[0])).toEqual(expect.arrayContaining(['island', 'greenwood']))
    for (const person of crossers) expect([...seen.get(person.who)!].sort(), person.who).toEqual(['greenwood', 'island'])
  })

  it('stands a visitor whose name is taken here under their own world’s name', () => {
    const local = BUILT_IN_LIVING.persons.find(person => person.who === 'island/tamsin')!
    const visitor: LivingPerson = { ...local, id: 'some-visitor', who: 'greenwood/tamsin' }
    const model = new RpgOverworld({
      has: () => false, grantRelic: () => undefined, seat: () => false, onEntrance: () => undefined, living: { ...EMPTY_LIVING, persons: [local, visitor] },
    }, SEVENFOLD_VALLEY)
    expect(model.encounters.some(place => place.id === 'greenwood-tamsin')).toBe(true)
  })

  it('keeps a still world still when it is given no members', () => {
    const model = new RpgOverworld({ has: () => false, grantRelic: () => undefined, seat: () => false, onEntrance: () => undefined })
    const ode = model.encounters.find(place => place.id === 'ode')!
    model.update(600)
    expect([ode.x, ode.y]).toEqual([87, 143])
    expect(model.search().message).toMatch(/^Explore the world/)
  })

  it('lets a secret go only when what it asks for holds', () => {
    const { clock, models, known } = journey()
    const island = models['island']!
    const bell = BUILT_IN_LIVING.secrets.find(secret => secret.id === 'drowned-bell')!
    island.player.x = bell.x; island.player.y = bell.y
    clock.seconds = 12 * HOUR_SECONDS
    for (let waited = 0; waited < 6; waited += 0.25) island.update(0.25)
    expect(island.search().message).toMatch(/Nothing is hidden here/)
    known.set(rumourKey('drowned-bell', 0), 'heard')
    expect(island.search().message).toBe(bell.close)
    clock.seconds = DAY_SECONDS + 5.5 * HOUR_SECONDS
    island.update(0.25, { left: true })
    expect(island.search().secret, 'moving breaks the stillness').toBeUndefined()
    for (let waited = 0; waited < 5; waited += 0.25) island.update(0.25)
    expect(island.search().secret).toBe(bell)
    expect(island.search().secret, 'a secret is found once').toBeUndefined()
  })

  it('can find every secret of both worlds, the hardest last', () => {
    const { find, known, models } = journey()
    const ordered = [...BUILT_IN_LIVING.secrets].sort((a, b) => a.tier - b.tier)
    for (const secret of ordered) find(secret)
    for (const secret of BUILT_IN_LIVING.secrets) expect(known.has(secretKey(secret.id)), secret.id).toBe(true)
    for (const model of Object.values(models)) expect(model.secretNotes().every(note => note.state === 'found')).toBe(true)
  }, 120_000)

  it('grows its places as secrets are found, and says so once', () => {
    const { find, models, clock } = journey()
    const island = models['island']!
    island.update(1)
    expect(island.living.step('island/saltmere')).toBe(0)
    clock.seconds += DAY_SECONDS
    island.update(1)
    expect(island.living.step('island/saltmere')).toBe(1)
    expect(island.takeNews().map(news => news.title)).toContain('The Drying Yards')
    island.update(1)
    expect(island.takeNews().filter(news => news.kind === 'stage')).toEqual([])
    find(BUILT_IN_LIVING.secrets.find(secret => secret.id === 'eel-stone')!)
    island.update(1)
    expect(island.living.step('island/saltmere')).toBe(2)
    expect(island.living.props().filter(prop => prop.look === 'lantern-post').length).toBeGreaterThanOrEqual(3)
    // The stage a save remembers is not announced again.
    const again = new RpgOverworld({ ...island.hooks }, SEVENFOLD_VALLEY)
    again.restoreState(island.exportState())
    again.update(1)
    expect(again.takeNews().filter(news => news.kind === 'stage')).toEqual([])
  })

  it('fills a chest again once something has changed', () => {
    const { models, clock } = journey()
    const island = models['island']!
    const pond = island.encounters.find(place => place.id === 'pond-cache')!
    if (pond.kind !== 'cache') throw new Error('pond-cache is a cache')
    island.player.x = pond.x; island.player.y = pond.y
    expect(island.interact().fresh).toBe(true)
    expect(island.cacheFull(pond)).toBe(false)
    clock.seconds += DAY_SECONDS
    expect(island.cacheFull(pond)).toBe(true)
    const again = island.interact()
    expect(again.message).toBe('The Heron’s Leavings')
    expect(island.cacheFull(pond)).toBe(false)
    const restored = new RpgOverworld({ ...island.hooks }, SEVENFOLD_VALLEY)
    restored.restoreState(island.exportState())
    expect(restored.cacheFull(pond)).toBe(false)
  })

  it('has people say what is new before what they always say', () => {
    const { models } = journey()
    const island = models['island']!
    const ode = island.encounters.find(place => place.id === 'ode')!
    island.player.x = ode.x; island.player.y = ode.y
    const first = island.talk('ode')
    expect(first.message).toMatch(/flat stone on the bay/)
    // A rumour is said to have been let slip, and never names what it is about.
    const news = island.takeNews().find(entry => entry.kind === 'rumour')
    expect(news?.title).toBe('Ode let something slip')
    expect(`${news?.title} ${news?.text}`).not.toMatch(/Eel Stone/)
    expect(island.secretNotes().find(note => note.secret.id === 'eel-stone')!.state).toBe('rumoured')
    expect(island.talk('ode').message).not.toBe(first.message)
  })
})

const GROUNDS = Object.fromEntries(Object.entries(WORLDS).map(([id, world]) =>
  [id, new LivingGround(islandOf(world.island), world.areas.flatMap(area => area.cells))])) as Record<string, LivingGround>

/** One world over any member set, with the things known in plain sight. */
function lone(content: Partial<LivingContent>, world = 'island') {
  const clock = new LivingClock(), known = new Set<string>()
  const living = new LivingWorld(world, GROUNDS[world]!, clock, { knows: id => known.has(id), holds: () => true }, { ...EMPTY_LIVING, ...content })
  return { clock, known, living }
}
const stageOf = (place: string, step: number, needs: readonly LivingNeed[], more: Partial<LivingStage> = {}): LivingStage =>
  ({ id: `${place}-${step}`, world: 'island', place, step, name: 'A step', needs, arrives: 'It came.', props: [], lines: [], ...more })
const STEPS = Array.from({ length: 12 }, (_, index) => index + 1)

describe('places that ask for places', () => {
  it('works out members that ask for themselves over and over in no time', () => {
    const own = STEPS.map(step => stageOf('aa', step, step === 1 ? [] : Array.from({ length: 8 }, () => ({ stage: 'island/aa', min: 1 }))))
    const chain = ['zz0', 'zz1', 'zz2', 'zz3', 'zz4', 'zz5'].flatMap((place, index) =>
      STEPS.map(step => stageOf(place, step, index === 5 ? [] : Array.from({ length: 8 }, () => ({ stage: `island/zz${index + 1}`, min: 1 })))))
    const { living } = lone({ stages: [...own, ...chain] })
    // The bound is wide for a loaded machine; the unshared walk took minutes.
    const from = performance.now()
    expect(living.step('island/aa')).toBe(12)
    expect(living.step('island/zz0')).toBe(12)
    living.standings(); living.props()
    expect(performance.now() - from).toBeLessThan(250)
  })

  it('climbs a whole chain where each step asks for the one before', () => {
    const { living } = lone({ stages: STEPS.map(step => stageOf('aa', step, step === 1 ? [] : [{ stage: 'island/aa', min: step - 1 }])) })
    expect(living.step('island/aa')).toBe(12)
  })

  it('ends a circle, and lets two places grow in turn whichever is asked first', () => {
    const circle = lone({ stages: [
      stageOf('aa', 1, [{ stage: 'island/bb', min: 1 }]), stageOf('bb', 1, [{ stage: 'island/aa', min: 1 }]),
      stageOf('cc', 1, [{ stage: 'island/cc', min: 1 }]),
    ] }).living
    expect(['aa', 'bb', 'cc'].map(place => circle.step(`island/${place}`))).toEqual([0, 0, 0])
    const turns = [
      stageOf('aa', 1, []), stageOf('aa', 2, [{ stage: 'island/bb', min: 1 }]), stageOf('aa', 3, [{ stage: 'island/bb', min: 2 }]),
      stageOf('bb', 1, []), stageOf('bb', 2, [{ stage: 'island/aa', min: 2 }]),
    ]
    for (const stages of [turns, [...turns].reverse()]) {
      const { living } = lone({ stages })
      expect([living.step('island/aa'), living.step('island/bb')]).toEqual([3, 2])
      expect(Object.fromEntries(living.standings().map(standing => [standing.place, standing.step]))).toEqual({ aa: 3, bb: 2 })
    }
  })

  it('stands up only so many props, the first in order', () => {
    const stages = STEPS.map(step => stageOf('aa', step, [], { props: STEPS.map(at => ({ look: 'bonfire' as const, x: step, y: at })) }))
    const { living } = lone({ stages })
    expect(living.props()).toEqual(stages.flatMap(stage => stage.props).slice(0, PROPS_MAX))
    expect(PROPS_MAX).toBe(96)
    // What the game itself leaves is never cut short.
    for (const world of Object.keys(WORLDS)) {
      expect(BUILT_IN_LIVING.stages.filter(stage => stage.world === world).flatMap(stage => stage.props).length, world).toBeLessThanOrEqual(PROPS_MAX)
    }
  })

  it('tells one stage line from another by its seat, not its id', () => {
    const lines = [{ by: 'island/ode', text: 'Look at that.' }]
    const { living } = lone({ stages: [stageOf('aa', 1, [], { id: 'same', lines }), stageOf('bb', 1, [], { id: 'same', lines })] })
    expect(living.stageLines('island/ode').map(line => line.key)).toEqual(['stage:island/aa#1:0', 'stage:island/bb#1:0'])
  })
})

describe('trails, rumours and gossip', () => {
  it('loses a trail when its world went unwalked past the hour', () => {
    const secret = BUILT_IN_LIVING.secrets.find(candidate => candidate.needs.some(need => 'trail' in need) && candidate.needs.some(need => 'phase' in need))!
    const trail = secret.needs.flatMap(need => 'trail' in need ? [need.trail] : [])[0]!
    const phases = secret.needs.flatMap(need => 'phase' in need ? [need.phase] : [])[0]!
    const { clock, living } = lone({ secrets: [{ ...secret, hints: [], needs: secret.needs.filter(need => 'trail' in need || 'phase' in need) }] }, secret.world)
    while (!phases.includes(clock.phase)) clock.advance(HOUR_SECONDS / 4)
    const walk = (): void => { for (const [x, y] of trail) living.track(x, y) }
    walk()
    expect(living.trailProgress(secret)).toBe(trail.length)
    clock.advance(HOUR_SECONDS / 2)
    expect(living.search(secret.x, secret.y, 0).kind, 'a short visit elsewhere keeps it').toBe('found')
    living.track(0, 0)
    expect(living.trailProgress(secret)).toBe(trail.length)
    // A whole day in another world: the same hour, but not the same night.
    clock.advance(DAY_SECONDS)
    expect(living.search(secret.x, secret.y, 0).kind).toBe('nothing')
    living.track(0, 0)
    expect(living.trailProgress(secret)).toBe(0)
    walk()
    expect(living.search(secret.x, secret.y, 0).kind).toBe('found')
  })

  it('takes a found secret as an answer to any rumour of it', () => {
    const { known, living } = lone({})
    const needs: LivingNeed[] = [{ heard: 'some-bell.1' }]
    expect(living.holds(needs)).toBe(false)
    known.add(secretKey('some-bell-tower'))
    expect(living.holds(needs)).toBe(false)
    known.add(secretKey('some-bell'))
    expect(living.holds(needs)).toBe(true)
  })

  it('has gossip told by two people it is not about and who gave no hint', () => {
    for (const [world, definition] of Object.entries(WORLDS)) {
      const { known, living } = lone(BUILT_IN_LIVING, world)
      const model = new RpgOverworld({ has: () => false, grantRelic: () => undefined, seat: () => false, onEntrance: () => undefined, living: BUILT_IN_LIVING }, definition)
      const everyone = model.living.persons.map(person => person.who)
      for (const secret of living.secrets) known.add(secretKey(secret.id))
      for (const order of [everyone, [...everyone].sort()]) for (const secret of living.secrets.filter(candidate => candidate.gossip)) {
        const tellers = order.filter(who => living.gossip(who, order).some(line => line.key === `gossip:${secret.id}`))
        const free = order.filter(who => !secret.hints.some(hint => hint.by === who) && !secret.gossip.includes(living.person(who)!.name))
        expect(tellers.length, secret.id).toBe(Math.min(2, free.length))
        for (const who of tellers) expect(free, `${secret.id} told by ${who}`).toContain(who)
      }
    }
    // Someone the world has without a member of their own is known by their resident name.
    const about = { ...BUILT_IN_LIVING.secrets[0]!, id: 'some-thing', world: 'island', hints: [], gossip: 'Old Nan found it.' }
    const { known, living } = lone({ secrets: [about] })
    known.add(secretKey(about.id))
    expect(living.gossip('island/nan', ['island/nan'])).toEqual([])
    expect(living.gossip('island/bo', ['island/nan', 'island/bo'])).toHaveLength(1)
  })
})

describe('people with too far to go', () => {
  const personOf = (stops: readonly LivingStop[]): LivingPerson =>
    ({ id: 'runner', who: 'island/runner', name: 'Runner', role: 'Runner', color: '#aabbcc', temper: 'Quick.', wants: 'To arrive.', lines: [], stops })
  const far = [[183, 97], [84.5, 141.5]] as const

  it('hurries, and is there as the next stop begins', () => {
    const stops: LivingStop[] = [
      { hour: 9, world: 'island', x: far[0][0], y: far[0][1], doing: 'idle' },
      { hour: 10, world: 'island', x: far[1][0], y: far[1][1], doing: 'idle' },
      { hour: 10.5, world: 'island', x: far[0][0], y: far[0][1], doing: 'idle' },
    ]
    const { clock, living } = lone({ persons: [personOf(stops)] })
    const person = living.persons[0]!, step = 0.25
    const longest = GROUNDS['island']!.route(...far[1], ...far[0]).length
    expect(longest / PERSON_SPEED).toBeGreaterThan(HOUR_SECONDS)
    const pace = longest / (HOUR_SECONDS / 2) * step + 0.01
    let before = living.presence(person)
    for (let at = 0; at < DAY_SECONDS; at += step) {
      clock.advance(step)
      const now = living.presence(person)
      expect(Math.hypot(now.x - before.x, now.y - before.y), `at ${clock.hour.toFixed(2)}`).toBeLessThanOrEqual(pace)
      before = now
    }
    for (const [hour, [x, y]] of [[10.4999, far[1]], [20, far[0]]] as const) {
      clock.seconds = DAY_SECONDS + hour * HOUR_SECONDS
      const spot = GROUNDS['island']!.snap(x, y), at = living.presence(person)
      expect(Math.hypot(at.x - spot.x, at.y - spot.y), `at ${hour}`).toBeLessThan(0.1)
    }
  })

  it('hurries across worlds too, never in both and never out of nowhere', () => {
    const gate = BUILT_IN_LIVING.persons.flatMap(person => person.stops).find(stop => stop.world === 'greenwood' && stop.via && stop.from)!
    const stops: LivingStop[] = [
      { hour: 9, world: 'island', x: far[0][0], y: far[0][1], doing: 'idle' },
      { hour: 12, world: 'greenwood', x: 21.5, y: 25.5, doing: 'idle', via: gate.via!, from: gate.from! },
      { hour: 13, world: 'island', x: far[0][0], y: far[0][1], doing: 'idle', via: gate.from!, from: gate.via! },
      { hour: 14, world: 'island', x: far[1][0], y: far[1][1], doing: 'idle' },
    ]
    const clock = new LivingClock()
    const facts = { knows: () => false, holds: () => true }
    const worlds = Object.keys(WORLDS).map(world => new LivingWorld(world, GROUNDS[world]!, clock, facts, { ...EMPTY_LIVING, persons: [personOf(stops)] }))
    const ends: Record<string, (readonly [number, number])[]> = { island: [gate.via!], greenwood: [gate.from!] }
    const last = worlds.map(living => living.presence(living.persons[0]!))
    const step = 0.05
    for (let at = 0; at < DAY_SECONDS; at += step) {
      clock.advance(step)
      const now = worlds.map(living => living.presence(living.persons[0]!))
      expect(now.filter(presence => presence.here).length).toBeLessThanOrEqual(1)
      now.forEach((presence, index) => {
        const before = last[index]!, world = worlds[index]!.world, when = `${world} at ${clock.hour.toFixed(3)}`
        if (before.here && presence.here) expect(Math.hypot(presence.x - before.x, presence.y - before.y), when).toBeLessThan(2)
        // They come and go only by the way between the worlds.
        else if (before.here !== presence.here) {
          const seen = before.here ? before : presence
          const near = ends[world]!.map(([x, y]) => { const spot = GROUNDS[world]!.snap(x, y); return Math.hypot(seen.x - spot.x, seen.y - spot.y) })
          expect(Math.min(...near), when).toBeLessThan(2)
        }
        last[index] = presence
      })
    }
  })
})
