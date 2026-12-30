import { RELICS, RELIC_IDS, type CombatSkillId, type Relic } from './room-format.js'

export const ITEM_TOOLS = {
  key: 'key', bell: 'bell', jewel: 'jewel', treasure: 'treasure', jar: 'jar', scroll: 'scroll',
  hourglass: 'hourglass', life: 'life', seal: 'seal', zodiac: 'zodiac', wings: 'wings',
  pageTime: 'pageTime', pageSpace: 'pageSpace', princess: 'princess',
} as const
export const ENEMY_TOOLS = {
  goblin: 'goblin', gargoil: 'gargoil', dragon: 'dragon', saramandor: 'saramandor', ghost: 'ghost',
  neul: 'neul', sparkball: 'sparkball', demonhead: 'demonhead', panel: 'panel',
} as const
/** The Hush's own six tools (§5.3) — a stele teaches the stance/a spell, a
 *  chest hands over a weapon. Keyed by the exact `CombatSkillId` each one
 *  grants, so `paint()` never needs a second lookup to know which id to
 *  write; a seventh tool, 'barrier', is a sibling literal below (its `needs`
 *  is picked separately — see `barrierNeeds` — since one tool paints a
 *  barrier requiring any of the six, not six barrier tools). */
export const STELE_CHEST_TOOLS: Readonly<Record<CombatSkillId, 'stele' | 'chest'>> = {
  stand: 'stele', ward: 'stele', ember: 'stele', hold: 'stele', sickle: 'chest', sling: 'chest',
}

export type Tool =
  | 'erase' | 'wall' | 'brick' | 'player' | 'door' | 'mirror' | 'firemirror'
  | Relic | keyof typeof ITEM_TOOLS | keyof typeof ENEMY_TOOLS
  | keyof typeof STELE_CHEST_TOOLS | 'barrier'

export const TOOLS: { tool: Tool; label: string; glyph: string }[] = [
  { tool: 'wall', label: 'Grey wall (permanent)', glyph: '▦' },
  { tool: 'brick', label: 'Wright-stone (lay / lift)', glyph: '▥' },
  { tool: 'player', label: 'Wren start', glyph: 'P' },
  { tool: 'door', label: 'Exit door', glyph: '🚪' },
  { tool: 'key', label: 'Key', glyph: '🔑' },
  { tool: 'bell', label: 'Chime (wakes a wisp)', glyph: '🎐' },
  { tool: 'jewel', label: 'Hex gem', glyph: '⬢' },
  { tool: 'treasure', label: 'Purse', glyph: '👝' },
  ...RELIC_IDS.map(tool => ({ tool, label: RELICS[tool].name + ' · ' + RELICS[tool].hint, glyph: RELICS[tool].glyph })),
  { tool: 'jar', label: 'Ember jar', glyph: '🏺' },
  { tool: 'scroll', label: 'Tinder roll (one more ember)', glyph: '📜' },
  { tool: 'hourglass', label: 'Wax drop (feeds the candle)', glyph: '💧' },
  { tool: 'life', label: 'Spare candle', glyph: '🕯' },
  { tool: 'seal', label: 'Glyph', glyph: '⬡' },
  { tool: 'zodiac', label: 'Star chart (wider dowsing)', glyph: '🗺' },
  { tool: 'wings', label: 'Kite (double candle bonus)', glyph: '🪁' },
  { tool: 'pageTime', label: 'Sun dial (candle stops)', glyph: '☀' },
  { tool: 'pageSpace', label: 'Moon dial (foes slow)', glyph: '☾' },
  { tool: 'princess', label: 'The Keeper (wins the run)', glyph: '🏮' },
  { tool: 'goblin', label: 'Bramble imp (charger)', glyph: '🌿' },
  { tool: 'gargoil', label: 'Kiln face (lobs coals)', glyph: '🧱' },
  { tool: 'dragon', label: 'Slag tortoise (rolls slag)', glyph: '🐢' },
  { tool: 'saramandor', label: 'Flint hare (sparks, bounds)', glyph: '🐇' },
  { tool: 'ghost', label: 'Murk (seeps through stone)', glyph: '🌫' },
  { tool: 'neul', label: 'Dusk owlet (dives, perches)', glyph: '🦉' },
  { tool: 'sparkball', label: 'Fizz (bouncing fuse)', glyph: '✴' },
  { tool: 'demonhead', label: 'Echo (replays your path)', glyph: '👣' },
  { tool: 'panel', label: 'Watch glyph (wall eye)', glyph: '👁' },
  { tool: 'mirror', label: 'Echo rift (wakes echoes)', glyph: '🪞' },
  { tool: 'firemirror', label: 'Hare warren (lets out hares)', glyph: '🕳' },
  { tool: 'stand', label: 'Stele of the Stand', glyph: '🧘' },
  { tool: 'ward', label: 'Ward of the Wright (stele)', glyph: '🛡' },
  { tool: 'ember', label: 'Kindle Ring (stele)', glyph: '🔥' },
  { tool: 'hold', label: 'Stillflame (stele)', glyph: '🕯' },
  { tool: 'sickle', label: 'Sickle of the Sun (chest)', glyph: '🌙' },
  { tool: 'sling', label: 'Tideglass Sling (chest)', glyph: '🌊' },
  { tool: 'barrier', label: "Sealed barrier — needs the designer's picked skill", glyph: '🚧' },
  { tool: 'erase', label: 'Erase', glyph: '⌫' },
]

export type Depth = 'visible' | 'secret' | 'deep'
export function groupOf(tool: Tool): string {
  if (Object.hasOwn(RELICS, tool)) return 'Relics'
  if (Object.hasOwn(ITEM_TOOLS, tool)) return 'Finds'
  if (Object.hasOwn(ENEMY_TOOLS, tool) || tool === 'mirror' || tool === 'firemirror') return 'Creatures'
  if (tool === 'barrier' || Object.hasOwn(STELE_CHEST_TOOLS, tool)) return 'Puzzles'
  return 'Stone'
}
