// The scenes and the new island ways as entrances: seated by the story,
// walked by a place path, saved and restored, and left the way you came.
import { describe, expect, it } from 'vitest'
import { chamberEntrances, islandEntrances, sceneEntrances } from './entrance.js'
import { ISLAND_WAY_AREAS, ISLAND_WAY_DOORS, ISLAND_WAY_SEATS } from './island-ways.js'
import { PlacePath, entranceKey, routeTo, seatAt, splitEntranceKey, validateStory } from './place.js'
import { ISLAND_PLACE, PLACES } from './places.js'
import { RpgOverworld, SEVENFOLD_VALLEY, type WorldHooks } from './rpg-overworld.js'
import { SCENES, SCENE_STORY, sceneById } from './scenes.js'
import { ROOT_PLACE, STORY } from './story.js'
import { CHAMBERS } from './chamber-places.js'

const restore = (raw: unknown): PlacePath => PlacePath.restore(raw, STORY, PLACES, ROOT_PLACE, () => true)

describe('the scenes in the story', () => {
  it('validates clean, and every scene is a scene place in the catalog', () => {
    expect(validateStory(STORY, PLACES, ROOT_PLACE)).toEqual([])
    for (const scene of SCENES) {
      expect(PLACES.get(scene.id)).toMatchObject({ kind: 'scene', entrances: scene.spots.map(spot => spot.id), arrivals: [{ id: 'view', name: scene.name }] })
      expect(sceneById(scene.id)).toBe(scene)
    }
    expect(sceneById('nowhere')).toBeNull()
  })

  it('appends the scene rows last, after every older seat', () => {
    expect(STORY.slice(-SCENE_STORY.length)).toEqual(SCENE_STORY)
    expect(STORY.slice(-SCENE_STORY.length - ISLAND_WAY_SEATS.length, -SCENE_STORY.length)).toEqual(ISLAND_WAY_SEATS)
  })

  it('seats the lookout behind the Spine Stair, the chart room behind the chart-house door, the painting behind its frame', () => {
    expect(seatAt(STORY, 'island/spine-stair')?.place).toBe('solomons-kingdom-lookout')
    expect(seatAt(STORY, 'island/chart-door')?.place).toBe('solomons-kingdom-chart-room')
    expect(seatAt(STORY, 'solomons-kingdom-chart-room/painting')?.place).toBe('solomons-kingdom-painting')
    expect(seatAt(STORY, 'island/deer-track')?.place).toBe('hollow-grove')
  })

  it('never seats the Tower from a picture, and never a place behind a gate', () => {
    for (const seat of SCENE_STORY) {
      expect(PLACES.get(seat.place)?.kind, seat.entrance).not.toBe('tower')
      expect(PLACES.get(seat.place)?.kind, seat.entrance).not.toBe('labyrinth')
    }
  })

  it('every seated spot and new way survives enter, save and restore', () => {
    const targets = new Set([...SCENE_STORY, ...ISLAND_WAY_SEATS].map(seat => seat.place))
    for (const target of targets) {
      const route = routeTo(STORY, PLACES, ROOT_PLACE, target)
      expect(route, target).not.toBeNull()
      const path = PlacePath.root(ROOT_PLACE)
      for (const step of route!.slice(1)) path.enter(step.via!, step.place)
      const saved = JSON.parse(JSON.stringify(path.toJSON()))
      expect(restore(saved).toJSON(), target).toEqual(path.toJSON())
    }
    // A path that walks through each seated spot, one by one.
    for (const seat of SCENE_STORY) {
      const host = splitEntranceKey(seat.entrance)!.place
      const route = routeTo(STORY, PLACES, ROOT_PLACE, host)!
      const steps = [...route, { place: seat.place, via: seat.entrance }]
      if (new Set(steps.map(step => step.place)).size !== steps.length) continue
      expect(restore(steps).toJSON(), seat.entrance).toEqual(steps)
    }
  })

  it('goes down to the painting through the chart room', () => {
    expect(routeTo(STORY, PLACES, ROOT_PLACE, 'solomons-kingdom-painting')?.map(step => step.via))
      .toEqual([null, 'island/chart-door', 'solomons-kingdom-chart-room/painting'])
    expect(routeTo(STORY, PLACES, ROOT_PLACE, 'solomons-kingdom-lookout')?.map(step => step.via)).toEqual([null, 'island/spine-stair'])
  })

  it('leaving a place you entered through a spot comes out at that spot', () => {
    const path = PlacePath.root(ROOT_PLACE)
    path.enter('island/chart-door', 'solomons-kingdom-chart-room')
    path.enter('solomons-kingdom-chart-room/pin-wayfarer', 'wet-steps')
    const via = path.steps[path.depth - 1]!.via!
    path.leaveTo(path.depth - 2)
    expect(path.here.place).toBe('solomons-kingdom-chart-room')
    expect(splitEntranceKey(via)).toEqual({ place: 'solomons-kingdom-chart-room', entrance: 'pin-wayfarer' })
  })
})

