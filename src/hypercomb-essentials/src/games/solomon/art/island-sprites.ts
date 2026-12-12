// Walking figures for the island, drawn in three-quarter view: you see a
// person's face as they come toward you, their side as they walk past, and
// their back as they walk away — never just the top of their head. Canvas
// shapes only, on a 16 × 24 unit grid scaled to whatever canvas they get.
//
// Same cartoon language as Wren in the rooms below (hero-sprite.ts): every
// part inside a fat ink outline, flat colour with one shade wedge on the
// right, a big round head with two large eyes and rosy cheeks. The islanders
// wear long robes; Wren wears her rust hooded coat to the hip, a slate scarf
// whose tail trails behind her, a satchel, and carries her lantern-wand.

export type WalkerFacing = 'up' | 'down' | 'left' | 'right'

/** How a walker is coloured. `robe` is the robe or coat, `trim` its edging.
 *  A look with a `scarf` is Wren: hood, scarf, satchel and lantern-wand. */
export interface WalkerLook {
  skin: string; hair: string; robe: string; trim: string
  scarf?: string; brass?: string; buckles?: boolean
}

/** Wren on the island: the same colours as in the rooms. */
export const PLAYER_LOOK: WalkerLook = { skin: '#f1c7a0', hair: '#2e2a3a', robe: '#c4572e', trim: '#e8b27a', scarf: '#4e6b7a', brass: '#d9a441' }

/** Wren on the island in one of her unlocked looks (the same words the
 *  hero part carries); an unknown word is Wren as she starts. */
export function wrenWalkerLook(look: string): WalkerLook {
  if (look === 'kiln-red-scarf') return { ...PLAYER_LOOK, scarf: '#b8432c' }
  if (look === 'brass-buckled-coat') return { ...PLAYER_LOOK, robe: '#5d6b3a', trim: '#d8c48a', buckles: true }
  return PLAYER_LOOK
}

const INK = '#1c1230'
const SHADE = 'rgba(20,16,70,0.30)'
const BOOT = '#1f3d8c'
const SOLE = '#e9d8b6'
/** Wren's boots, trousers, satchel leather, staff and lantern glass. */
const WREN_BOOT = '#3b2a20'
const WREN_SOLE = '#d9c3a0'
const WREN_TROUSERS = '#5a4636'
const WREN_LEATHER = '#7a5330'
const WREN_STAFF = '#7a5230'
const WREN_FLAME = '#ffe08a'
const WREN_IRIS = '#6b4a2e'

const SKINS = ['#f8d2aa', '#e0b084', '#c68d5f', '#8d5a3b', '#f1c9a5'] as const
const HAIRS = ['#2f231c', '#7a4a26', '#a8743f', '#d9c27a', '#8a8a8a', '#3a2a4a'] as const

/** A stable look for someone, from their id; the robe is their own colour. */
export function lookFor(id: string, robe: string): WalkerLook {
  let hash = 0
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) | 0
  return { skin: SKINS[Math.abs(hash) % SKINS.length]!, hair: HAIRS[Math.abs(hash >> 3) % HAIRS.length]!, robe, trim: '#eadbb8' }
}

