import { COMBAT_SKILLS, type Cell, type CombatSkillId } from './room-format.js'
import { TOOLS, groupOf, type Depth, type Tool } from './brushes.js'

export interface Stroke extends Cell { tool: Tool; depth?: Depth; needs?: CombatSkillId; dir?: 1 | -1; value?: number }
export interface Stamp { format: 'solomon:stamp:1'; width: number; height: number; cells: Stroke[] }
export const MAX_SIDE = 24

export function readStamp(text: string): Stamp | null {
  if (text.length > 65536) return null
  try {
    const { format, width, height, cells } = JSON.parse(text)
    if (format !== 'solomon:stamp:1' || ![width, height].every(n => Number.isInteger(n) && n > 0 && n <= MAX_SIDE)
      || !Array.isArray(cells) || !cells.length || cells.length > width * height) return null
    const seen = new Set<number>()
    const clean: Stroke[] = []
    for (const { col, row, tool, depth, needs, dir, value } of cells) {
      if (!Number.isInteger(col) || !Number.isInteger(row) || col < 0 || row < 0 || col >= width || row >= height
        || seen.has(row * width + col) || !TOOLS.some(t => t.tool === tool) || ['player', 'door', 'erase'].includes(tool)) return null
      if (tool === 'barrier' ? !COMBAT_SKILLS.includes(needs) : needs !== undefined) return null
      if (depth !== undefined && (!['secret', 'deep'].includes(depth) || !['Relics', 'Finds'].includes(groupOf(tool)))) return null
      if (dir !== undefined && (groupOf(tool) !== 'Creatures' || (dir !== 1 && dir !== -1))) return null
      if (value !== undefined && (!Number.isInteger(value) || value < 0 || value > 10000
        || (tool !== 'jewel' && tool !== 'treasure' && groupOf(tool) !== 'Relics'))) return null
      seen.add(row * width + col)
      clean.push({ col, row, tool, depth, needs, dir, value })
    }
    return { format, width, height, cells: clean }
  } catch { return null }
}
