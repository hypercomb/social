// revolucionstyle.com/decor/settings/pick/setting-picture.ts
//
// A ROOM, PAINTED SMALL: THE ONE PICTURE OF IT.
//
// A room is shown in two places: in the window of the room card that stands
// in it (setting-pick-decor.ts), and on its card in the chooser
// (setting-chooser.ts). Both show this picture, so a room looks the same
// wherever it is shown: its ground lit where its light pools and falling
// toward its shadow at the corners, a desk lamp standing on the left with its
// shade and its glow, and the desk across the foot with a sheet of paper on
// it. It is drawn to be read at the size of a thumbnail: the shapes are few
// and large, and the desk is a clear step darker than the wall behind it.
//
// It is painted as numbers, never on a canvas, so it is the same on every
// device and in a spec. Every colour is the room's look's, mixed by the
// look's own helpers (`roomColours`): a light room keeps its depth by a
// deeper fall toward its shadow and a deeper desk, a dark one by its lamp.

import { deepen, luminance, mix, toNumber, type Hex, type Look } from '../../look/journal-look.js'

/** The picture's parts, as parts of its width and height from its top left. */
export const ROOM_PICTURE = Object.freeze({
  /** Where the light pools in the room's ground. */
  pool: { x: 0.56, y: 0.34 },
  /** The desk lamp: where it stands across, its shade's top and rim, the
   *  shade's half-width at each, its stem, and its glow under the shade. */
  lamp: { x: 0.24, top: 0.16, rim: 0.34, topHalf: 0.05, rimHalf: 0.1, stem: 0.014, foot: 0.055, reach: 0.4, strength: 0.75 },
  /** Where the desk's top edge runs, and the band along it. */
  desk: { top: 0.68, edge: 0.03 },
  /** The sheet on the desk: paper, lit by the room's key and its desk
   *  (`bounce`, the desk's part), its shadow fallen to the lower right. */
  sheet: { left: 0.3, right: 0.7, top: 0.75, bottom: 0.93, bounce: 0.3, fall: 0.03 },
})

/** How the colours of a light room and a dark one differ. */
const TONE = Object.freeze({
  /** How far the corners fall toward the room's shadow. */
  corner: { light: 0.45, dark: 0.3 },
  /** How much deeper than its far ground the desk is. */
  desk: { light: 0.34, dark: 0.12 },
  /** How far the lamp's shade is mixed toward its light: a dark shade
   *  standing in the day, a lit one in the evening. */
  shade: { light: 0.1, dark: 0.55 },
})

/** A room is light when its ground is: the day shows its depth by shadow,
 *  the evening by its lamp. */
export const isLightRoom = (room: Look): boolean => luminance(room.ground) > 0.4

/** Every colour the picture is painted in, from the room's look. */
export interface RoomColours {
  readonly lit: Hex
  readonly ground: Hex
  readonly far: Hex
  /** The ground at the corners, fallen toward the room's shadow. */
  readonly corner: Hex
  /** The lamp's light. */
  readonly lamp: Hex
  /** Its shade and stem. */
  readonly shade: Hex
  readonly desk: Hex
  /** The band along the desk's top edge. */
  readonly deskEdge: Hex
  readonly sheet: Hex
  readonly sheetShadow: Hex
}

/** The picture's colours, mixed from the room's look. */
export function roomColours(room: Look): RoomColours {
  const tone = isLightRoom(room) ? 'light' : 'dark'
  const desk = deepen(mix(room.groundFar, room.lightBounce, 0.55), TONE.desk[tone], room)
  return Object.freeze({
    lit: room.groundLit,
    ground: room.ground,
    far: room.groundFar,
    corner: mix(room.groundFar, room.shadow, TONE.corner[tone]),
    lamp: room.lightKey,
    shade: mix(deepen(room.groundFar, 0.55, room), room.lightKey, TONE.shade[tone]),
    desk,
    deskEdge: deepen(desk, 0.25, room),
    sheet: mix(room.lightKey, room.lightBounce, ROOM_PICTURE.sheet.bounce),
    sheetShadow: mix(desk, room.shadow, 0.45),
  })
}

type Rgb = readonly [number, number, number]

