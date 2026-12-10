// games/solomon/places/scene-format.ts
//
// The shape of a picture scene: one painted picture filling the view, each
// spot on it an entrance. Where a scene sits is never in its body: it is a
// story seat. Types only until the scene reader is written.

/** Which of our own painters draws the picture. */
export type ScenePainter = 'vista' | 'chart' | 'painting' | 'parchment'
export type SceneLight = 'dawn' | 'day' | 'dusk' | 'night'
/** The picture: our own procedural art by word, or a picture resource by its signature (never a URL). */
export type ScenePicture =
  | { readonly paint: ScenePainter; readonly seed: number }
  | { readonly image: string }
/** A spot's outline, in fractions 0..1 of the picture box. */
export type SceneShape =
  | { readonly ellipse: readonly [cx: number, cy: number, rx: number, ry: number] }
  | { readonly polygon: readonly (readonly [x: number, y: number])[] }
export interface SceneSpot {
  /** The entrance id. */
  readonly id: string
  /** Its label, and its button's accessible name. */
  readonly name: string
  readonly shape: SceneShape
  /** Said when nothing is seated behind it. */
  readonly say?: string
}
export interface SceneDefinition {
  readonly version: 1
  readonly kind: 'scene'
  /** The place id. */
  readonly id: string
  readonly name: string
  readonly subtitle: string
  readonly picture: ScenePicture
  /** Absent: day. */
  readonly light?: SceneLight
  /** The picture's width over its height. */
  readonly aspect: number
  readonly spots: readonly SceneSpot[]
}
