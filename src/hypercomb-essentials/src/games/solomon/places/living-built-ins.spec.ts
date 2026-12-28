import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { islandTerrainAt } from './island.js'
import { BUILT_IN_LIVING } from './living-built-ins.js'
import {
  FIND_MEANING, PERSON_MEANING, SECRET_MEANING, STAGE_MEANING,
  draftLivingMember, livingSeatOf, readLivingMember, writeLivingMember, type LivingMeaning, type LivingValue,
} from './living-members.js'
import { HOUR_SECONDS, LivingClock, LivingGround, LivingWorld, type LivingPerson, type LivingRoute, type LivingSecret } from './living-world.js'
import { SEVENFOLD_VALLEY, islandOf, type WorldDefinition } from './rpg-overworld.js'
import { GREENWOOD } from './worlds.js'

const WORLDS: Readonly<Record<string, WorldDefinition>> = { island: SEVENFOLD_VALLEY, greenwood: GREENWOOD }
const GROUND = Object.fromEntries(Object.entries(WORLDS).map(([id, world]) =>
  [id, new LivingGround(islandOf(world.island), world.areas.flatMap(area => area.cells))])) as Record<string, LivingGround>
const { persons, secrets, stages, finds } = BUILT_IN_LIVING
/** The trail reach of places/living-world.ts, and how close `beside` is. */
const TRAIL_REACH = 1.6, BESIDE_REACH = 5

const secretOf = (id: string): LivingSecret => secrets.find(secret => secret.id === id)!
const personOf = (who: string): LivingPerson => persons.find(person => person.who === who)!
const trailOf = (secret: LivingSecret): readonly (readonly [number, number])[] =>
  secret.needs.flatMap(need => 'trail' in need ? [...need.trail] : [])
const terrain = (world: string, x: number, y: number): string => islandTerrainAt(GROUND[world]!.island, Math.floor(x), Math.floor(y))
/** A world with nothing known, at an hour of the first day. */
function at(world: string, hour: number): LivingWorld {
  const clock = new LivingClock()
  clock.seconds = hour * HOUR_SECONDS
  return new LivingWorld(world, GROUND[world]!, clock, { knows: () => false, holds: () => true }, BUILT_IN_LIVING)
}
/** How close a walk comes to a spot. */
function passes(route: LivingRoute, x: number, y: number): number {
  let best = Infinity
  for (let index = 0; index < route.along.length; index++) best = Math.min(best, Math.hypot(route.points[index * 2]! - x, route.points[index * 2 + 1]! - y))
  return best
}
/** The hours of a day, to the tenth, at which someone is within reach of a spot. */
function hoursBeside(who: string, secret: LivingSecret): number[] {
  const hours: number[] = []
  for (let tenth = 0; tenth < 240; tenth++) {
    const presence = at(secret.world, tenth / 10).presence(personOf(who))
    if (presence.here && Math.hypot(presence.x - secret.x, presence.y - secret.y) <= BESIDE_REACH) hours.push(tenth / 10)
  }
  return hours
}

