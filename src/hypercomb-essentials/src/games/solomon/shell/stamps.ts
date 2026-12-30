import { BRICK, WALL, type Cell, type LevelDef } from '../rooms/room-format.js'
import { MAX_SIDE, readStamp, type Stamp, type Stroke } from '../rooms/stamp-format.js'
import { Designer, type Tool } from './designer.js'
export { readStamp, type Stamp } from '../rooms/stamp-format.js'

export function capture(level: LevelDef, a: Cell, b: Cell): Stamp | null {
  const left = Math.min(a.col, b.col), top = Math.min(a.row, b.row)
  const width = Math.abs(a.col - b.col) + 1, height = Math.abs(a.row - b.row) + 1
  if (width > MAX_SIDE || height > MAX_SIDE || left < 0 || top < 0
    || left + width > level.cols || top + height > level.rows) return null
  const cells: Stroke[] = []
  for (let row = 0; row < height; row++) for (let col = 0; col < width; col++) {
    const here = (c: Cell) => c.col === left + col && c.row === top + row
    const item = level.items.find(here), enemy = level.enemies.find(here), mirror = level.mirrors.find(here)
    const tile = level.tiles[(top + row) * level.cols + left + col]
    if (item) cells.push({ col, row, tool: (item.relic ?? item.gives ?? item.kind) as Tool,
      value: item.value, needs: item.needs, depth: item.deep ? 'deep' : item.secret ? 'secret' : undefined })
    else if (enemy) cells.push({ col, row, tool: enemy.kind ?? 'goblin', dir: enemy.dir })
    else if (mirror) cells.push({ col, row, tool: mirror.kind === 'saramandor' ? 'firemirror' : 'mirror' })
    else if (tile === WALL || tile === BRICK) cells.push({ col, row, tool: tile === WALL ? 'wall' : 'brick' })
  }
  return readStamp(JSON.stringify({ format: 'solomon:stamp:1', width, height, cells }))
}

/** Build on a copy so an edge or a protected cell refuses the entire paste. */
export function placeStamp(editor: Designer, stamp: Stamp, at: Cell): boolean {
  const draft = new Designer(editor.level)
  if (at.col < 0 || at.row < 0 || at.col + stamp.width > draft.level.cols || at.row + stamp.height > draft.level.rows) return false
  for (const cell of stamp.cells) {
    const col = cell.col + at.col, row = cell.row + at.row
    draft.setTool('erase')
    if (!draft.paint(col, row)) return false
    draft.setTool(cell.tool)
    draft.depth = cell.depth ?? 'visible'
    if (cell.needs) draft.setBarrierNeeds(cell.needs)
    if (!draft.paint(col, row)) return false
    if (cell.value !== undefined) {
      const item = draft.level.items.find(i => i.col === col && i.row === row)
      if (item) item.value = cell.value
    }
    if (cell.dir) {
      const enemy = draft.level.enemies.find(e => e.col === col && e.row === row)
      if (enemy) enemy.dir = cell.dir
    }
  }
  editor.checkpoint()
  editor.level = draft.level
  return true
}