describe('entrances, one shape', () => {
  const seated = (host: string) => (id: string): boolean => seatAt(STORY, entranceKey(host, id)) !== null

  it('lists the island ways with their looks, and only names entrances the island declares', () => {
    const entrances = islandEntrances(SEVENFOLD_VALLEY, seated('island'))
    const by = new Map(entrances.map(entrance => [entrance.key, entrance]))
    expect(by.get('island/spine-stair')).toEqual({ key: 'island/spine-stair', way: 'push', look: 'pass', name: 'The Spine Stair' })
    expect(by.get('island/chart-door')).toMatchObject({ way: 'push', look: 'door' })
    expect(by.get('island/solomons-kingdom-tower')).toMatchObject({ way: 'push', look: 'tower' })
    expect(by.get('island/deer-track')).toMatchObject({ way: 'area', look: 'trail' })
    expect(by.get('island/valley-grove')).toMatchObject({ way: 'area', look: 'grove' })
    expect(by.get('island/wayfarer-cavern')).toMatchObject({ way: 'push', look: 'cave' })
    expect(by.get('island/dawn-shrine')).toMatchObject({ way: 'push', look: 'shrine' })
    // A seated signpost leads in; an unseated one is only a signpost.
    expect(by.get('island/valley-east-sign')).toMatchObject({ way: 'push', look: 'thing' })
    expect(by.has('island/valley-south-sign')).toBe(false)
    for (const entrance of entrances) expect(ISLAND_PLACE.entrances).toContain(splitEntranceKey(entrance.key)!.entrance)
    for (const way of [...ISLAND_WAY_DOORS, ...ISLAND_WAY_AREAS]) expect(by.has(entranceKey('island', way.id)), way.id).toBe(true)
  })

  it('lists every spot of a scene as a spot', () => {
    for (const scene of SCENES) {
      const entrances = sceneEntrances(scene)
      expect(entrances.map(entrance => entrance.key)).toEqual(scene.spots.map(spot => `${scene.id}/${spot.id}`))
      expect(new Set(entrances.map(entrance => `${entrance.way}:${entrance.look}`))).toEqual(new Set(['spot:spot']))
    }
  })

  it('lists a chamber\'s stairs always and its things only when seated', () => {
    const house = CHAMBERS.find(chamber => chamber.id === 'chandler-house')!
    expect(chamberEntrances(house, () => false).map(entrance => entrance.key)).toContain('chandler-house/trapdoor')
    expect(chamberEntrances(house, () => false).find(entrance => entrance.key === 'chandler-house/trapdoor')?.look).toBe('trapdoor')
    const grove = CHAMBERS.find(chamber => chamber.id === 'hollow-grove')!
    expect(chamberEntrances(grove, () => false).some(entrance => entrance.key === 'hollow-grove/bark-marks')).toBe(false)
    const marks = chamberEntrances(grove, id => id === 'bark-marks').find(entrance => entrance.key === 'hollow-grove/bark-marks')
    expect(marks).toMatchObject({ way: 'push', look: 'thing' })
    for (const chamber of CHAMBERS) {
      for (const entrance of chamberEntrances(chamber, () => true)) expect(PLACES.get(chamber.id)?.entrances).toContain(splitEntranceKey(entrance.key)!.entrance)
    }
  })
})

describe('the Spine Stair on foot', () => {
  it('a push enters the lookout once; back from it, Wren stands where she went in and the stair waits until she steps away', () => {
    const entered: string[] = []
    const hooks: WorldHooks = {
      has: () => false, grantRelic: () => undefined, gain: () => undefined,
      seat: id => seatAt(STORY, entranceKey('island', id)) !== null,
      onEntrance: id => entered.push(id),
    }
    const model = new RpgOverworld(hooks)
    model.restoreState({ version: 2, player: { x: 120.5, y: 51.5, facing: 'up' }, met: [], solved: [], journal: [], filledSockets: [], wand: [], opened: [] })
    for (let i = 0; i < 120 && !entered.length; i++) model.update(1 / 60, { up: true })
    expect(entered).toEqual(['spine-stair'])
    expect(seatAt(STORY, 'island/spine-stair')?.place).toBe('solomons-kingdom-lookout')
    const at = { ...model.player }
    // The shell leaves the lookout: the island never moved her.
    for (let i = 0; i < 90; i++) model.update(1 / 60, { up: true })
    expect(entered).toEqual(['spine-stair'])
    expect(Math.hypot(model.player.x - at.x, model.player.y - at.y)).toBeLessThan(0.75)
    // Step away past the re-arm distance, then push again.
    for (let i = 0; i < 20; i++) model.update(1 / 60, { down: true })
    expect(Math.hypot(model.player.x - at.x, model.player.y - at.y)).toBeGreaterThanOrEqual(0.75)
    for (let i = 0; i < 120 && entered.length < 2; i++) model.update(1 / 60, { up: true })
    expect(entered).toEqual(['spine-stair', 'spine-stair'])
  })
})
