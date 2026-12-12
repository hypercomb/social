// games/solomon/places/entrance.ts
//
// One shape for every way into a place, whatever kind of place hosts it.
// Nothing new is stored: an entrance is derived from what each place already
// declares, plus the optional look a door or area carries. The relation stays
// the story seat, and the route stays the place path.

import type { EntranceLook, EntranceWay } from './look-words.js'
import type { ChamberDefinition } from './chamber.js'
import { entranceKey } from './place.js'
import { worldEncounters, type WorldArea, type WorldDefinition, type WorldEncounter } from './rpg-overworld.js'
import type { SceneDefinition } from './scene-format.js'

/** How an area's edge is drawn: a grove, as every area has been, or a trail. */
export type AreaLook = NonNullable<WorldArea['look']>

export interface Entrance {
  /** '<host place>/<entrance id>': the same string a story seat and a path step carry. */
  readonly key: string
  readonly way: EntranceWay
  readonly look: EntranceLook | AreaLook
  /** The host's own label for the thing. */
  readonly name: string
}

/** The look of a thing standing in a world, when it leads in. */
function encounterLook(place: WorldEncounter): EntranceLook {
  if (place.kind === 'shrine') return 'shrine'
  if (place.kind === 'dungeon') return 'cave'
  if (place.kind === 'door') return place.look ?? 'door'
  return 'thing'
}

/** Every way in from a world: its shrines, cave mouths and doors always (an
 *  empty one says so when pushed), its areas always, and any other thing
 *  standing in it only while a place is seated behind it. */
export function islandEntrances(world: WorldDefinition, seated: (id: string) => boolean): Entrance[] {
  const things = worldEncounters(world)
    .filter(place => place.kind === 'shrine' || place.kind === 'dungeon' || place.kind === 'door' || seated(place.id))
    .map((place): Entrance => ({ key: entranceKey(world.id, place.id), way: 'push', look: encounterLook(place), name: place.name }))
  const areas = world.areas.map((area): Entrance => ({ key: entranceKey(world.id, area.id), way: 'area', look: area.look ?? 'grove', name: area.name }))
  return [...things, ...areas]
}

const STYLE_LOOK: Readonly<Record<ChamberDefinition['entrances'][number]['style'], EntranceLook>> = {
  'stairs-down': 'stair', trapdoor: 'trapdoor', tunnel: 'cave',
}

/** Every way in from a chamber: its stairs, trapdoors and tunnels always, and
 *  any thing standing in it only while a place is seated behind it. */
export function chamberEntrances(definition: ChamberDefinition, seated: (id: string) => boolean): Entrance[] {
  const key = (id: string): string => entranceKey(definition.id, id)
  const ways = definition.entrances.map((entrance): Entrance => ({ key: key(entrance.id), way: 'push', look: STYLE_LOOK[entrance.style], name: entrance.id }))
  const things: { readonly id: string; readonly name: string }[] = [
    ...definition.tablets.map(tablet => ({ id: tablet.id, name: tablet.title })),
    ...definition.chests.map(chest => ({ id: chest.id, name: chest.name })),
    ...definition.levers.map(lever => ({ id: lever.id, name: lever.name })),
    ...definition.lamps.map(lamp => ({ id: lamp.id, name: lamp.name })),
    ...definition.sigils.map(sigil => ({ id: sigil.id, name: sigil.id })),
    ...definition.alcoves.map(alcove => ({ id: alcove.id, name: alcove.id })),
    ...(definition.artifact ? [{ id: definition.artifact.id, name: definition.artifact.name }] : []),
    ...definition.residents.map(resident => ({ id: resident.id, name: resident.name })),
  ]
  const seatedThings = things.filter(thing => seated(thing.id))
    .map((thing): Entrance => ({ key: key(thing.id), way: 'push', look: 'thing', name: thing.name }))
  return [...ways, ...seatedThings]
}

/** Every spot on a picture is a way in, chosen by click, tap, E or Enter. */
export function sceneEntrances(scene: SceneDefinition): Entrance[] {
  return scene.spots.map(spot => ({ key: entranceKey(scene.id, spot.id), way: 'spot', look: 'spot', name: spot.name }))
}
