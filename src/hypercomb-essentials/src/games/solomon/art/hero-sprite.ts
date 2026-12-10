// games/solomon/art/hero-sprite.ts
//
// The hero in a room: the body, robe, hat, wand and face, drawn from the
// engine's state each frame, with the craft helpers only the hero uses.

import { Engine } from '../engine/engine.js'
import { CAST_FLASH_T, MOVE_SPEED, TILE } from '../engine/constants.js'
import { C, blink, contactShadow, easeOutBack, glow, rr, sol_hash, sol_hash2, sol_shade } from './palette.js'

// ── Dana ────────────────────────────────────────────────────

export function actor_dana(ctx: CanvasRenderingContext2D, e: Engine, time: number, punchLand: number, punchHurt: number): void {
  const p = e.player
  const f = (e.facing ?? 1) as 1 | -1
  const anim: string = e.playerAnim ?? 'idle'
  const w = p.w, h = p.h
  const cx = p.x + w / 2
  const footY = p.y + h
  const top = p.y
  const duck = !!e.ducking
  const grounded = !!e.onGround
  const vx = p.vx ?? 0, vy = p.vy ?? 0
  let speed01 = dana_clamp(Math.abs(vx) / MOVE_SPEED, 0, 1)
  if (anim === 'run' && e.walking && speed01 < 0.35) speed01 = 0.35

  const cj = e.conjureFlash ?? 0
  const casting = cj > 0
  const kf = casting ? Math.min(1, cj / CAST_FLASH_T) : 0
  const wince = punchHurt > 0.25 || (e.hurtFlash ?? 0) > 0.2

  // aim cell — both the cast line and the idle "sizing up the next block" glance
  const tc = e.targetCell()
  const txW = tc.col * TILE + TILE / 2
  const tyW = tc.row * TILE + TILE / 2

  // two-phase cast: first ~30% of the flash the arm cocks BACK (anticipation),
  // then it snaps through toward the target with a hair of overshoot.
  const pullT = casting ? (kf > 0.7 ? (1 - kf) / 0.3 : 1) : 0
  const castQ = casting && kf <= 0.7 ? easeOutBack(Math.min(1, (0.7 - kf) / 0.42)) : 0

  // ── volume-conserving squash, always anchored at the feet ──
  let k = 0
  switch (anim) {
    case 'jump': k = Math.min(0.14, Math.max(0, -vy) / 2600); break
    case 'fall': k = Math.min(0.10, Math.max(0, vy) / 5600); break
    case 'land': k = -0.20 * punchLand; break
    case 'apex': k = 0.035; break
    case 'idle':
    case 'duck': k = 0.02 * Math.sin(time * 2.6); break            // breathing
    default: break
  }
  if (casting) k -= 0.05 * pullT * (1 - castQ)                     // dip into the cast
  const scaleY = Math.max(0.72, 1 + k)
  const scaleX = 1 / scaleY

  let rot = 0
  switch (anim) {
    case 'run': rot = f * 0.11 * speed01; break                    // ~6–7° forward lean
    case 'duckWalk': rot = f * 0.06; break
    case 'skid': rot = -f * 0.18; break                            // thrown back hard
    case 'jump': rot = f * 0.05; break
    case 'fall': rot = -f * 0.03; break
    default: break
  }
  if (casting) rot += f * 0.06 * castQ

  contactShadow(ctx, cx, footY, w * (grounded ? 1 : 0.7) * (1 + (1 - scaleY) * 0.8))

  // hat-tip spring: lag ∝ −velocity, takeoff flicks, idle micro-wobble
  const hatLift = anim === 'jump' ? 2.2 : anim === 'apex' ? 1.2 : anim === 'fall' ? -0.8 : 0
  dana_tipSpring(
    time,
    dana_clamp(-vx * 0.034, -5.5, 5.5) + (anim === 'idle' ? Math.sin(time * 1.6) * 0.5 : 0),
    dana_clamp(-vy * 0.013, -4.5, 4.5),
  )
  const tdx = dana_tipX, tdy = dana_tipY

  const jx = punchHurt > 0.01 ? (sol_hash(Math.floor(time * 60) | 0) - 0.5) * 2.2 * punchHurt : 0
  ctx.save()
  ctx.translate(cx + jx, footY)
  ctx.scale(scaleX, scaleY)
  ctx.rotate(rot)
  ctx.translate(-cx, -footY)

  // ── skeleton anchors ──
  const ph = p.x / 7                                               // stride phase — feet plant
  const stepA = Math.sin(ph)
  const cosA = Math.cos(ph)
  const striding = anim === 'run' || anim === 'duckWalk'
  const lift = grounded && striding ? Math.abs(cosA) * 1.15 * speed01 : 0   // bob at 2× stride
  const swayU = anim === 'idle' ? Math.sin(time * 0.7) * 0.5 : 0   // idle weight-shift
  const ux = cx + swayU

  // cartoon proportions: a big round head sitting straight on the robe (no
  // neck), short legs, a wide bell hem
  const rH = w * 0.40
  const headY = top + h * (duck ? 0.44 : 0.31) - lift
  const robeTop = headY + rH * 0.74
  const shW = w * 0.32
  const beltY = top + h * (duck ? 0.74 : 0.66) - lift * 0.8
  const hipY = footY - h * (duck ? 0.20 : 0.26)

  // ── feet + legs (drawn first — the robe overlaps the thighs) ──
  const amp = (anim === 'duckWalk' ? 3.2 : 4.8) * speed01
  let fAx = cx - 4.3, fAy = footY, fAt = 0
  let fBx = cx + 4.3, fBy = footY, fBt = 0
  switch (anim) {
    case 'run':
    case 'duckWalk': {
      const liftA = Math.max(0, cosA) * 3.0 * speed01
      const liftB = Math.max(0, -cosA) * 3.0 * speed01
      fAx = cx - f * 1.4 + stepA * amp; fAy = footY - liftA; fAt = f * stepA * 0.18
      fBx = cx + f * 1.4 - stepA * amp; fBy = footY - liftB; fBt = -f * stepA * 0.18
      break
    }
    case 'skid':                                                    // front foot braced
      fAx = cx + f * 6.0; fAy = footY; fAt = -f * 0.3
      fBx = cx - f * 3.4; fBy = footY - 0.6; fBt = f * 0.12
      break
    case 'jump':                                                    // legs tucked
      fAx = cx - f * 0.6 - 3.2; fAy = footY - 4.6; fAt = f * 0.28
      fBx = cx + f * 1.2 + 2.6; fBy = footY - 2.8; fBt = f * 0.16
      break
    case 'apex':                                                    // the hang
      fAx = cx - 3.8; fAy = footY - 3.4; fAt = f * 0.2
      fBx = cx + 3.8; fBy = footY - 2.4; fBt = f * 0.12
      break
    case 'fall':                                                    // trailing up
      fAx = cx - f * 3.6; fAy = footY - 3.6; fAt = -f * 0.15
      fBx = cx + f * 2.6; fBy = footY - 1.4; fBt = -f * 0.05
      break
    case 'land': {                                                  // feet wide
      const wide = 4.3 + 2.4 * Math.min(1, punchLand)
      fAx = cx - wide; fBx = cx + wide
      break
    }
    case 'duck':
      fAx = cx - 4.9; fBx = cx + 4.9
      break
    default: break
  }
  const tuck = anim === 'jump' ? 2.6 : anim === 'apex' ? 1.6 : 0
  ctx.lineCap = 'round'
  for (const pass of [0, 1]) {                                     // ink under, cloth over
    ctx.strokeStyle = pass === 0 ? C.ink : sol_shade(C.danaRobeDark, -0.2)
    ctx.lineWidth = pass === 0 ? 4.6 : 2.6
    ctx.beginPath()                                                // knee thrown toward facing
    ctx.moveTo(cx - f * 1.8, hipY)
    ctx.quadraticCurveTo((cx - f * 1.8 + fAx) / 2 + f * (1.4 + tuck), (hipY + fAy) / 2 - 0.6, fAx, fAy - 1.2)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(cx + f * 1.8, hipY)
    ctx.quadraticCurveTo((cx + f * 1.8 + fBx) / 2 + f * (1.4 + tuck), (hipY + fBy) / 2 - 0.6, fBx, fBy - 1.2)
    ctx.stroke()
  }
  dana_boot(ctx, fAx, fAy, f, fAt)
  dana_boot(ctx, fBx, fBy, f, fBt)

  // ── off-hand (behind the robe): fists up while running, out at apex ──
  const shBX = ux - f * shW * 0.85
  const shBY = robeTop + 2.4
  let obx: number, oby: number, obow = -f * 2.0, fist = false
  switch (anim) {
    case 'run':
    case 'duckWalk': {
      const swing = -stepA * 3.9 * speed01                          // counter-swing
      obx = shBX - f * 1.2 + swing; oby = beltY + 1.6 - Math.abs(swing) * 0.35
      obow = -f * (2.2 + Math.abs(swing) * 0.3); fist = true
      break
    }
    case 'skid': obx = shBX - f * 4.6; oby = robeTop - 2.6; obow = -f * 2.8; break
    case 'jump': obx = shBX - f * 2.0; oby = beltY - 0.4; obow = -f * 2.4; fist = true; break
    case 'apex': obx = ux - f * (shW + 4.6); oby = shBY + 1.2; obow = -f * 1.2; break
    case 'fall': obx = ux - f * (shW + 3.4); oby = shBY - 1.8; obow = -f * 1.0; break
    case 'land': obx = ux - f * (shW + 3.2); oby = beltY + 3.4; obow = -f * 1.6; break
    case 'duck': obx = shBX - f * 1.4; oby = beltY + 2.6; obow = -f * 2.2; break
    default: obx = shBX - f * 1.6 + Math.sin(time * 2.6) * 0.3; oby = beltY + 2.8; break
  }
  dana_arm(ctx, shBX, shBY, obx, oby, obow, -0.16)
  dana_hand(ctx, obx, oby, fist)

  // ── the robe ──
  const sway = dana_clamp(vx / MOVE_SPEED, -1, 1) * 3 + (anim === 'skid' ? f * 3.5 : 0)   // hem thrown forward on the skid
  const hemLift = anim === 'jump' ? 7.6 : anim === 'apex' ? 6.2 : anim === 'run' ? 5.8 : anim === 'fall' ? 4 : 5.2
  const hemY = footY - (duck ? 3.4 : hemLift)
  const hemW = w * 0.50
    + (anim === 'fall' ? 2.6 : anim === 'apex' ? 1.2 : 0)
    + (anim === 'land' ? 1.8 * Math.min(1, punchLand) : 0)
  const scoop = (striding ? Math.sin(ph * 2) * 0.9 * speed01 : 0)
    + (anim === 'fall' ? -2.2 : anim === 'apex' ? -1.2 : 0)
    + (anim === 'land' ? 1.6 * Math.min(1, punchLand) : 0)

  // cel-shaded robe: flat blue, one shade wedge on the right flank, one pale
  // highlight stripe on the left, everything inside a fat ink outline
  ctx.fillStyle = C.danaRobe
  dana_robePath(ctx, cx, swayU, robeTop, shW, hemW, hemY, sway, scoop)
  ctx.fill()
  ctx.save()
  dana_robePath(ctx, cx, swayU, robeTop, shW, hemW, hemY, sway, scoop)
  ctx.clip()
  const midY = (robeTop + hemY) / 2
  ctx.fillStyle = 'rgba(20,16,70,0.30)'
  ctx.beginPath()
  ctx.ellipse(cx + hemW * 0.95 + sway * 0.5, midY + 1, hemW * 0.95, (hemY - robeTop) * 0.9, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.28)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(ux - shW + 1.8, robeTop + 3.2)
  ctx.quadraticCurveTo(ux - shW - 0.4 + sway * 0.35, midY, cx - hemW + sway + 3.2, hemY - 1.6)
  ctx.stroke()
  // pale scalloped hem trim
  ctx.strokeStyle = sol_shade(C.danaRobe, 0.5)
  ctx.lineWidth = 2.2
  ctx.beginPath()
  ctx.moveTo(cx - hemW + sway, hemY - 0.9)
  ctx.quadraticCurveTo(cx + sway * 0.5, hemY + 1.3 + scoop, cx + hemW + sway, hemY - 0.9)
  ctx.stroke()
  ctx.restore()
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 1.4
  ctx.lineJoin = 'round'
  dana_robePath(ctx, cx, swayU, robeTop, shW, hemW, hemY, sway, scoop)
  ctx.stroke()
  // wide collar
  ctx.fillStyle = sol_shade(C.danaRobe, 0.42)
  ctx.beginPath()
  ctx.moveTo(ux - shW * 0.9, robeTop + 1.4)
  ctx.quadraticCurveTo(ux, robeTop + 4.6, ux + shW * 0.9, robeTop + 1.4)
  ctx.quadraticCurveTo(ux, robeTop - 0.6, ux - shW * 0.9, robeTop + 1.4)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 0.9
  ctx.stroke()
  // belt: chunky dark band with a big round gold buckle
  const bw = shW + (hemW - shW) * dana_clamp((beltY - robeTop) / Math.max(1, hemY - robeTop), 0, 1)
  ctx.fillStyle = sol_shade(C.danaRobeDark, -0.45)
  rr(ctx, cx - bw * 0.96, beltY - 1.7, bw * 1.92, 3.4, 1.4)
  ctx.fill()
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 0.9
  rr(ctx, cx - bw * 0.96, beltY - 1.7, bw * 1.92, 3.4, 1.4)
  ctx.stroke()
  ctx.fillStyle = C.ink
  ctx.beginPath()
  ctx.arc(cx, beltY, 3.1, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = C.gold
  ctx.beginPath()
  ctx.arc(cx, beltY, 2.3, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = sol_shade(C.gold, -0.5)
  ctx.beginPath()
  ctx.arc(cx, beltY, 0.9, 0, Math.PI * 2)
  ctx.fill()
  const glint = Math.max(0, Math.sin(time * 2.1 + 0.7))
  ctx.fillStyle = `rgba(255,255,240,${0.35 + 0.5 * glint})`
  ctx.beginPath()
  ctx.arc(cx - 0.9, beltY - 0.9, 0.7, 0, Math.PI * 2)
  ctx.fill()
  // satchel strap over the wand shoulder, pouch on the far hip
  for (const pass of [0, 1]) {
    ctx.strokeStyle = pass === 0 ? C.ink : '#7a5330'
    ctx.lineWidth = pass === 0 ? 2.4 : 1.2
    ctx.beginPath()
    ctx.moveTo(ux + f * shW * 0.5, robeTop + 2.4)
    ctx.quadraticCurveTo(cx + f * 0.6, (robeTop + beltY) / 2 + 1, cx - f * bw * 0.72, beltY + 0.6)
    ctx.stroke()
  }
  const pxp = cx - f * (bw * 0.72 + 1.6)
  ctx.fillStyle = '#7a5330'
  rr(ctx, pxp - 2.8, beltY + 0.6, 5.6, 4.4, 1.6)
  ctx.fill()
  ctx.fillStyle = sol_shade('#7a5330', -0.28)
  rr(ctx, pxp - 2.8, beltY + 0.6, 5.6, 2, 1.2)
  ctx.fill()
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 0.9
  rr(ctx, pxp - 2.8, beltY + 0.6, 5.6, 4.4, 1.6)
  ctx.stroke()
  ctx.fillStyle = C.gold
  ctx.fillRect(pxp - 0.6, beltY + 2, 1.2, 1.2)
  // gold stars sprinkled on the robe — the wizard's polka dots
  dana_star(ctx, ux + f * 0.4, robeTop + 6.2, 1.7, 0.3, C.gold, true)
  dana_star(ctx, cx - f * 4.6 + sway * 0.5, beltY + 6.4, 1.2, 0.9, C.gold, true)
  dana_star(ctx, cx + f * 5.2 + sway * 0.6, hemY - 5.6, 1.0, 1.6, C.gold, true)

  // ── the face: gaze, blink, mood ──
  let lookX = f * 0.62, lookY = 0.10
  if (casting) {
    const dxT = txW - ux, dyT = tyW - headY
    const dl = Math.hypot(dxT, dyT) || 1
    lookX = dxT / dl
    lookY = (dyT / dl) * 0.8
  } else if (anim === 'idle' || anim === 'duck') {
    const gz = sol_hash(Math.floor(time / 1.9) * 13 + 5)
    if (gz > 0.62) {                                               // sizing up the next block
      const dxT = txW - ux, dyT = tyW - headY
      const dl = Math.hypot(dxT, dyT) || 1
      lookX = dxT / dl
      lookY = (dyT / dl) * 0.85
    } else if (gz < 0.16) { lookX = f * 0.25; lookY = -0.42 }      // wandering daydream
  } else if (anim === 'jump' || anim === 'apex') lookY = -0.25
  else if (anim === 'fall') lookY = 0.35

  const openK = wince ? 0 : 1 - blink(time, 11)
  let mood = 0
  if (wince || anim === 'skid') mood = 1
  else if (anim === 'land') mood = 3
  else if (anim === 'apex') mood = 2
  else if (casting) mood = 1
  let browK = 0
  if (wince || anim === 'skid' || casting) browK = 1
  else if (anim === 'run') browK = 0.7
  else if (anim === 'land') browK = 0.8
  else if (anim === 'apex') browK = -1
  else if (anim === 'fall') browK = -0.6
  else if (anim === 'jump') browK = -0.4

  dana_face(ctx, ux, headY, rH, f, lookX, lookY, openK, mood, browK)

  // ── the hat (drawn after the face so a ducked brim drops over the eye) ──
  const brimY = headY - (duck ? rH * 0.18 : rH * 0.64)
  const coneH = h * (duck ? 0.40 : 0.36) + hatLift
  const starPos = dana_hat(ctx, ux, brimY, w * 0.62, coneH, f, tdx, tdy - hatLift * 0.4, time)

  // ── wand arm on the facing side ──
  const shFX = ux + f * shW * 0.85
  const shFY = robeTop + 2.4
  let hwx: number, hwy: number, wbow = f * 1.9
  let wAng = f > 0 ? -0.52 : Math.PI + 0.52
  switch (anim) {
    case 'run':
    case 'duckWalk': {
      const swing = stepA * 2.8 * speed01
      hwx = shFX + f * 3.4 + swing; hwy = beltY - 0.4 - Math.abs(swing) * 0.2
      wAng += f * stepA * 0.1
      break
    }
    case 'skid': hwx = shFX + f * 5.0; hwy = robeTop - 1.8; wAng = f > 0 ? -1.1 : Math.PI + 1.1; break
    case 'jump': hwx = shFX + f * 2.2; hwy = beltY - 1.8; wAng = f > 0 ? -0.85 : Math.PI + 0.85; break
    case 'apex': hwx = ux + f * (shW + 4.8); hwy = shFY + 1.0; wAng = f > 0 ? -0.15 : Math.PI + 0.15; break
    case 'fall': hwx = shFX + f * 4.4; hwy = shFY - 2.4; wAng = f > 0 ? -0.9 : Math.PI + 0.9; break
    case 'land': hwx = ux + f * (shW + 3.4); hwy = beltY + 3.2; wAng = f > 0 ? 0.35 : Math.PI - 0.35; break
    case 'duck': hwx = shFX + f * 2.6; hwy = beltY + 1.8; break
    default: hwx = shFX + f * 3.2 + Math.sin(time * 2.6 + 0.9) * 0.25; hwy = beltY - 0.6; break
  }
  if (casting) {
    const aimA = Math.atan2(tyW - shFY, txW - shFX)
    const pullX = shFX - Math.cos(aimA) * 3.4, pullY = shFY + 2.6
    const pushX = shFX + Math.cos(aimA) * 10.2, pushY = shFY + Math.sin(aimA) * 10.2
    if (castQ <= 0) {                                              // anticipation: cock back
      hwx = dana_lerp(hwx, pullX, pullT)
      hwy = dana_lerp(hwy, pullY, pullT)
    } else {                                                       // release: snap through
      hwx = dana_lerp(pullX, pushX, castQ)
      hwy = dana_lerp(pullY, pushY, castQ)
    }
    wbow = f * (2.8 - 2.2 * Math.max(0, castQ))
    wAng = aimA - f * 0.9 * (1 - castQ)                            // easeOutBack overshoots past the aim
  }
  dana_arm(ctx, shFX, shFY, hwx, hwy, wbow, 0.02)
  dana_hand(ctx, hwx, hwy, false)
  const wandTip = dana_wand(ctx, hwx, hwy, wAng, casting ? 1 + (1 - kf) * 0.3 : 1, time)

  // ── hurt: additive whitening pressed through the whole silhouette ──
  if (punchHurt > 0.01) {
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = Math.min(1, punchHurt) * 0.5
    ctx.fillStyle = '#ffcdb8'
    dana_robePath(ctx, cx, swayU, robeTop, shW, hemW, hemY, sway, scoop)
    ctx.fill()
    ctx.beginPath()
    ctx.arc(ux, headY, rH + 0.4, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(ux - w * 0.34, brimY)
    ctx.lineTo(starPos[0], starPos[1])
    ctx.lineTo(ux + w * 0.34, brimY)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }
  ctx.restore()

  // ── additive light, blitted in world space so squash never warps it ──
  const st = dana_world(starPos[0], starPos[1], cx, footY, jx, scaleX, scaleY, rot)
  glow(ctx, C.gold, st[0], st[1], 6.5, 0.08 + 0.07 * (0.5 + 0.5 * Math.sin(time * 3.1 + 1.3)))

  if (casting) {
    const wt = dana_world(wandTip[0], wandTip[1], cx, footY, jx, scaleX, scaleY, rot)
    const sparkR = castQ > 0 ? 6.5 + (1 - kf) * 17 : 3 + pullT * 3   // grows as the flash decays
    const sparkA = castQ > 0 ? 0.2 + 0.6 * kf : 0.3 * pullT
    glow(ctx, C.MAGIC, wt[0], wt[1], sparkR, sparkA)
    if (castQ > 0) {                                               // sparkle ticks toward the target
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      for (let i = 0; i < 3; i++) {
        const jit = sol_hash2(i * 17 + 3, Math.floor(time * 24)) - 0.5
        const q = dana_clamp((0.24 + i * 0.27 + jit * 0.08) * castQ, 0, 1)
        const mx = wt[0] + (txW - wt[0]) * q
        const my = wt[1] + (tyW - wt[1]) * q + jit * 2.4
        ctx.globalAlpha = (0.75 - i * 0.18) * Math.min(1, kf * 1.6)
        dana_star(ctx, mx, my, 1.5 - i * 0.25, time * 2 + i, C.MAGIC)
      }
      ctx.restore()
    }
  }
}

// ── craft-pass helpers ──────────────────────────────────────

function dana_clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

function dana_lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

let dana_tipX = 0

let dana_tipY = 0

let dana_tipVX = 0

let dana_tipVY = 0

let dana_tipT = -1

function dana_tipSpring(time: number, tx: number, ty: number): void {
  let dt = dana_tipT < 0 ? 0.016 : time - dana_tipT
  dana_tipT = time
  dt = dana_clamp(dt, 0.001, 0.05)
  const K = 130, D = 12
  dana_tipVX += (K * (tx - dana_tipX) - D * dana_tipVX) * dt
  dana_tipVY += (K * (ty - dana_tipY) - D * dana_tipVY) * dt
  dana_tipX = dana_clamp(dana_tipX + dana_tipVX * dt, -7, 7)
  dana_tipY = dana_clamp(dana_tipY + dana_tipVY * dt, -6, 6)
}

/** Map a point drawn inside the squash/lean transform back to world space —
 *  lets the additive glows (star, wand spark) be blitted unsquashed. */
function dana_world(x: number, y: number, cx: number, footY: number, jx: number, sx: number, sy: number, rot: number): [number, number] {
  const lx = x - cx, ly = y - footY
  const c = Math.cos(rot), s = Math.sin(rot)
  return [cx + jx + (lx * c - ly * s) * sx, footY + (lx * s + ly * c) * sy]
}

/** Four-point star (hat tip, wand finial, cast sparkles). `outline` draws
 *  the cartoon ink edge under the fill. */
export function dana_star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number, color: string, outline = false): void {
  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const a = rot + i * Math.PI / 4
    const rad = (i & 1) === 0 ? r : r * 0.42
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py)
  }
  ctx.closePath()
  if (outline) {
    ctx.strokeStyle = C.ink
    ctx.lineWidth = 1.4
    ctx.lineJoin = 'round'
    ctx.stroke()
  }
  ctx.fillStyle = color
  ctx.fill()
}

