// games/solomon/places/scenes.ts
//
// The game's own picture scenes, and the story rows that seat them. Each
// scene is one painted picture whose spots are its entrances. Empty until
// the scenes are made.

import type { StorySeat } from './place.js'
import type { SceneDefinition } from './scene-format.js'

export const SCENES: readonly SceneDefinition[] = []

/** Where each built-in scene sits. */
export const SCENE_STORY: readonly StorySeat[] = []