describe('what the build leaves in the living world', () => {
  it('stands no prop on a stop, a path, water, another prop or anything built there', () => {
    for (const [world, definition] of Object.entries(WORLDS)) {
      const props = stages.filter(stage => stage.world === world).flatMap(stage => stage.props.map(prop => ({ ...prop, stage: stage.id })))
      const stops = persons.flatMap(person => person.stops.filter(stop => stop.world === world)
        .map(stop => ({ ...GROUND[world]!.snap(stop.x, stop.y), what: `${person.id} at ${stop.hour}` })))
      const built = [...definition.signs, ...definition.caches, ...definition.doors, ...definition.shrines, ...definition.plots, ...definition.people]
        .map(place => ({ x: place.x, y: place.y, what: place.id }))
      props.forEach((prop, index) => {
        const name = `${prop.stage} ${prop.look} (${prop.x}, ${prop.y})`
        expect(GROUND[world]!.walkable(Math.floor(prop.x), Math.floor(prop.y)), `${name} is on ground`).toBe(true)
        expect(['path', 'bridge'], name).not.toContain(terrain(world, prop.x, prop.y))
        const others = props.slice(index + 1).map(other => ({ x: other.x, y: other.y, what: `${other.stage} ${other.look}` }))
        for (const other of [...stops, ...built, ...others]) {
          expect(Math.hypot(prop.x - other.x, prop.y - other.y), `${name} and ${other.what}`).toBeGreaterThanOrEqual(1)
        }
      })
    }
  })

  it('never has two people of one name in one world', () => {
    for (const [world, definition] of Object.entries(WORLDS)) {
      const living = new Set(persons.map(person => person.who))
      const always = [...definition.people, ...definition.residents].filter(place => !living.has(`${world}/${place.id}`)).map(place => place.name)
      for (let twelfth = 0; twelfth < 24 * 12; twelfth++) {
        const names = [...always, ...at(world, twelfth / 12).presences().filter(presence => presence.here).map(presence => presence.person.name)]
        expect(new Set(names).size, `${world} at ${(twelfth / 12).toFixed(2)}: ${[...names].sort().join(', ')}`).toBe(names.length)
      }
    }
  })

  it('still has someone come out of the Greenwood in the afternoon', () => {
    const out = at('island', 16.5).presence(personOf('greenwood/bracken'))
    expect([out.here, out.doing]).toEqual([true, 'trading'])
    expect(at('greenwood', 16.5).presence(personOf('greenwood/bracken')).here).toBe(false)
  })

  it('lays every trail along the way its rumour sends a traveller', () => {
    // The legs each rumour describes, in order: out of the square, to the spot searched.
    const ways: Readonly<Record<string, readonly (readonly [number, number])[]>> = {
      'white-stag': [[74.5, 57.5], [50.5, 84.5]],
      'heart-of-the-wood': [[27.5, 28.5], [37.5, 34.5], [36.5, 47.5]],
    }
    const trailed = secrets.filter(secret => trailOf(secret).length)
    expect(trailed.map(secret => secret.id).sort()).toEqual(Object.keys(ways).sort())
    for (const secret of trailed) {
      const legs = ways[secret.id]!, ground = GROUND[secret.world]!
      const walked = legs.slice(1).map((to, index) => ground.route(legs[index]![0], legs[index]![1], to[0], to[1]))
      let from = 0
      for (const [x, y] of trailOf(secret)) {
        // Well inside the reach, so either side of the road will do.
        const leg = walked.findIndex((route, index) => index >= from && passes(route, x, y) <= TRAIL_REACH - 0.5)
        expect(leg, `${secret.id} passes (${x}, ${y})`).toBeGreaterThanOrEqual(from)
        from = leg
      }
    }
  })

  it('walks the white stag’s way on either side of the road out of Lanternwick', () => {
    const secret = secretOf('white-stag'), first = trailOf(secret)[0]!
    for (const x of [72.05, 72.5, 72.95]) {
      const world = at('island', 18.5)
      for (let y = 60.5; y <= first[1] + 2; y += 0.1) world.track(x, y)
      expect(world.trailProgress(secret), `walking at x ${x}`).toBe(1)
    }
  })

  it('sends a traveller to the hidden seam by a way that goes there', () => {
    const secret = secretOf('hidden-seam'), ground = GROUND['island']!
    const plot = SEVENFOLD_VALLEY.plots.find(place => place.id === 'cliff-plot')!
    const said = secret.hints[0]!.text
    expect(said).toMatch(/pass road to its end, the cliffside plot/)
    expect(said).toMatch(/east and south/)
    // The way from the smith's town does go by the plot, and on from it lies east and south.
    expect(passes(ground.route(184.5, 96.5, secret.x, secret.y), plot.x, plot.y)).toBeLessThan(4)
    expect(secret.x).toBeGreaterThan(plot.x)
    expect(secret.y).toBeGreaterThan(plot.y)
    expect(ground.route(plot.x, plot.y, secret.x, secret.y).length).toBeLessThan(80)
    // Early in the afternoon the smith is digging on the spot.
    for (const hour of [14, 15, 15.9]) {
      const veya = at('island', hour).presence(personOf('island/veya'))
      expect([veya.doing, Math.hypot(veya.x - secret.x, veya.y - secret.y) < secret.reach], `Veya at ${hour}`).toEqual(['digging', true])
    }
  })

  it('keeps Brannoch by the lamp from nightfall until after midnight', () => {
    const hours = hoursBeside('island/brannoch', secretOf('lamp-that-stays'))
    for (let half = 40; half <= 48; half++) expect(hours, `${half / 2}`).toContain((half / 2) % 24)
  })

  it('digs for the unlaid brick beside Hollis, through the afternoon', () => {
    const secret = secretOf('unlaid-brick')
    expect(secret.needs).toContainEqual({ beside: 'island/hollis' })
    const hours = hoursBeside('island/hollis', secret)
    for (let hour = 13; hour < 17; hour++) expect(hours, `${hour}`).toContain(hour)
  })

  it('asks an hour, a weather or company of everything well hidden', () => {
    for (const secret of secrets.filter(candidate => candidate.tier === 2)) {
      expect(secret.needs.some(need => 'phase' in need || 'weather' in need || 'beside' in need), secret.id).toBe(true)
    }
  })

  it('says nothing at a stop that its secret’s gossip then denies', () => {
    const says = (who: string): string => personOf(who).stops.map(stop => stop.says ?? '').join(' ')
    expect(secretOf('unlaid-brick').gossip).not.toMatch(/stopped digging/)
    expect(says('island/hollis')).not.toMatch(/mean to know where/)
    expect(secretOf('white-stag').gossip).not.toMatch(/unstrung her bow/)
    expect(says('island/veya')).not.toMatch(/nearly out of it|somewhere/)
    expect(says('greenwood/bracken')).not.toMatch(/never see where it sets down/)
    expect(says('greenwood/wick')).not.toMatch(/nearly had it/)
  })

  it('counts what a chest holds as its words do', () => {
    const heron = finds.find(find => find.id === 'pond-heron')!
    expect(heron.lore).toMatch(/two bright things/)
    expect(heron.items).toHaveLength(2)
  })

  it('is made of members like anyone’s, each in a seat of its own', () => {
    const families: readonly (readonly [LivingMeaning, readonly LivingValue[]])[] =
      [[PERSON_MEANING, persons], [SECRET_MEANING, secrets], [STAGE_MEANING, stages], [FIND_MEANING, finds]]
    for (const [meaning, values] of families) {
      for (const value of values) {
        const reading = readLivingMember(writeLivingMember(meaning, value))
        expect(reading.ok ? reading.value : reading.code, value.id).toEqual(value)
      }
      expect(new Set(values.map(value => livingSeatOf(meaning, value))).size, meaning).toBe(values.length)
    }
  })

  it('documents an example person anyone can add beside them', () => {
    const page = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../../../../documentation/solomon-living-world.md'), 'utf8').replace(/\r\n/g, '\n')
    const blocks = [...page.matchAll(/^```[a-z]*\n([\s\S]*?)^```$/gm)].map(match => match[1]!)
    const example = blocks.find(block => block.startsWith('solomon:world-person 1'))!
    const reading = draftLivingMember(example)
    if (!reading.ok) throw new Error(`the documented example is refused: ${reading.code}`)
    const seat = livingSeatOf(PERSON_MEANING, reading.value)
    expect(persons.map(person => livingSeatOf(PERSON_MEANING, person))).not.toContain(seat)
    expect(persons.map(person => person.id)).not.toContain(reading.value.id)
    // The crossing stop shown after it reads as a stop too.
    const crossing = JSON.parse(blocks.find(block => block.includes('"via"'))!) as LivingPerson['stops'][number]
    const crosser = { ...(reading.value as LivingPerson), stops: [crossing] }
    expect(draftLivingMember(`${PERSON_MEANING} 1\n${JSON.stringify(crosser)}`).ok).toBe(true)
    // The trail in the needs table is the one the build carries.
    expect(page).toContain(`{"trail":${JSON.stringify(trailOf(secretOf('white-stag')))}}`)
  })
})
