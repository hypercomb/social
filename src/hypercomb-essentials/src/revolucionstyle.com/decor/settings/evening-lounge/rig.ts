// revolucionstyle.com/decor/settings/evening-lounge/rig.ts
//
// THE EVENING LOUNGE'S LIGHT: the room every artifact has stood in so far.
//
// Moved here from the stage word for word: the view's tone and exposure, the
// warm air everywhere, the two lamps, and the surface left clear behind the
// room so the frame's own dark shows through. The stage still makes the room
// and stands its camera; it asks this rig for everything that lights it, in
// the order it always did: the view, then (once the view is on the surface
// and its camera stands) the lamps.
//
// The colours are the evening look's own (look/journal-look.ts `EVENING_LOOK`
// holds the same four values as `lightSky`, `lightBounce`, `lightKey` and
// `lightRim`). They stay written out here until the setting is read from the
// look, so the room is lit by exactly the numbers it always was.

import type * as P from '@pixi/3d'

type Pixi3D = typeof import('@pixi/3d')

/** What lights a room of the stage. */
export interface DecorRig {
  /** How much the surface behind the room covers: 0, it is clear. */
  readonly backgroundAlpha: number
  /** The view a room is: its tone, its exposure and the air everywhere. */
  room(lib: Pixi3D): P.View3D
  /** The lamps, hung in a room whose camera stands. */
  lamps(lib: Pixi3D, view: P.View3D): void
}

export const eveningLoungeRig: DecorRig = {
  backgroundAlpha: 0,

  room(lib: Pixi3D): P.View3D {
    // A dim lounge: a little warm air everywhere, one warm lamp from the
    // front, one cool edge from behind so dark leaf separates from dark room.
    return new lib.View3D({
      autoResize: true,
      toneMapping: 'aces',
      exposure: 1.15,
      environment: { skyColor: 0xffe2c4, groundColor: 0x2a1c14, intensity: 0.42 },
    })
  },

  lamps(lib: Pixi3D, view: P.View3D): void {
    const lamp = new lib.DirectionalLight({ color: 0xfff0dc, intensity: 3.1, castShadow: false, parent: view.root })
    lamp.position.set(-8, 14, 16)
    lamp.lookAt({ x: 0, y: 0, z: 0 })
    const edge = new lib.DirectionalLight({ color: 0xa8c4ff, intensity: 1.5, castShadow: false, parent: view.root })
    edge.position.set(10, 6, -16)
    edge.lookAt({ x: 0, y: 0, z: 0 })
  },
}
