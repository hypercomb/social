import { TILE } from '../engine/constants.js'
import { RELICS, type ItemSpawn, type LevelDef } from '../rooms/room-format.js'
import { glow, tileHexPath } from './palette.js'

/** Each charm hangs in a brass mount with an inset enamel mark. */
export function paintRelic(ctx: CanvasRenderingContext2D, item: ItemSpawn, time: number): void {
  if (!item.relic) return
  const { color } = RELICS[item.relic]
  const phase = time * 2.4 + item.col
  ctx.save()
  ctx.translate((item.col + 0.5) * TILE, (item.row + 0.5) * TILE + Math.sin(phase) * 2)
  glow(ctx, color, 0, 0, 20, 0.42)
  ctx.strokeStyle = '#ffc675'; ctx.lineWidth = 1.6; ctx.fillStyle = '#15142f'
  ctx.beginPath(); tileHexPath(ctx, 0, 0, 12); ctx.fill(); ctx.stroke()
  ctx.strokeStyle = color; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 2
  ctx.beginPath()
  if (item.relic === 'spring') {
    ctx.moveTo(-5, 6); ctx.lineTo(4, 6); ctx.quadraticCurveTo(6, 1, 0, 1)
    ctx.lineTo(0, -6); ctx.lineTo(-5, -6); ctx.closePath()
    ctx.moveTo(0, -2); ctx.quadraticCurveTo(5, -2, 6, -6)
  } else if (item.relic === 'bridge') {
    for (const x of [-7, 1]) ctx.rect(x, -1, 6, 6)
    ctx.moveTo(-6, -4); ctx.quadraticCurveTo(0, -9, 6, -4)
  } else {
    ctx.arc(-1, -1, 5, 0, Math.PI * 2); ctx.moveTo(3, 3); ctx.lineTo(6, 6)
    ctx.moveTo(-3, -1); ctx.lineTo(-1, -3)
  }
  ctx.stroke()
  ctx.fillStyle = '#fff7cf'
  for (let i = 0; i < 3; i++) {
    const a = phase + i * Math.PI * 2 / 3
    ctx.fillRect(14 * Math.cos(a) - 1, 13 * Math.sin(a) - 1, 2, 2)
  }
  ctx.restore()
}

/** Small moving silhouettes behind the masonry. No randomness between frames. */
export function roomWeather(ctx: CanvasRenderingContext2D, level: LevelDef, time: number): void {
  if (!level.theme || level.tower) return
  const w = level.cols * TILE, h = level.rows * TILE
  const leaves = level.theme === 'verdant', rising = level.theme === 'abyss'
  ctx.save()
  if (leaves) {
    // Hanging fronds sway from fixed roots above the playable space.
    for (let i = 0; i < Math.ceil(w / 48); i++) {
      const x = 16 + i * 48
      let last = x
      for (let j = 0; j < 3 + (i * 13 % 9); j++) {
        const y = TILE + j * 8
        const tip = x + Math.sin(i + j * 0.44 + time * 0.55) * j * 0.85
        ctx.strokeStyle = '#274333'; ctx.lineWidth = 1.5
        ctx.beginPath(); ctx.moveTo(last, y); ctx.lineTo(tip, y + 8); ctx.stroke()
        const side = j % 2 ? 1 : -1
        ctx.fillStyle = j % 3 ? '#244638' : '#38644a'
        ctx.beginPath(); ctx.ellipse(tip + side * 4, y + 8, 6, 2.4, side * 0.65, 0, Math.PI * 2); ctx.fill()
        last = tip
      }
    }
  }
  ctx.fillStyle = leaves ? '#a2e891' : rising ? '#81a9ff' : level.theme === 'crystal' ? '#a1faff' : '#ffd399'
  for (let i = 0; i < 26; i++) {
    const phase = i * 11 + time * (0.5 + i % 3 * 0.22)
    const drift = (i * 71 + time * (6 + i % 6)) % h
    const x = (i * 137 + 24 * Math.sin(phase) + w) % w, y = rising ? h - drift : drift
    ctx.globalAlpha = 0.26 + Math.sin(phase) * 0.17
    ctx.beginPath()
    if (leaves || rising) ctx.ellipse(x, y, leaves ? 4 : 2, 1.6, phase, 0, Math.PI * 2)
    else tileHexPath(ctx, x, y, 1.5 + i % 3, phase)
    ctx.fill()
  }
  ctx.restore()
}