const channels = (hex: string): Rgb => {
  const value = toNumber(hex)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

/** One RGB triple written opaque at `at`. */
export function putRgb(bytes: Uint8Array, at: number, rgb: Rgb): void {
  bytes[at] = rgb[0]
  bytes[at + 1] = rgb[1]
  bytes[at + 2] = rgb[2]
  bytes[at + 3] = 255
}

/**
 * Paint the room into a rectangle of a picture held as RGBA bytes, top row
 * first: `stride` pixels to a row, the rectangle from (`x0`, `y0`), `w` by
 * `h`.
 */
export function paintRoomPicture(bytes: Uint8Array, stride: number, x0: number, y0: number, w: number, h: number, room: Look): void {
  const p = ROOM_PICTURE
  const c = roomColours(room)
  const shade = channels(c.shade), deskTop = channels(c.desk), deskEdge = channels(c.deskEdge)
  const sheet = channels(c.sheet), sheetShadow = channels(c.sheetShadow)
  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w
      let rgb: Rgb
      if (v >= p.desk.top) {
        const onSheet = u > p.sheet.left && u < p.sheet.right && v > p.sheet.top && v < p.sheet.bottom
        const under = u > p.sheet.left + p.sheet.fall && u < p.sheet.right + p.sheet.fall
          && v > p.sheet.top + p.sheet.fall && v < p.sheet.bottom + p.sheet.fall
        const foot = Math.abs(u - p.lamp.x) < p.lamp.foot && v < p.desk.top + p.desk.edge
        rgb = onSheet ? sheet : under ? sheetShadow : foot ? shade : v < p.desk.top + p.desk.edge ? deskEdge : deskTop
      } else {
        // The lamp's shade, widening to its rim, and the stem under it.
        const along = (v - p.lamp.top) / (p.lamp.rim - p.lamp.top)
        const half = p.lamp.topHalf + (p.lamp.rimHalf - p.lamp.topHalf) * along
        const inShade = along >= 0 && along <= 1 && Math.abs(u - p.lamp.x) < half
        const inStem = v > p.lamp.rim && Math.abs(u - p.lamp.x) < p.lamp.stem / 2
        if (inShade || inStem) rgb = shade
        else {
          // The room's ground, pooled where its light falls and fallen
          // toward its shadow at the corners, as the frame around the stage
          // paints it (scene/chrome/chrome-sheet.ts).
          const r = Math.min(1, Math.hypot((u - p.pool.x) / 0.62, (v - p.pool.y) / 0.78))
          const wash = r < 0.55 ? mix(c.lit, c.ground, r / 0.55) : mix(c.ground, c.far, (r - 0.55) / 0.45)
          const ground = mix(wash, c.corner, r * r)
          // The lamp's glow, thrown down from under its rim.
          const glow = Math.max(0, 1 - Math.hypot(u - p.lamp.x, (v - p.lamp.rim) * 0.8) / p.lamp.reach)
          rgb = channels(mix(ground, c.lamp, glow * glow * p.lamp.strength))
        }
      }
      putRgb(bytes, ((y0 + y) * stride + x0 + x) * 4, rgb)
    }
  }
}

/** The room alone, `width` by `height`, as RGBA bytes: the chooser's window. */
export function paintRoomWindow(width: number, height: number, room: Look): Uint8Array {
  const bytes = new Uint8Array(width * height * 4)
  paintRoomPicture(bytes, width, 0, 0, width, height, room)
  return bytes
}

/** The card's face, as parts of its WIDTH (so the mount is as wide on every
 *  side), but its foot, which is a part of its height. */
export const CARD_FACE = Object.freeze({
  /** The mount on the sides and the top. */
  mount: 0.085,
  /** The mount's foot, deeper, where the room's name is written. */
  caption: 0.2,
  /** The gilt rule just inside the mount. */
  rule: 0.014,
  /** The cut edge of the stock, a shade deeper, so the card stands apart
   *  from a paper liner behind it. */
  bevel: 0.022,
})

/** Where the window and the caption lie on a card `width` by `height`, in pixels. */
export function cardLayout(width: number, height: number): {
  readonly pane: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
  readonly caption: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
} {
  const f = CARD_FACE
  const side = Math.round(width * (f.mount + f.rule))
  const foot = Math.round(height * f.caption)
  const pane = { x: side, y: side, w: width - side * 2, h: height - side - foot }
  const edge = Math.max(1, Math.round(width * f.bevel))
  const below = pane.y + pane.h + Math.round(width * f.rule)
  return { pane, caption: { x: side, y: below, w: width - side * 2, h: height - below - edge } }
}

/**
 * The card's face as RGBA bytes, `width` by `height`, top row first: the
 * mount, its cut edge and the rule in `stock` (the look of the room the card
 * stands in), the window in `room` (the look of the room it shows). The
 * caption's ground is the mount's: the name is written on it where a canvas
 * can be had (setting-pick-decor.ts). `into` is painted over when given.
 */
export function paintRoomCard(width: number, height: number, room: Look, stock: Look, into?: Uint8Array): Uint8Array {
  const bytes = into && into.length === width * height * 4 ? into : new Uint8Array(width * height * 4)
  const f = CARD_FACE
  const plate = channels(stock.plate), gilt = channels(stock.gilt), cut = channels(deepen(stock.plate, 0.22, stock))
  const { pane } = cardLayout(width, height)
  const edge = Math.max(1, Math.round(width * f.bevel))
  const rule = Math.max(1, Math.round(width * f.rule))
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const fromEdge = Math.min(x, width - 1 - x, y, height - 1 - y)
      const outside = Math.max(pane.x - x, x - (pane.x + pane.w - 1), pane.y - y, y - (pane.y + pane.h - 1))
      if (outside <= 0) continue
      putRgb(bytes, (y * width + x) * 4, fromEdge < edge ? cut : outside <= rule ? gilt : plate)
    }
  }
  paintRoomPicture(bytes, width, pane.x, pane.y, pane.w, pane.h, room)
  return bytes
}
