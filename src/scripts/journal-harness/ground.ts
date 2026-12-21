// scripts/journal-harness/ground.ts
//
// WHAT A STILL LIES OVER. The stage's canvas is clear where nothing is drawn,
// and the room behind it is the scene host's own CSS background. A still comes
// off the canvas alone (`stage.debug.frame`), so before it is measured or put
// on a sheet it is laid over the same ground the browser lays it over.
//
// The page reports that ground as the browser computed it (`background-color`
// and `background-image`); this file paints it. It knows a flat colour and an
// elliptical radial gradient sized to the farthest corner, which is what the
// scene uses today. Anything else is painted as its flat colour (or its first
// stop) and said to be inexact, never guessed at.

import { blank, type Raster, type Rgba } from './raster.js'

export interface PaintedGround {
  readonly raster: Raster
  /** False when the background was something this file does not paint. */
  readonly exact: boolean
}

interface Stop { readonly color: Rgba; at: number | null }

/** What a browser shows behind a page that names no background. */
const CANVAS_DEFAULT: Rgba = [255, 255, 255, 255]

/** `rgb(1, 2, 3)`, `rgba(1, 2, 3, 0.5)`, `rgb(1 2 3 / 50%)`, `#rgb`, `#rrggbb`, `#rrggbbaa`. */
export function parseCssColor(text: string): Rgba | null {
  const value = text.trim().toLowerCase()
  if (value === 'transparent') return [0, 0, 0, 0]
  const hex = /^#([0-9a-f]{3,8})$/.exec(value)?.[1]
  if (hex && (hex.length === 3 || hex.length === 6 || hex.length === 8)) {
    const wide = hex.length === 3 ? [...hex].map(c => c + c).join('') : hex
    const part = (i: number): number => parseInt(wide.slice(i, i + 2), 16)
    return [part(0), part(2), part(4), wide.length === 8 ? part(6) : 255]
  }
  const call = /^rgba?\(([^)]*)\)$/.exec(value)?.[1]
  if (!call) return null
  const parts = call.split(/[\s,/]+/).filter(Boolean)
  if (parts.length < 3) return null
  const channel = (word: string): number =>
    word.endsWith('%') ? (parseFloat(word) / 100) * 255 : parseFloat(word)
  const alpha = parts[3] === undefined ? 1 : parts[3].endsWith('%') ? parseFloat(parts[3]) / 100 : parseFloat(parts[3])
  const rgba = [channel(parts[0]!), channel(parts[1]!), channel(parts[2]!), alpha * 255]
  if (rgba.some(n => !Number.isFinite(n))) return null
  return rgba.map(n => Math.max(0, Math.min(255, Math.round(n)))) as unknown as Rgba
}

/** Split on commas that are not inside brackets. */
function topLevel(text: string): string[] {
  const out: string[] = []
  let depth = 0, from = 0
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === '(') depth++
    else if (c === ')') depth--
    else if (c === ',' && depth === 0) { out.push(text.slice(from, i).trim()); from = i + 1 }
  }
  out.push(text.slice(from).trim())
  return out.filter(Boolean)
}

/** `rgb(…) 60%` → a stop. Null when the text does not open with a colour. */
function parseStop(text: string): Stop | null {
  const match = /^(rgba?\([^)]*\)|#[0-9a-fA-F]{3,8}|transparent)\s*(-?[\d.]+%)?$/.exec(text.trim())
  if (!match) return null
  const color = parseCssColor(match[1]!)
  if (!color) return null
  return { color, at: match[2] ? parseFloat(match[2]) / 100 : null }
}

/** Stops with no place of their own are spread evenly between their neighbours. */
function placeStops(stops: Stop[]): { color: Rgba; at: number }[] {
  if (!stops.length) return []
  if (stops[0]!.at === null) stops[0]!.at = 0
  if (stops[stops.length - 1]!.at === null) stops[stops.length - 1]!.at = 1
  for (let i = 1; i < stops.length - 1; i++) {
    if (stops[i]!.at !== null) continue
    let next = i + 1
    while (stops[next]!.at === null) next++
    const from = stops[i - 1]!.at!, to = stops[next]!.at!
    for (let k = i; k < next; k++) stops[k]!.at = from + ((to - from) * (k - i + 1)) / (next - i + 1)
  }
  return stops.map(stop => ({ color: stop.color, at: stop.at! }))
}

