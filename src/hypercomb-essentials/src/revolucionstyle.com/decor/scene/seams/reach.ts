// revolucionstyle.com/decor/scene/seams/reach.ts
//
// SEAM (CT11): keyboard, touch and reduced-motion routes to what a press
// does. Owner once its stage starts: W1-26.
//
// None today: the scene is turned, drawn on and carried by pointer, and
// Escape is the one key (seams/lifecycle.ts).

import type { DecorStage } from '../../stage/decor-stage.js'

export interface SceneReachRoom {
  readonly host: HTMLElement
  readonly stage: DecorStage
}

export interface SceneReach {
  /** Open the routes for a scene that is up. Answers the way to close them
   *  when it is taken down. */
  offer(room: SceneReachRoom): () => void
}

export const sceneReach: SceneReach = {
  offer: () => () => undefined,
}
