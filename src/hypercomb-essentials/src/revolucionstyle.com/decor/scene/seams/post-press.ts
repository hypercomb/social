// revolucionstyle.com/decor/scene/seams/post-press.ts
//
// SEAM (CT11): the stamp's press, which posts an entry. Owner once its stage
// starts: W2-17.
//
// Nothing today: no press is the stamp's, so every press goes on to what it
// asks for (writing on a page, or an aspect going to the page).

import type { DecorAsk } from '../../kit/decor.js'

export interface ScenePostPress {
  /** Whether a press was the stamp's and is answered here. */
  pressed(name: string, ask: DecorAsk): boolean
}

export const scenePostPress: ScenePostPress = {
  pressed: () => false,
}