/** A chunky cartoon boot: one rounded toe-forward silhouette, pale sole band,
 *  a gleam on the toe, all inside the ink outline. Drawn facing +x, mirrored
 *  by `f`. */
function dana_boot(ctx: CanvasRenderingContext2D, x: number, y: number, f: number, tilt: number): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(tilt)
  ctx.scale(f, 1)
  const path = (): void => {
    ctx.beginPath()
    ctx.moveTo(-3.4, -4.6)
    ctx.lineTo(1.4, -4.6)
    ctx.quadraticCurveTo(5.4, -4.4, 5.4, -1.6)
    ctx.quadraticCurveTo(5.4, 0, 3.8, 0)
    ctx.lineTo(-3.2, 0)
    ctx.quadraticCurveTo(-4.4, 0, -4.4, -1.2)
    ctx.lineTo(-4.4, -3.6)
    ctx.quadraticCurveTo(-4.4, -4.6, -3.4, -4.6)
    ctx.closePath()
  }
  path()
  ctx.fillStyle = sol_shade(C.danaRobeDark, -0.42)
  ctx.fill()
  ctx.save()
  path()
  ctx.clip()
  ctx.fillStyle = '#e9d8b6'                               // sole
  ctx.fillRect(-5, -1.3, 11, 2)
  ctx.fillStyle = 'rgba(255,255,255,0.22)'                // toe gleam
  ctx.beginPath()
  ctx.ellipse(2.6, -3.2, 1.6, 0.8, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  path()
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 1.3
  ctx.lineJoin = 'round'
  ctx.stroke()
  ctx.restore()
}

