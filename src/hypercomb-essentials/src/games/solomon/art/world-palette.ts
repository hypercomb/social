// games/solomon/art/world-palette.ts
//
// The island's colours, one shared table, so every painter draws from the
// same paint box. The values carry on from the textures the island already
// uses, so nothing jumps when a painter moves onto this table.

/** How a place is lit. The island and every world today are lit by day. */
export type IslandLight = 'dawn' | 'day' | 'dusk' | 'night'

export const WORLD_PALETTE = Object.freeze({
  ink: '#1c1230',
  sea: Object.freeze({ far: '#163f5c', deep: '#1d5274', mid: '#2a6d92', shallow: '#3f8fa8', foam: '#ecfafc' }),
  sand: Object.freeze({ lit: '#e6d3a2', base: '#dac48c', shade: '#b89a62' }),
  grass: Object.freeze({ lit: '#8fbf5e', base: '#5d8946', shade: '#3e6a34' }),
  forest: Object.freeze({ floor: '#3b6634', canopyDark: '#163d21', canopy: '#3f8a48', canopyLit: '#7fc26e' }),
  road: Object.freeze({ base: '#c6b47e', edge: '#8a6a3c', step: '#6b5236' }),
  hill: Object.freeze({ lit: '#9fb46a', base: '#84a05c', shade: '#5f7a44' }),
  rock: Object.freeze({ lit: '#b4aa94', base: '#968c79', shade: '#4a433a', strata: '#3a332c' }),
  snow: Object.freeze({ lit: '#f3f7fa', base: '#e4eaee', shade: '#b9c8dc' }),
  stone: Object.freeze({ lit: '#cfc4ad', base: '#b8ab94', shade: '#8b836f' }),
  wood: Object.freeze({ lit: '#c08e56', base: '#7a5432', shade: '#4a3220' }),
  cave: Object.freeze({ mouth: '#0d0f11', floor: '#241a14', torch: '#ff9d3c', ember: '#fff1b0', cold: '#78bee6' }),
  light: Object.freeze({
    sun: 'rgba(255, 246, 220, 0.16)', shadow: 'rgba(28, 22, 52, 0.24)', occlusion: 'rgb(18, 14, 28)',
    dawn: 'rgba(255, 190, 150, 0.14)', day: 'rgba(255, 232, 180, 0)', dusk: 'rgba(255, 140, 90, 0.16)',
    night: 'rgba(40, 60, 120, 0.30)',
  }),
})

/** The cell size the ink widths below are given at. */
const INK_REFERENCE_TILE = 32

/** An ink stroke width in local pixels. The widths are given for a 32-pixel
 *  cell (objects 1.2-1.3, cliff faces and ridges 1.0-1.2, details 0.7-0.9,
 *  the shoreline 0.8), so a width scales with the cell it is drawn in. */
export function paletteInkWidth(px: number, tile: number): number { return Math.max(1, px / INK_REFERENCE_TILE * tile) }