/** `50%`, `12px`, `center`, `left`… as a place along a length. */
function place(word: string | undefined, length: number): number | null {
  if (word === undefined) return null
  if (word === 'center') return length / 2
  if (word === 'left' || word === 'top') return 0
  if (word === 'right' || word === 'bottom') return length
  if (word.endsWith('%')) return (parseFloat(word) / 100) * length
  if (word.endsWith('px')) return parseFloat(word)
  return null
}

function fillFlat(width: number, height: number, color: Rgba): Raster {
  return blank(width, height, [color[0], color[1], color[2], 255])
}

/**
 * Paint the ground a still is seen over, at the still's size.
 *
 * `color` and `image` are the scene host's computed `background-color` and
 * `background-image`. A clear colour under no image is the browser's own
 * white.
 */
export function paintGround(css: { color: string; image: string }, width: number, height: number): PaintedGround {
  const base = parseCssColor(css.color)
  const flat: Rgba = base && base[3] > 0 ? base : CANVAS_DEFAULT
  const image = css.image.trim()
  if (!image || image === 'none') return { raster: fillFlat(width, height, flat), exact: true }

  const radial = /^radial-gradient\((.*)\)$/s.exec(image)?.[1]
  if (radial === undefined) return { raster: fillFlat(width, height, flat), exact: false }

  const parts = topLevel(radial)
  let prelude = ''
  if (parts.length && !parseStop(parts[0]!)) prelude = parts.shift()!.toLowerCase()
  const parsed = parts.map(parseStop)
  if (parsed.some(stop => !stop) || parsed.length < 2) {
    const first = parsed.find(stop => !!stop)?.color ?? flat
    return { raster: fillFlat(width, height, first), exact: false }
  }
  const stops = placeStops(parsed as Stop[])

  // The prelude: `[ellipse] [farthest-corner] [at <x> <y>]`. A circle, or a
  // size that is not the farthest corner, is not what this paints.
  const [shape = '', where = ''] = prelude.split(/\bat\b/).map(s => s.trim())
  const exact = !/circle|closest|farthest-side|px|%/.test(shape)
  const [wx, wy] = where.split(/\s+/).filter(Boolean)
  const cx = place(wx, width) ?? width / 2
  const cy = place(wy, height) ?? height / 2
  // An ellipse through the farthest corner keeps the shape of the one that
  // touches the farthest sides, grown by the square root of two.
  const rx = Math.max(cx, width - cx) * Math.SQRT2 || 1
  const ry = Math.max(cy, height - cy) * Math.SQRT2 || 1

  const out = blank(width, height)
  const last = stops.length - 1
  for (let y = 0; y < height; y++) {
    const dy = (y + 0.5 - cy) / ry
    for (let x = 0; x < width; x++) {
      const dx = (x + 0.5 - cx) / rx
      const t = Math.sqrt(dx * dx + dy * dy)
      let k = 0
      while (k < last && t > stops[k + 1]!.at) k++
      const a = stops[k]!, b = stops[Math.min(last, k + 1)]!
      const span = b.at - a.at
      const mix = t <= a.at || span <= 0 ? 0 : Math.min(1, (t - a.at) / span)
      const o = (y * width + x) * 4
      // Laid over the flat colour, so a stop with some clearness shows it.
      for (let c = 0; c < 3; c++) {
        const alpha = (a.color[3] + (b.color[3] - a.color[3]) * mix) / 255
        const tone = a.color[c]! + (b.color[c]! - a.color[c]!) * mix
        out.data[o + c] = Math.round(tone * alpha + flat[c]! * (1 - alpha))
      }
      out.data[o + 3] = 255
    }
  }
  return { raster: out, exact }
}