/** `step` 0–3: 0 and 2 plant both feet, 1 and 3 are the two strides. */
export function drawWalker(ctx: CanvasRenderingContext2D, look: WalkerLook, facing: WalkerFacing, step: number): void {
  const { width, height } = ctx.canvas
  ctx.setTransform(width / 16, 0, 0, height / 24, 0, 0)
  ctx.clearRect(0, 0, 16, 24)
  if (facing === 'left') { ctx.translate(16, 0); ctx.scale(-1, 1) }
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'

  const ink = (lw = 0.55): void => { ctx.strokeStyle = INK; ctx.lineWidth = lw; ctx.stroke() }
  const rrect = (x: number, y: number, w: number, h: number, r: number): void => {
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.arcTo(x + w, y, x + w, y + h, r)
    ctx.arcTo(x + w, y + h, x, y + h, r)
    ctx.arcTo(x, y + h, x, y, r)
    ctx.arcTo(x, y, x + w, y, r)
    ctx.closePath()
  }
  const disc = (color: string, x: number, y: number, r: number, outline = true): void => {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fillStyle = color
    ctx.fill()
    if (outline) ink()
  }
  const hexagon = (x: number, y: number, r: number): void => {
    ctx.beginPath()
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 3
      if (i === 0) ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
      else ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
    }
    ctx.closePath()
  }
  const boot = (x: number, y: number, w: number, color = BOOT, sole = SOLE): void => {
    rrect(x, y, w, 2.3, 0.8)
    ctx.fillStyle = color
    ctx.fill()
    ctx.save()
    ctx.clip()
    ctx.fillStyle = sole
    ctx.fillRect(x - 1, y + 1.5, w + 2, 1)
    ctx.restore()
    rrect(x, y, w, 2.3, 0.8)
    ink()
  }
  /** Bell robe from the shoulder line to a curved hem, cel-shaded + outlined. */
  const robe = (l: number, r: number, hl: number, hr: number): void => {
    const path = (): void => {
      ctx.beginPath()
      ctx.moveTo(l, 11.4)
      ctx.lineTo(r, 11.4)
      ctx.quadraticCurveTo(hr + 0.4, 17, hr, 20.8)
      ctx.quadraticCurveTo((hl + hr) / 2, 22.2, hl, 20.8)
      ctx.quadraticCurveTo(hl - 0.4, 17, l, 11.4)
      ctx.closePath()
    }
    path()
    ctx.fillStyle = look.robe
    ctx.fill()
    ctx.save()
    path()
    ctx.clip()
    ctx.fillStyle = SHADE
    ctx.beginPath()
    ctx.ellipse(hr + 1, 16.5, (hr - hl) * 0.55, 6.5, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.45)'                     // pale hem trim
    ctx.beginPath()
    ctx.moveTo(hl - 1, 21.2)
    ctx.quadraticCurveTo((hl + hr) / 2, 22.6, hr + 1, 21.2)
    ctx.lineTo(hr + 1, 19.9)
    ctx.quadraticCurveTo((hl + hr) / 2, 21.3, hl - 1, 19.9)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
    path()
    ink()
    // belt + round buckle
    const bl = l + (hl - l) * 0.4, br = r + (hr - r) * 0.4
    rrect(bl - 0.2, 15.0, br - bl + 0.4, 1.3, 0.4)
    ctx.fillStyle = INK
    ctx.fill()
  }
  const buckle = (x: number): void => {
    disc(INK, x, 15.65, 1.05, false)
    disc(look.trim, x, 15.65, 0.7, false)
  }
  const sleeve = (x: number, y: number, w: number, h: number, cuff = 'rgba(255,255,255,0.4)'): void => {
    rrect(x, y, w, h, 0.9)
    ctx.fillStyle = look.robe
    ctx.fill()
    ctx.save()
    ctx.clip()
    ctx.fillStyle = cuff
    ctx.fillRect(x - 0.5, y + h - 1.3, w + 1, 1.3)
    ctx.restore()
    rrect(x, y, w, h, 0.9)
    ink()
  }
  const head = (x: number, y: number): void => {
    ctx.beginPath()
    ctx.arc(x, y, 3.7, 0, Math.PI * 2)
    ctx.fillStyle = look.skin
    ctx.fill()
    ctx.save()
    ctx.clip()
    ctx.fillStyle = 'rgba(150,70,60,0.22)'
    ctx.beginPath()
    ctx.arc(x + 2, y + 1.8, 3.7, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    ctx.beginPath()
    ctx.arc(x, y, 3.7, 0, Math.PI * 2)
    ink()
  }
  const eye = (x: number, y: number, rx: number, ry: number, lookX: number, iris = '#3a70e0'): void => {
    ctx.beginPath()
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ink(0.4)
    ctx.save()
    ctx.clip()
    const ix = x + lookX * rx * 0.4
    disc(iris, ix, y + 0.1, rx * 0.66, false)
    disc(INK, ix + lookX * 0.1, y + 0.1, rx * 0.38, false)
    disc('#ffffff', ix - rx * 0.28, y - ry * 0.3, rx * 0.24, false)
    ctx.restore()
  }
  const cheek = (x: number, y: number): void => disc('rgba(240,120,110,0.45)', x, y, 0.7, false)
  const hairCap = (x: number, y: number, back: boolean): void => {
    ctx.beginPath()
    if (back) ctx.arc(x, y, 3.7, 0, Math.PI * 2)
    else ctx.arc(x, y, 3.7, Math.PI * 1.02, Math.PI * 1.98)
    ctx.closePath()
    ctx.fillStyle = look.hair
    ctx.fill()
    ink()
  }

  const stride = ((step % 4) + 4) % 4
  const swing = stride === 1 ? 1 : stride === 3 ? -1 : 0
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)'
  ctx.beginPath()
  ctx.ellipse(8, 22.8, 5, 1.3, 0, 0, Math.PI * 2)
  ctx.fill()

  if (look.scarf) {
    drawWren(look.scarf, look.brass ?? '#d9a441')
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    return
  }

  if (facing === 'up' || facing === 'down') {
    boot(4.6, 20.4 - (swing === 1 ? 0.8 : 0), 3)
    boot(8.4, 20.4 - (swing === -1 ? 0.8 : 0), 3)
    robe(4.4, 11.6, 2.6, 13.4)
    buckle(8)
    sleeve(2.3, 12.2 + swing * 0.6, 2.2, 5.2)
    sleeve(11.5, 12.2 - swing * 0.6, 2.2, 5.2)
    disc(look.skin, 3.4, 17.9 + swing * 0.6, 1.0)
    disc(look.skin, 12.6, 17.9 - swing * 0.6, 1.0)
    head(8, 8.4)
    if (facing === 'down') {
      eye(6.5, 8.6, 1.0, 1.2, 0)
      eye(9.5, 8.6, 1.0, 1.2, 0)
      cheek(5.4, 10.1)
      cheek(10.6, 10.1)
      ctx.beginPath()                                            // smile
      ctx.moveTo(6.9, 10.8)
      ctx.quadraticCurveTo(8, 11.9, 9.1, 10.8)
      ink(0.45)
    } else {
      hairCap(8, 8.4, true)
    }
    hairCap(8, 8.4, false)
  } else {
    // In profile, facing right; facing left is the same figure mirrored.
    const reach = stride === 1 ? 2.2 : stride === 3 ? -2.2 : 0
    boot(6.2 - reach, 20.4, 3.2)
    boot(6.8 + reach, 20.4, 3.4)
    robe(5.2, 11, 3.6, 12.8)
    buckle(9)
    sleeve(7.4 + reach * 0.4, 12.4, 2.3, 5.2)
    disc(look.skin, 8.55 + reach * 0.4, 18.1, 1.0)
    head(8.2, 8.4)
    ctx.beginPath()                                              // hair at the back
    ctx.arc(8.2, 8.4, 3.7, Math.PI * 0.75, Math.PI * 1.25)
    ctx.quadraticCurveTo(6.2, 8.4, 5.6, 5.8)
    ctx.closePath()
    ctx.fillStyle = look.hair
    ctx.fill()
    ink()
    eye(9.9, 8.6, 1.05, 1.25, 0.4)
    cheek(9.2, 10.2)
    ctx.beginPath()                                              // nose bump
    ctx.moveTo(11.6, 8.8)
    ctx.quadraticCurveTo(12.5, 9.2, 11.9, 9.9)
    ink(0.4)
    ctx.beginPath()                                              // smile
    ctx.moveTo(9.4, 10.7)
    ctx.quadraticCurveTo(10.6, 11.7, 11.5, 10.6)
    ink(0.45)
    hairCap(8.2, 8.4, false)
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0)

  /** Wren: the hood framing her face, a hip-length coat, trousers and
   *  stout boots, the scarf, the satchel, and the lantern-wand. */
  function drawWren(scarf: string, brass: string): void {
    const coat = look.robe, lining = look.trim
    /** A coat from the shoulders to a short flared hem at the hip. */
    const coatBody = (l: number, r: number, hl: number, hr: number, hemY: number): void => {
      const path = (): void => {
        ctx.beginPath()
        ctx.moveTo(l, 11.4)
        ctx.quadraticCurveTo((l + r) / 2, 10.7, r, 11.4)
        ctx.quadraticCurveTo(hr + 0.3, 14.6, hr, hemY)
        ctx.quadraticCurveTo((hl + hr) / 2, hemY + 1, hl, hemY)
        ctx.quadraticCurveTo(hl - 0.3, 14.6, l, 11.4)
        ctx.closePath()
      }
      path()
      ctx.fillStyle = coat
      ctx.fill()
      ctx.save()
      path()
      ctx.clip()
      ctx.fillStyle = SHADE
      ctx.beginPath()
      ctx.ellipse(hr + 0.8, 15.6, (hr - hl) * 0.5, 5, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = 'rgba(20,16,70,0.22)'                      // the deep hem band
      ctx.fillRect(hl - 1, hemY - 1, hr - hl + 2, 2)
      ctx.restore()
      path()
      ink()
    }
    const legs = (ax: number, bx: number, lift: number, liftB: number): void => {
      for (const [x, l] of [[ax, lift], [bx, liftB]] as const) {
        rrect(x, 17.4 - l, 2.4, 3.6, 0.6)
        ctx.fillStyle = WREN_TROUSERS
        ctx.fill()
        ink(0.45)
      }
    }
    const belt = (l: number, r: number, buckleX: number): void => {
      rrect(l, 15.2, r - l, 1.1, 0.4)
      ctx.fillStyle = '#3e2b1e'
      ctx.fill()
      ink(0.35)
      rrect(buckleX - 0.7, 15.0, 1.4, 1.5, 0.3)
      ctx.fillStyle = brass
      ctx.fill()
      ink(0.35)
    }
    const buckles = (x: number): void => {
      if (!look.buckles) return
      for (const y of [12.7, 14.1]) {
        rrect(x - 0.55, y - 0.4, 1.1, 0.8, 0.2)
        ctx.fillStyle = brass
        ctx.fill()
        ink(0.3)
      }
    }
    const satchel = (x: number, y: number): void => {
      rrect(x, y, 2.6, 2.3, 0.6)
      ctx.fillStyle = WREN_LEATHER
      ctx.fill()
      ink(0.45)
      ctx.beginPath()
      ctx.moveTo(x, y + 0.2)
      ctx.lineTo(x + 2.6, y + 0.2)
      ctx.quadraticCurveTo(x + 2.6, y + 1.4, x + 1.3, y + 1.4)
      ctx.quadraticCurveTo(x, y + 1.4, x, y + 0.2)
      ctx.closePath()
      ctx.fillStyle = 'rgba(255,255,255,0.18)'
      ctx.fill()
      ink(0.35)
    }
    /** The lantern-wand: a staff from the hand up to a small brass hexagon lantern. */
    const wand = (hx: number, hy: number, topX: number, topY: number): void => {
      ctx.beginPath()
      ctx.moveTo(hx + (hx - topX) * 0.25, hy + (hy - topY) * 0.25)
      ctx.lineTo(topX, topY)
      ctx.strokeStyle = INK
      ctx.lineWidth = 1.2
      ctx.stroke()
      ctx.strokeStyle = WREN_STAFF
      ctx.lineWidth = 0.6
      ctx.stroke()
      const ly = topY + 1.2
      hexagon(topX, ly, 1.3)
      ctx.fillStyle = WREN_FLAME
      ctx.fill()
      ctx.strokeStyle = INK
      ctx.lineWidth = 0.8
      ctx.stroke()
      ctx.strokeStyle = brass
      ctx.lineWidth = 0.4
      ctx.stroke()
      disc('#fff6d6', topX, ly + 0.2, 0.42, false)
      rrect(topX - 0.8, ly - 1.85, 1.6, 0.6, 0.2)
      ctx.fillStyle = brass
      ctx.fill()
      ink(0.3)
    }
    /** The hood, round, around a face or over the back of the head. */
    const hood = (x: number, y: number): void => {
      ctx.beginPath()
      ctx.moveTo(x - 4.4, y + 3.2)
      ctx.bezierCurveTo(x - 5.4, y - 1.4, x - 3.2, y - 4.9, x, y - 4.9)
      ctx.bezierCurveTo(x + 3.2, y - 4.9, x + 5.4, y - 1.4, x + 4.4, y + 3.2)
      ctx.quadraticCurveTo(x, y + 4.3, x - 4.4, y + 3.2)
      ctx.closePath()
      ctx.fillStyle = coat
      ctx.fill()
      ctx.save()
      ctx.clip()
      ctx.fillStyle = SHADE
      ctx.beginPath()
      ctx.ellipse(x + 3.6, y + 1.6, 3.2, 4.4, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
      ctx.beginPath()
      ctx.moveTo(x - 4.4, y + 3.2)
      ctx.bezierCurveTo(x - 5.4, y - 1.4, x - 3.2, y - 4.9, x, y - 4.9)
      ctx.bezierCurveTo(x + 3.2, y - 4.9, x + 5.4, y - 1.4, x + 4.4, y + 3.2)
      ctx.quadraticCurveTo(x, y + 4.3, x - 4.4, y + 3.2)
      ctx.closePath()
      ink()
    }
    const scarfBand = (l: number, r: number): void => {
      rrect(l, 10.6, r - l, 1.9, 0.9)
      ctx.fillStyle = scarf
      ctx.fill()
      ink(0.5)
    }
    const scarfTail = (x0: number, y0: number, x1: number, y1: number, w: number): void => {
      ctx.beginPath()
      ctx.moveTo(x0, y0)
      ctx.quadraticCurveTo((x0 + x1) / 2 + 0.6, (y0 + y1) / 2, x1, y1)
      ctx.lineTo(x1 + w * 0.9, y1 + 0.3)
      ctx.quadraticCurveTo((x0 + x1) / 2 + w, (y0 + y1) / 2, x0 + w, y0)
      ctx.closePath()
      ctx.fillStyle = scarf
      ctx.fill()
      ink(0.45)
      ctx.beginPath()                                            // the fringe
      ctx.moveTo(x1 + 0.2, y1 + 0.2); ctx.lineTo(x1 + 0.1, y1 + 1)
      ctx.moveTo(x1 + w * 0.5, y1 + 0.3); ctx.lineTo(x1 + w * 0.5, y1 + 1.1)
      ink(0.35)
    }
    const face = (x: number, y: number): void => {
      head(x, y)
      ctx.beginPath()                                            // the fringe under the hood
      ctx.moveTo(x - 3.1, y - 1.4)
      ctx.quadraticCurveTo(x, y - 4.6, x + 3.1, y - 1.4)
      ctx.lineTo(x + 2.2, y - 2)
      ctx.lineTo(x + 1.3, y - 1.3)
      ctx.lineTo(x + 0.3, y - 2.1)
      ctx.lineTo(x - 0.8, y - 1.3)
      ctx.lineTo(x - 1.9, y - 2.1)
      ctx.closePath()
      ctx.fillStyle = look.hair
      ctx.fill()
      ink(0.4)
      ctx.beginPath()                                            // the lining framing the face
      ctx.arc(x, y + 0.2, 4.0, Math.PI * 0.86, Math.PI * 2.14)
      ctx.strokeStyle = INK
      ctx.lineWidth = 1.5
      ctx.stroke()
      ctx.strokeStyle = lining
      ctx.lineWidth = 0.8
      ctx.stroke()
    }

    if (facing === 'up' || facing === 'down') {
      const front = facing === 'down'
      boot(4.6, 20.4 - (swing === 1 ? 0.8 : 0), 3, WREN_BOOT, WREN_SOLE)
      boot(8.4, 20.4 - (swing === -1 ? 0.8 : 0), 3, WREN_BOOT, WREN_SOLE)
      legs(5.2, 8.5, swing === 1 ? 0.8 : 0, swing === -1 ? 0.8 : 0)
      if (!front) {                                              // seen from behind: the lantern over her shoulder
        wand(12.4, 17.6 - swing * 0.6, 13.2, 5.6)
        satchel(2.1, 15.9)
      }
      coatBody(4.6, 11.4, 3.4, 12.6, 18.4)
      if (front) {
        ctx.beginPath()                                          // the front edges and their lining
        ctx.moveTo(8, 11.6); ctx.lineTo(8.2, 18.6)
        ctx.strokeStyle = lining
        ctx.lineWidth = 0.7
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(7.6, 11.6); ctx.lineTo(7.7, 18.6)
        ink(0.35)
        buckles(9.3)
      }
      belt(4.1, 11.9, front ? 9.6 : 8)
      sleeve(2.4, 12.2 + swing * 0.6, 2.2, 4.8, lining)
      sleeve(11.4, 12.2 - swing * 0.6, 2.2, 4.8, lining)
      disc(look.skin, 3.5, 17.4 + swing * 0.6, 1.0)
      if (front) satchel(1.9, 15.9)
      if (front) {
        hood(8, 8.4)
        face(8, 8.6)
        eye(6.5, 8.9, 1.0, 1.2, 0, WREN_IRIS)
        eye(9.5, 8.9, 1.0, 1.2, 0, WREN_IRIS)
        cheek(5.5, 10.3)
        cheek(10.5, 10.3)
        ctx.beginPath()                                          // smile
        ctx.moveTo(7.1, 11)
        ctx.quadraticCurveTo(8, 11.8, 8.9, 11)
        ink(0.45)
        scarfBand(4.9, 11.1)
        scarfTail(9.6, 11.6, 10.4, 16.2, 1.5)
        wand(12.5, 17.4 - swing * 0.6, 13.6, 6.4)
        disc(look.skin, 12.5, 17.4 - swing * 0.6, 1.0)
      } else {
        disc(look.skin, 12.5, 17.4 - swing * 0.6, 1.0)
        scarfBand(4.9, 11.1)
        scarfTail(7.2, 11.8, 7.6 + swing * 0.4, 16.8, 1.6)
        hood(8, 8.4)
        ctx.beginPath()                                          // the hood's back seam
        ctx.moveTo(8, 3.8)
        ctx.quadraticCurveTo(8.3, 8, 8, 11.6)
        ink(0.35)
      }
    } else {
      // In profile, facing right; facing left is the same figure mirrored.
      const reach = stride === 1 ? 2.2 : stride === 3 ? -2.2 : 0
      const flutter = stride === 1 || stride === 3 ? 0.8 : 0
      scarfTail(6, 11.2, 1.6 - flutter, 13.4 - flutter * 1.2, 1.5)
      boot(6.2 - reach, 20.4, 3.2, WREN_BOOT, WREN_SOLE)
      boot(6.8 + reach, 20.4, 3.4, WREN_BOOT, WREN_SOLE)
      legs(6.4 - reach * 0.6, 7.2 + reach * 0.6, 0, 0)
      satchel(4.4, 15.8)
      coatBody(5.4, 11, 4.4, 12.2, 18.2)
      ctx.beginPath()                                            // the front edge and its lining
      ctx.moveTo(10.6, 11.8); ctx.quadraticCurveTo(11.2, 15, 11.8, 18.4)
      ctx.strokeStyle = lining
      ctx.lineWidth = 0.7
      ctx.stroke()
      buckles(10.4)
      belt(4.9, 11.7, 10)
      // the hood seen from the side: a round cowl behind the face
      ctx.beginPath()
      ctx.moveTo(10.4, 4.4)
      ctx.bezierCurveTo(8.4, 3.0, 4.2, 3.4, 3.6, 7.6)
      ctx.bezierCurveTo(3.2, 10.4, 4.4, 12, 6.4, 12)
      ctx.lineTo(9.6, 11.4)
      ctx.closePath()
      ctx.fillStyle = coat
      ctx.fill()
      ctx.save()
      ctx.clip()
      ctx.fillStyle = SHADE
      ctx.beginPath()
      ctx.ellipse(5.4, 11, 3.4, 2.4, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
      ctx.beginPath()
      ctx.moveTo(10.4, 4.4)
      ctx.bezierCurveTo(8.4, 3.0, 4.2, 3.4, 3.6, 7.6)
      ctx.bezierCurveTo(3.2, 10.4, 4.4, 12, 6.4, 12)
      ctx.lineTo(9.6, 11.4)
      ink()
      head(8.6, 8.6)
      ctx.beginPath()                                            // the fringe
      ctx.moveTo(6.2, 6.4)
      ctx.quadraticCurveTo(8.8, 3.8, 11.6, 6.6)
      ctx.lineTo(10.6, 6.8)
      ctx.lineTo(9.8, 6.2)
      ctx.lineTo(8.8, 7)
      ctx.lineTo(7.8, 6.3)
      ctx.closePath()
      ctx.fillStyle = look.hair
      ctx.fill()
      ink(0.4)
      ctx.beginPath()                                            // the lining at the hood's rim
      ctx.arc(8.4, 8.4, 4.0, Math.PI * 0.72, Math.PI * 1.7)
      ctx.strokeStyle = INK
      ctx.lineWidth = 1.5
      ctx.stroke()
      ctx.strokeStyle = lining
      ctx.lineWidth = 0.8
      ctx.stroke()
      eye(10.3, 8.9, 1.05, 1.25, 0.4, WREN_IRIS)
      cheek(9.6, 10.5)
      ctx.beginPath()                                            // nose bump
      ctx.moveTo(12, 9.1)
      ctx.quadraticCurveTo(12.9, 9.5, 12.3, 10.2)
      ink(0.4)
      ctx.beginPath()                                            // smile
      ctx.moveTo(9.8, 11)
      ctx.quadraticCurveTo(10.9, 11.8, 11.8, 10.9)
      ink(0.45)
      scarfBand(6, 11.2)
      sleeve(8.6 + reach * 0.3, 12.2, 2.3, 4.6, lining)
      wand(10.6 + reach * 0.3, 16.4, 14.2, 9.2)
      disc(look.skin, 10.6 + reach * 0.3, 16.4, 1.0)
    }
  }
}
