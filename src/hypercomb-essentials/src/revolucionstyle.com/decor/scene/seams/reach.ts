// revolucionstyle.com/decor/scene/seams/reach.ts
//
// SEAM: reach (CT11, filled by W1-26). Keyboard, touch and less motion for
// the whole scene, offered once the stage is up and taken away with it.
//
// The scene calls `offer` with its surface and its stage once the stage is
// laid out, holds what it answers, and calls that when the scene goes. The
// routes ADD to the pointer's and replace none of them: each press they make
// is the stage's own ask, drop or press (reach/reach-layer.ts), so the
// choices and the pen open as they do for a pointer, and a thing that only
// does something when tapped (the cigar) does it for the keys too. A reach
// that cannot be laid (a stage that cannot say where things stand) leaves
// the scene as it was: the pointer's routes never depend on it. One that
// fails half-way takes away what it laid before the failure reaches here, so
// a failed offer leaves nothing behind.
//
// LESS MOTION reaches the page's own parts today, and the 3D pass only once
// the stage can be told (reach/reach-calm.ts): until then the smoke keeps
// moving under reduced motion, and the reach's layer says so (`data-calm`
// is `unheld`).
//
// Importing this seam also lays the one Escape listener that puts back what
// the keys hold before the scene steps back (reach/reach-escape.ts): the
// scene's bee imports it, so it is heard before the lifecycle binds its own.

import type { DecorStage } from '../../stage/decor-stage.js'
import { openReach } from '../reach/reach-layer.js'

export interface SceneReachRoom {
  readonly host: HTMLElement
  readonly stage: DecorStage
}

export interface SceneReach {
  offer(room: SceneReachRoom): () => void
}

export const sceneReach: SceneReach = {
  offer: room => {
    try {
      return openReach(room)
    } catch (error) {
      console.warn('[journal-scene] the keyboard and touch routes could not be laid:', error)
      return () => undefined
    }
  },
}
