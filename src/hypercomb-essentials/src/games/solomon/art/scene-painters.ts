// games/solomon/art/scene-painters.ts
//
// Our own painters for picture scenes, one per painter word. A stub until the
// scenes are painted: it draws nothing.

import type { ScenePainter } from '../places/scene-format.js'

/** Paints a scene's picture by its painter word. Nothing yet. */
export function paintScene(_ctx: CanvasRenderingContext2D, _word: ScenePainter, _seed: number, _width: number, _height: number): void {}

/** How many layers a painter draws. One until the painters are built. */
export function sceneLayers(_word: ScenePainter): 1 | 3 { return 1 }
