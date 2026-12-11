import { describe, expect, it } from 'vitest'
import { WORLD_LOOK_WORDS } from './look-words.js'
import { GREENWOOD, sanitizeWorld } from './worlds.js'

/** The Greenwood as a participant's file would carry it, changed by `edit`. */
function read(edit: (world: { doors: Record<string, unknown>[]; areas: Record<string, unknown>[] }) => void) {
  const world = JSON.parse(JSON.stringify(GREENWOOD))
  edit(world)
  return sanitizeWorld(world)
}

describe('a world says how its ways in look', () => {
  it('opens the Greenwood root cave as a cave and the burrow as a hole', () => {
    expect(GREENWOOD.doors.find(door => door.id === 'root-cave')?.look).toBe('cave')
    expect(GREENWOOD.doors.find(door => door.id === 'burrow')?.look).toBe('hole')
  })

  it('keeps every look word a door may carry', () => {
    for (const look of WORLD_LOOK_WORDS) {
      const world = read(world => { world.doors[0]!['look'] = look })
      expect(world?.doors[0]?.look, look).toBe(look)
    }
  })

  it('drops a look it does not know, and still reads the world', () => {
    for (const look of ['tower', 'portal', 'CAVE', 7, null, { kind: 'cave' }]) {
      const world = read(world => { world.doors[0]!['look'] = look })
      expect(world, String(look)).not.toBeNull()
      expect(world!.doors[0]).not.toHaveProperty('look')
      expect(world!.doors).toHaveLength(GREENWOOD.doors.length)
    }
  })

  it('reads a door with no look exactly as it always did', () => {
    const world = read(world => { for (const door of world.doors) delete door['look'] })
    expect(world!.doors).toEqual(GREENWOOD.doors.map(({ look: _look, ...door }) => door))
  })

  it('keeps an area\'s look only when it is a grove or a trail', () => {
    if (!GREENWOOD.areas.length) return
    expect(read(world => { world.areas[0]!['look'] = 'trail' })!.areas[0]!.look).toBe('trail')
    expect(read(world => { world.areas[0]!['look'] = 'grove' })!.areas[0]!.look).toBe('grove')
    const odd = read(world => { world.areas[0]!['look'] = 'cave' })
    expect(odd).not.toBeNull()
    expect(odd!.areas[0]).not.toHaveProperty('look')
  })
})
