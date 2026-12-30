// games/solomon/places/scenes.ts
//
// The game's own picture scenes, and the story rows that seat them. Each
// scene is one painted picture whose spots are its entrances: choose a spot
// and you arrive there. The pictures are drawn by our own painters
// (art/scene-painters.ts), so every spot below sits where its painter puts
// the thing it names. Plain data.

import type { StorySeat } from './place.js'
import type { SceneDefinition } from './scene-format.js'

/** The view from the top of the Spine Stair, painted at dusk. */
export const LOOKOUT_SCENE: SceneDefinition = {
  version: 1, kind: 'scene', id: 'solomons-kingdom-lookout',
  name: 'The view from the Spine', subtitle: 'Wind, snow and the whole island below',
  picture: { paint: 'vista', seed: 4127 }, light: 'dusk', aspect: 1.6,
  spots: [
    { id: 'far-cave', name: 'The cave mouth in the far cliff', shape: { ellipse: [0.22, 0.5, 0.045, 0.072] } },
    { id: 'the-wood', name: 'The wood far below', shape: { polygon: [[0.52, 0.6], [0.76, 0.58], [0.8, 0.68], [0.56, 0.72]] } },
    {
      id: 'far-tower', name: 'The Tower beyond the valley', shape: { ellipse: [0.87, 0.47, 0.022, 0.07] },
      say: 'Too far to walk from up here. Its door stands in the valley, on the grass east of the old grove.',
    },
    {
      id: 'goat-path', name: 'The goat path down', shape: { polygon: [[0.34, 0.78], [0.46, 0.76], [0.5, 0.98], [0.36, 0.98]] },
      say: 'The path drops into cloud. Nobody has made where it goes yet.',
    },
  ],
}

/** The map table in the chart house at Lanternwick. Each pin sits on the
 *  island cell it names: a cell (col, row) is drawn at
 *  (0.14 + col / 256 * 0.56, 0.28 + row / 192 * 0.672). The Tower is drawn
 *  on the chart but is not a spot: its mark sits too close to Wayfarer
 *  Cavern for both to keep a 24 px touch target on a phone. */
export const CHART_ROOM_SCENE: SceneDefinition = {
  version: 1, kind: 'scene', id: 'solomons-kingdom-chart-room',
  name: 'The chart room', subtitle: 'A table, a candle and all of Hexmere on paper',
  picture: { paint: 'chart', seed: 77 }, light: 'night', aspect: 1.6,
  spots: [
    { id: 'pin-spine', name: 'The Spine Stair', shape: { ellipse: [0.404, 0.453, 0.028, 0.045] } },
    { id: 'pin-whisperwood', name: 'The deer track in Whisperwood', shape: { ellipse: [0.295, 0.532, 0.028, 0.045] } },
    { id: 'pin-wayfarer', name: 'Wayfarer Cavern', shape: { ellipse: [0.276, 0.704, 0.028, 0.045] } },
    {
      id: 'pin-tidewater', name: 'The Tidewater plot', shape: { ellipse: [0.468, 0.84, 0.028, 0.045] },
      say: 'An empty plot on the shore. Nothing is built there yet.',
    },
    { id: 'painting', name: 'The framed picture on the wall', shape: { polygon: [[0.76, 0.03], [0.92, 0.03], [0.92, 0.21], [0.76, 0.21]] } },
  ],
}

/** The framed picture in the chart room: the Saltmere light on its rocks at night. */
export const PAINTING_SCENE: SceneDefinition = {
  version: 1, kind: 'scene', id: 'solomons-kingdom-painting',
  name: 'A painting of the Saltmere light', subtitle: 'A lamp burns on the shore all night',
  picture: { paint: 'painting', seed: 2209 }, light: 'night', aspect: 1.25,
  spots: [
    { id: 'moon', name: 'The moon', shape: { ellipse: [0.18, 0.15, 0.05, 0.0625] }, say: 'Too far, even for a wright.' },
    {
      id: 'lamp', name: 'The lighthouse lamp', shape: { ellipse: [0.66, 0.27, 0.035, 0.04] },
      say: 'The lamp turns all night for the boats. The stair inside is not made yet.',
    },
    { id: 'harbour-window', name: 'A lit window by the harbour', shape: { polygon: [[0.3, 0.56], [0.42, 0.56], [0.42, 0.68], [0.3, 0.68]] } },
    {
      id: 'boat', name: 'The boat with a lantern', shape: { ellipse: [0.22, 0.82, 0.07, 0.04] },
      say: 'The boat rocks, tied fast. Nobody has made where it sails.',
    },
  ],
}

export const SCENES: readonly SceneDefinition[] = [LOOKOUT_SCENE, CHART_ROOM_SCENE, PAINTING_SCENE]

/** Where each built-in scene sits, then what sits behind its spots: places
 *  that already stand, each reached a second way. Nothing below a scene
 *  leads back up to it. */
export const SCENE_STORY: readonly StorySeat[] = [
  { entrance: 'island/spine-stair', place: 'solomons-kingdom-lookout' },
  { entrance: 'island/chart-door', place: 'solomons-kingdom-chart-room' },
  { entrance: 'solomons-kingdom-chart-room/pin-spine', place: 'solomons-kingdom-lookout' },
  { entrance: 'solomons-kingdom-chart-room/painting', place: 'solomons-kingdom-painting' },
  { entrance: 'solomons-kingdom-lookout/far-cave', place: 'hall-of-hours' },
  { entrance: 'solomons-kingdom-lookout/the-wood', place: 'greenwood' },
  { entrance: 'solomons-kingdom-chart-room/pin-whisperwood', place: 'hollow-grove' },
  { entrance: 'solomons-kingdom-chart-room/pin-wayfarer', place: 'wet-steps' },
  { entrance: 'solomons-kingdom-painting/harbour-window', place: 'chandler-house' },
]

/** A built-in scene by its place id. */
export function sceneById(id: string): SceneDefinition | null {
  return SCENES.find(scene => scene.id === id) ?? null
}