/** A round mitten hand (thumb bump on top) — ink disc under, skin disc over so
 *  the two lobes read as one outlined shape. */
function dana_hand(ctx: CanvasRenderingContext2D, x: number, y: number, fist: boolean): void {
  const r = fist ? 2.5 : 2.3
  const tx = x - 1.3, ty = y - 1.7, tr = fist ? 1.0 : 1.2
  ctx.fillStyle = C.ink
  ctx.beginPath()
  ctx.arc(x, y, r + 1.1, 0, Math.PI * 2)
  ctx.arc(tx, ty, tr + 1.1, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = C.face
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(tx, ty, tr, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(120,60,50,0.28)'          // palm shade
  ctx.beginPath()
  ctx.arc(x + 0.5, y + 0.7, r * 0.7, 0, Math.PI * 2)
  ctx.fill()
  if (fist) {                                     // knuckle crease
    ctx.strokeStyle = 'rgba(90,50,40,0.5)'
    ctx.lineWidth = 0.7
    ctx.beginPath()
    ctx.arc(x, y, r - 0.8, -0.4, 1.4)
    ctx.stroke()
  }
}

/** Two-segment sleeve read: a quadratic from shoulder to hand whose control
 *  point is thrown perpendicular by `bow` — the implied elbow. A lit seam
 *  runs the top of the cloth and a pale cuff band sits before the hand. */
function dana_arm(ctx: CanvasRenderingContext2D, sx0: number, sy0: number, hx: number, hy: number, bow: number, tone: number): void {
  const mx = (sx0 + hx) / 2, my = (sy0 + hy) / 2
  const dx = hx - sx0, dy = hy - sy0
  const len = Math.hypot(dx, dy) || 1
  const px = -dy / len, py = dx / len
  const ex = mx + px * bow, ey = my + py * bow
  ctx.save()
  ctx.lineCap = 'round'
  ctx.strokeStyle = C.ink                                 // ink sausage under
  ctx.lineWidth = 5.8
  ctx.beginPath()
  ctx.moveTo(sx0, sy0)
  ctx.quadraticCurveTo(ex, ey, hx, hy)
  ctx.stroke()
  ctx.strokeStyle = sol_shade(C.danaRobe, -0.04 + tone)  // the sleeve
  ctx.lineWidth = 3.6
  ctx.beginPath()
  ctx.moveTo(sx0, sy0)
  ctx.quadraticCurveTo(ex, ey, hx, hy)
  ctx.stroke()
  const t = 0.8, u = 1 - t                               // wide pale cuff
  const cxp = u * u * sx0 + 2 * u * t * ex + t * t * hx
  const cyp = u * u * sy0 + 2 * u * t * ey + t * t * hy
  ctx.strokeStyle = sol_shade(C.danaRobe, 0.5 + tone)
  ctx.lineWidth = 3.6
  ctx.beginPath()
  ctx.moveTo(cxp, cyp)
  ctx.lineTo(cxp + (hx - cxp) * 0.55, cyp + (hy - cyp) * 0.55)
  ctx.stroke()
  ctx.restore()
}

/** The wand: a thin worn-bright wooden stroke with a gold star finial.
 *  Returns the tip so the cast spark can ride it. */
function dana_wand(ctx: CanvasRenderingContext2D, x: number, y: number, ang: number, starK: number, time: number): [number, number] {
  const len = 9.4
  const dx = Math.cos(ang), dy = Math.sin(ang)
  const tx = x + dx * len, ty = y + dy * len
  ctx.save()
  ctx.lineCap = 'round'
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 3.4
  ctx.beginPath()
  ctx.moveTo(x - dx * 2.6, y - dy * 2.6)                 // butt pokes past the grip
  ctx.lineTo(tx, ty)
  ctx.stroke()
  ctx.strokeStyle = '#8a5a2c'
  ctx.lineWidth = 2.0
  ctx.beginPath()
  ctx.moveTo(x - dx * 2.6, y - dy * 2.6)
  ctx.lineTo(tx, ty)
  ctx.stroke()
  ctx.strokeStyle = '#c99a5a'                            // worn-bright top edge
  ctx.lineWidth = 0.7
  ctx.beginPath()
  ctx.moveTo(x + dx * len * 0.3 - dy * 0.5, y + dy * len * 0.3 + dx * 0.5 - 0.6)
  ctx.lineTo(tx - dy * 0.5, ty + dx * 0.5 - 0.6)
  ctx.stroke()
  dana_star(ctx, tx, ty, 2.5 * starK, time * 0.9, C.gold, true)
  ctx.fillStyle = '#fff8dc'
  ctx.beginPath()
  ctx.arc(tx, ty, 0.7 * starK, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  return [tx, ty]
}

/** The robe silhouette: rounded shoulders, flanks flaring to a swaying,
 *  scalloped hem. `shx` shifts only the shoulders (idle weight-shift) while
 *  the hem stays planted over the feet. Built as a path so the hurt-flash
 *  can retrace the same silhouette. */
function dana_robePath(ctx: CanvasRenderingContext2D, cx: number, shx: number, robeTop: number, shW: number, hemW: number, hemY: number, sway: number, scoop: number): void {
  const midY = (robeTop + hemY) / 2
  ctx.beginPath()
  ctx.moveTo(cx + shx - shW, robeTop + 2)
  ctx.quadraticCurveTo(cx + shx, robeTop - 1.6, cx + shx + shW, robeTop + 2)
  ctx.quadraticCurveTo(cx + shx + shW + 1.2 + sway * 0.35, midY, cx + hemW + sway, hemY)
  ctx.quadraticCurveTo(cx + sway * 0.5, hemY + 2.2 + scoop, cx - hemW + sway, hemY)
  ctx.quadraticCurveTo(cx + shx - shW - 1.2 + sway * 0.35, midY, cx + shx - shW, robeTop + 2)
  ctx.closePath()
}

/** Head + face. One radial skin gradient lit upper-left, shade-side jaw
 *  contour, warm torch rim, far ear, mousy fringe, and the single big eye:
 *  white, robe-blue iris, tracked pupil, torch catchlight, lidded by openK.
 *  mood: 0 soft · 1 grim · 2 open-"oh" · 3 gritted. browK: +1 determined,
 *  −1 raised. */
function dana_face(ctx: CanvasRenderingContext2D, cx: number, hy: number, rH: number, f: number, lookX: number, lookY: number, openK: number, mood: number, browK: number): void {
  // far ear + hair tufts sit BEHIND the head
  const eaX = cx - f * rH * 0.92
  ctx.fillStyle = C.ink
  ctx.beginPath()
  ctx.arc(eaX, hy + 0.4, 3.1, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = C.face
  ctx.beginPath()
  ctx.arc(eaX, hy + 0.4, 2.0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(120,60,50,0.35)'
  ctx.beginPath()
  ctx.arc(eaX, hy + 0.6, 0.9, 0, Math.PI * 2)
  ctx.fill()
  const hair = '#7a4a26'
  for (const [ox, oy, ang] of [[-0.55, -0.62, 2.6], [-0.86, -0.28, 2.95], [-0.2, -0.8, 2.2]] as const) {
    const bx = cx + f * rH * ox, by = hy + rH * oy
    const tx = bx + f * Math.cos(ang) * 3.6 * -1, ty = by + Math.sin(ang) * 3.6
    ctx.beginPath()
    ctx.moveTo(bx, by - 1.3)
    ctx.quadraticCurveTo(tx + f * 0.8, ty - 1.4, tx, ty)
    ctx.quadraticCurveTo(tx - f * 0.6, ty + 0.2, bx, by + 1.3)
    ctx.closePath()
    ctx.strokeStyle = C.ink
    ctx.lineWidth = 1.6
    ctx.lineJoin = 'round'
    ctx.stroke()
    ctx.fillStyle = hair
    ctx.fill()
  }
  // — the head: flat skin, cel shade crescent lower-right, ink outline —
  ctx.fillStyle = C.face
  ctx.beginPath()
  ctx.arc(cx, hy, rH, 0, Math.PI * 2)
  ctx.fill()
  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, hy, rH, 0, Math.PI * 2)
  ctx.clip()
  ctx.fillStyle = 'rgba(150,70,60,0.22)'
  ctx.beginPath()
  ctx.arc(cx + rH * 0.55, hy + rH * 0.45, rH * 1.0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(255,255,255,0.20)'
  ctx.beginPath()
  ctx.ellipse(cx - rH * 0.42, hy - rH * 0.5, rH * 0.32, rH * 0.18, -0.6, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.arc(cx, hy, rH, 0, Math.PI * 2)
  ctx.stroke()
  // rosy cheeks
  ctx.fillStyle = C.cheek
  ctx.beginPath()
  ctx.ellipse(cx + f * rH * 0.62, hy + rH * 0.36, 1.9, 1.3, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.ellipse(cx - f * rH * 0.18, hy + rH * 0.42, 1.5, 1.1, 0, 0, Math.PI * 2)
  ctx.fill()
  // — two big eyes in three-quarter view: near one large, far one smaller —
  const ey = hy - rH * 0.06
  const eyes: [number, number, number][] = [
    [cx + f * rH * 0.44, 2.7, 3.2],                       // near: x, rx, ry
    [cx - f * rH * 0.14, 2.0, 2.7],                       // far
  ]
  for (const [ex, rx, ry] of eyes) {
    if (openK > 0.18) {
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.ellipse(ex, ey, rx, ry * openK, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = C.ink
      ctx.lineWidth = 1.0
      ctx.stroke()
      ctx.save()
      ctx.beginPath()
      ctx.ellipse(ex, ey, rx, ry * openK, 0, 0, Math.PI * 2)
      ctx.clip()
      const ix = ex + lookX * rx * 0.42, iy = ey + lookY * ry * 0.4
      const ir = rx * 0.62
      ctx.fillStyle = sol_shade(C.danaRobe, -0.05)         // big blue iris
      ctx.beginPath()
      ctx.arc(ix, iy, ir, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = C.ink
      ctx.beginPath()
      ctx.arc(ix + lookX * 0.15, iy + lookY * 0.15, ir * 0.58, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#ffffff'                            // big catchlight + a pin
      ctx.beginPath()
      ctx.arc(ix - ir * 0.38, iy - ir * 0.42, ir * 0.36, 0, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      ctx.arc(ix + ir * 0.34, iy + ir * 0.36, ir * 0.14, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
      ctx.strokeStyle = C.ink                              // upper lid weight
      ctx.lineWidth = 1.3
      ctx.beginPath()
      ctx.ellipse(ex, ey, rx, ry * openK, 0, Math.PI * 1.1, Math.PI * 1.9)
      ctx.stroke()
    } else {
      ctx.strokeStyle = C.ink
      ctx.lineWidth = 1.3
      ctx.lineCap = 'round'
      ctx.beginPath()
      if (mood === 1) {                                    // wince: screwed shut
        ctx.moveTo(ex - rx, ey + 0.9)
        ctx.quadraticCurveTo(ex, ey - 1.4, ex + rx, ey + 0.9)
      } else {                                             // happy blink
        ctx.moveTo(ex - rx, ey - 0.2)
        ctx.quadraticCurveTo(ex, ey + 1.6, ex + rx, ey - 0.2)
      }
      ctx.stroke()
    }
  }
  // brows — determined dips toward the nose, raised floats up
  const raise = Math.max(0, -browK) * 1.2
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 1.5
  ctx.lineCap = 'round'
  for (const [ex, rx] of eyes) {
    const inner = ex + f * rx * 0.9, outer = ex - f * rx * 0.9
    const by = ey - 3.5 - raise
    ctx.beginPath()
    ctx.moveTo(outer, by - browK * 0.4)
    ctx.quadraticCurveTo(ex, by - 1.2 + browK * 0.6, inner, by + browK * 1.3)
    ctx.stroke()
  }
  // button nose
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 1.1
  const nx = cx + f * rH * 0.7, ny = hy + rH * 0.12
  ctx.beginPath()
  ctx.moveTo(nx, ny)
  ctx.quadraticCurveTo(nx + f * 2.4, ny + 0.6, nx + f * 0.6, ny + 2.4)
  ctx.stroke()
  // mouth by mood
  const mxp = cx + f * rH * 0.28
  const myp = hy + rH * 0.55
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 1.2
  if (mood === 1) {                                      // grim — corners down
    ctx.beginPath()
    ctx.moveTo(mxp - 2.6, myp + 0.6)
    ctx.quadraticCurveTo(mxp + f * 0.2, myp - 1.2, mxp + 2.6, myp + 0.6)
    ctx.stroke()
  } else if (mood === 2) {                               // the apex "oh"
    ctx.fillStyle = '#4a1a1c'
    ctx.beginPath()
    ctx.ellipse(mxp, myp + 0.3, 1.6, 2.1, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#e46a74'
    ctx.beginPath()
    ctx.ellipse(mxp, myp + 1.3, 0.9, 0.6, 0, 0, Math.PI * 2)
    ctx.fill()
  } else if (mood === 3) {                               // gritted teeth
    ctx.fillStyle = '#4a1a1c'
    rr(ctx, mxp - 2.8, myp - 0.9, 5.6, 2.2, 0.8)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#fff4e0'
    ctx.fillRect(mxp - 2.2, myp - 0.4, 4.4, 1.1)
  } else {                                               // big friendly smile
    ctx.beginPath()
    ctx.moveTo(mxp - 2.8, myp - 0.6)
    ctx.quadraticCurveTo(mxp + f * 0.3, myp + 1.9, mxp + 2.9, myp - 0.8)
    ctx.stroke()
  }
}

/** The hat is the personality: brim ellipse + tall bent cone whose tip rides
 *  the spring offsets (tdx, tdy). Gradient-lit cone, fold crease chasing the
 *  bend, warm rim on the torch edge, hat band with a gold clasp, and the
 *  gold star riding the tip. Returns the star centre for the world glow. */
function dana_hat(ctx: CanvasRenderingContext2D, cx: number, brimY: number, halfBrim: number, coneH: number, f: number, tdx: number, tdy: number, time: number): [number, number] {
  const baseHalf = halfBrim * 0.60
  // a floppy cone: rises in front, then the tip curls over and hangs BEHIND
  const tipX = cx - f * baseHalf * 1.35 + tdx
  const tipY = brimY - coneH * 0.66 + tdy
  const peakX = cx + f * baseHalf * 0.35 + tdx * 0.4
  const peakY = brimY - coneH * 1.12 + tdy * 0.5
  const cone = (): void => {
    ctx.beginPath()
    ctx.moveTo(cx - f * baseHalf, brimY - 0.4)
    ctx.quadraticCurveTo(cx - f * baseHalf * 0.3 + tdx * 0.3, brimY - coneH * 0.5, tipX, tipY)   // back edge, concave
    ctx.quadraticCurveTo(peakX, peakY, cx + f * baseHalf, brimY - 0.4)                          // front edge, bulging
    ctx.closePath()
  }
  cone()
  ctx.fillStyle = C.hat
  ctx.fill()
  ctx.save()
  cone()
  ctx.clip()
  ctx.fillStyle = 'rgba(20,10,60,0.30)'                  // shade wedge on the right
  ctx.beginPath()
  ctx.ellipse(cx + baseHalf * 1.1, brimY - coneH * 0.35, baseHalf * 1.2, coneH * 0.9, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.30)'             // highlight stroke up the left
  ctx.lineWidth = 1.6
  ctx.beginPath()
  ctx.moveTo(cx - baseHalf * 0.6, brimY - 3)
  ctx.quadraticCurveTo(cx - baseHalf * 0.25, brimY - coneH * 0.55, cx + f * baseHalf * 0.05, brimY - coneH * 0.85)
  ctx.stroke()
  ctx.restore()
  cone()
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 1.4
  ctx.lineJoin = 'round'
  ctx.stroke()
  // — band + big gold buckle —
  ctx.fillStyle = sol_shade(C.hatDark, -0.35)
  rr(ctx, cx - baseHalf * 0.98, brimY - 4.4, baseHalf * 1.96, 3.2, 1.2)
  ctx.fill()
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 0.9
  rr(ctx, cx - baseHalf * 0.98, brimY - 4.4, baseHalf * 1.96, 3.2, 1.2)
  ctx.stroke()
  const bkx = cx + f * baseHalf * 0.4
  ctx.fillStyle = C.gold
  rr(ctx, bkx - 1.5, brimY - 4.6, 3, 3.6, 0.7)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = 'rgba(255,255,255,0.75)'
  ctx.fillRect(bkx - 1, brimY - 4.1, 1, 1)
  // — brim: fat ellipse, dark underside, ink edge —
  ctx.save()
  ctx.translate(cx, brimY)
  ctx.rotate(tdx * 0.014)
  ctx.fillStyle = C.hat
  ctx.beginPath()
  ctx.ellipse(0, 0, halfBrim, 3.2, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(20,10,60,0.42)'
  ctx.beginPath()
  ctx.ellipse(0, 0.6, halfBrim - 0.4, 2.4, 0, 0, Math.PI)
  ctx.fill()
  ctx.fillStyle = 'rgba(255,255,255,0.22)'
  ctx.beginPath()
  ctx.ellipse(-halfBrim * 0.35, -1.2, halfBrim * 0.4, 0.9, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = C.ink
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.ellipse(0, 0, halfBrim, 3.2, 0, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
  // — the gold star riding the tip —
  const twk = 1 + 0.14 * Math.sin(time * 3.1 + 1.3)
  dana_star(ctx, tipX, tipY - 0.4, 2.8 * twk, time * 0.5, C.gold, true)
  ctx.fillStyle = '#fff6d8'
  ctx.beginPath()
  ctx.arc(tipX, tipY - 0.4, 0.8, 0, Math.PI * 2)
  ctx.fill()
  return [tipX, tipY - 0.4]
}

/** What a part's picture is filled with until its painter is written. */
const HERO_PORTRAIT_STUB = '#8a7bb0'

/** The hero in one of its looks, filling a `size` square: the look view's
 *  picture. A plain square until the painter is written. */
export function drawHeroPortrait(ctx: CanvasRenderingContext2D, _look: string, size: number, _time: number): void {
  ctx.fillStyle = HERO_PORTRAIT_STUB
  ctx.fillRect(0, 0, size, size)
}
