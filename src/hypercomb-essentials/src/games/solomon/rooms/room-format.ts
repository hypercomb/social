// games/solomon/rooms/room-format.ts
//
// The shape of a room: LevelDef and every word it names, the ASCII reader
// rooms are authored in, and the strict reader that admits a stored or pasted
// level. It imports nothing, so anything in the game can read a room.

// Tile codes. EMPTY is passable. WALL is the permanent grey stone (immovable —
// the wand can't touch it). BRICK is the breakable orange block the wand creates
// and destroys. CRACKED is a brick that's taken one head-butt — a second head-hit
// finishes it (the wand still clears either in a single cast).
export const EMPTY = 0
export const WALL = 1
export const BRICK = 2
export const CRACKED = 3
export type TileCode = 0 | 1 | 2 | 3

export interface Cell { col: number; row: number }

// The foes. Each archetype has a distinct movement + kill rule.
export type EnemyKind =
  | 'goblin' | 'gargoil' | 'ghost' | 'demonhead' | 'dragon' | 'panel'
  | 'neul' | 'saramandor' | 'sparkball'
export interface EnemySpawn extends Cell { kind?: EnemyKind; dir?: 1 | -1 }

// Pickups, by their kind words (the player sees the names in
// parts/built-ins.ts). `key` (Key) opens the door; `jewel` (Hex gem) and
// `treasure` (Purse) are pure score; `bell` (Chime) frees a wisp; `jar` /
// `superjar` (Ember jar / Brimming jar) fill the lantern with embers; `scroll`
// (Tinder roll) lets it hold one more; `hourglass` / `hourglassHalf` (Wax drop /
// Half drop) refill the candle to the top or to half; `fairy` (Wisp) counts
// toward a spare candle; `life` (Spare candle) is one more try. The kept
// items: `seal` (Glyph, counted at the end), `zodiac` (Star chart, widens
// the dowsing hum's reach), `wings` (Kite, doubles the candle bonus when the
// room is cleared holding it). `pageTime` (Sun dial) holds the candle still
// and `pageSpace` (Moon dial) slows every foe, each for a few seconds;
// `princess` (the Keeper) wins the climb.
// A `hidden` item sits inside a brick — destroy the covering block to reveal it.
export type ItemKind =
  | 'key' | 'jewel' | 'treasure' | 'bell' | 'jar' | 'superjar' | 'scroll'
  | 'hourglass' | 'hourglassHalf' | 'fairy' | 'life' | 'seal' | 'zodiac' | 'wings'
  | 'pageTime' | 'pageSpace' | 'princess'
  // The Hush's own interactables: a stele teaches a spell/stance, a chest hands
  // over a weapon (both E-gated, never touch-triggered), a barrier is a sealed
  // WALL cell that opens the instant its `needs` skill enters the kit.
  | 'stele' | 'chest' | 'barrier'
// `hidden` items sit inside a brick (break it to reveal). `secret` items sit in an
// EMPTY cell, invisible, and materialise only when Wren waves her wand over them —
// the signature reveal. A secret is also `hidden` until found. A
// `deep` secret is the classic make-then-break find: the first cast walls it in
// (the brick forms as normal) and only BREAKING that brick uncovers the item.
// `gives`/`needs` are the Hush's own fields: a stele/chest `gives` a CombatSkillId
// on E; a barrier `needs` one to open.
/** Room-local treasures. The pickup's taken flag is also its saved power. */
export const RELICS = {
  spring: { name: 'Fern Boots', hint: 'Jump higher from wright-stone.', glyph: '↟', color: '#80f3af' },
  bridge: { name: 'Twin Shuttle', hint: 'Duck and lay a stone to weave a second one.', glyph: '⇆', color: '#8cdcff' },
  lantern: { name: 'Amber Lens', hint: 'One wand cast uncovers even a deep secret.', glyph: '◈', color: '#ffc762' },
} as const
export type Relic = keyof typeof RELICS
export const RELIC_IDS = Object.keys(RELICS) as Relic[]

export interface ItemSpawn extends Cell {
  relic?: Relic
  kind: ItemKind; hidden?: boolean; secret?: boolean; deep?: boolean; value?: number
  gives?: CombatSkillId; needs?: CombatSkillId
}

// A rift: a wall crack that sends out a steady stream of one foe kind (the
// Echo rift for `demonhead`, the Hare warren for `saramandor`).
export type MirrorKind = 'demonhead' | 'saramandor'
export interface MirrorSpawn extends Cell { kind?: MirrorKind }

export interface LevelDef {
  name: string
  cols: number
  rows: number
  /** rows*cols tile codes, row-major. */
  tiles: number[]
  player: Cell
  door: Cell
  enemies: EnemySpawn[]
  items: ItemSpawn[]
  mirrors: MirrorSpawn[]
  /** Starting life-meter value (defaults to LIFE_FULL). */
  lifeStart?: number
  /** Visual theme the renderer bakes the room with (per-shrine identity):
   *  'sandstone' | 'verdant' | 'crystal' | 'abyss'. Defaults to sandstone. */
  theme?: string
  /** Room doors are traversed explicitly by the interconnected labyrinth. */
  interconnected?: boolean
  /** A gap in the bottom row falls forever: whatever drops through it is
   *  lost (a side-view cavern's pits). Off, the level's edge is stone all
   *  round, as every room has always had. */
  pits?: boolean
  /** Every word of the Tower, in one optional field. A stored or pasted level
   *  never carries it: `sanitizeLevel` drops it, the designer never writes it. */
  readonly tower?: TowerLevel
}

// ── The Tower's words ────────────────────────────────────────────────────
// Closed sets: each word names behaviour or a look in code. A Tower room is
// a level whose `tower` field says how it climbs; a legacy room has none.

export const DANGER_WORDS = ['roots', 'crumble', 'water', 'dark', 'draught'] as const
export const BOSS_WORDS = ['taproot', 'kiln-mother', 'saltjaw', 'mainspring', 'weathercock'] as const
export const WORLD_LOOKS = ['cellar', 'kiln', 'tide', 'loft', 'crown'] as const
export const GLYPH_WORDS = ['root-bud', 'crumble', 'sconce', 'draught', 'vault-door', 'vault-exit', 'glint', 'keepsake',
  'trader', 'plinth', 'lectern', 'exit', 'boss', 'key-spawn', 'stand', 'foe'] as const
export const ROOM_ROLES = ['opener', 'showcase', 'pool', 'boss', 'landing', 'vault'] as const
export const OFFER_EFFECTS = ['life', 'embers', 'wax-drop', 'ward', 'key-finder', 'slow-sand', 'chime'] as const
export const CHARM_EFFECTS = ['ember-start', 'drop-short', 'dowse-wide', 'ward-once', 'candle-slow', 'key-moon', 'gem-sun', 'purse-ember'] as const
export const SKILL_COUNTERS = ['crush', 'drop', 'deep', 'clean', 'wick'] as const
export type DangerWord = typeof DANGER_WORDS[number]
export type BossWord = typeof BOSS_WORDS[number]
export type WorldLook = typeof WORLD_LOOKS[number]
export type GlyphWord = typeof GLYPH_WORDS[number]
export type RoomRole = typeof ROOM_ROLES[number]
export type OfferEffect = typeof OFFER_EFFECTS[number]
export type CharmEffect = typeof CHARM_EFFECTS[number]
export type SkillCounter = typeof SKILL_COUNTERS[number]

/** Where each Tower glyph stands in a room. */
export interface TowerMarks {
  rootBuds: Cell[]; crumble: Cell[]; sconces: Cell[]; draughts: Cell[]
  vaultDoor: Cell | null; vaultExit: Cell | null; keepsake: Cell | null; glints: Cell[]
  trader: Cell | null; plinths: Cell[]; lectern: Cell | null; exit: Cell | null
  boss: Cell | null; keySpawn: Cell | null; stands: Cell[]
}
/** How a Tower room climbs: its world's look, its danger, its boss, its marks
 *  and how its foes are tuned (by spawn index; speed and wake are scales). */
export interface TowerLevel {
  readonly look: WorldLook
  readonly danger: DangerWord | 'none'
  readonly water?: { readonly start: number; readonly top: number }
  readonly gust?: 'l' | 'r' | 'alt'
  readonly boss?: { readonly word: BossWord; readonly hp: number }
  readonly marks: TowerMarks
  readonly foes: readonly { readonly index: number; readonly look: string; readonly speed: number; readonly wake: number }[]
}

/** A deep copy of a Tower room's words: plain data all the way down. */
export function cloneTowerLevel(tower: TowerLevel): TowerLevel {
  return JSON.parse(JSON.stringify(tower)) as TowerLevel
}

/** The stance plus the five things it lets Wren wield — renamed from an
 *  earlier draft's `AttainmentId`; nothing else in this repo used that name. */
export type CombatSkillId = 'stand' | 'ward' | 'sickle' | 'ember' | 'sling' | 'hold'
export const COMBAT_SKILLS: readonly CombatSkillId[] = ['stand', 'ward', 'sickle', 'ember', 'sling', 'hold']
export type WeaponKind = 'sickle' | 'sling'
export type SpellKind = 'ward' | 'ember' | 'hold'

// ASCII legend (one char per cell):
//   '#' grey WALL · 'B' orange BRICK · '.'/' ' EMPTY · 'P' player · 'D' door
//   items:  K `key` Key · b `bell` Chime (frees a wisp) ·
//           j `jewel` Hex gem (worth 500: the char carries its own value; a
//             gem with none scores ITEM_SCORE's 400) · J `jewel` Hex gem (5000) ·
//           $ `treasure` Purse (2000) · f `jar` Ember jar · F `superjar` Brimming
//           jar · / `scroll` Tinder roll · t `hourglass` Wax drop ·
//           u `hourglassHalf` Half drop · + `life` Spare candle · @ `seal` Glyph ·
//           Z `zodiac` Star chart (wider dowsing hum) · W `wings` Kite (double
//           candle bonus) · T `pageTime` Sun dial · Y `pageSpace` Moon dial ·
//           R `princess` the Keeper
//   the Hush's own steles/chests (§5.3) — a barrier has no glyph of its own:
//           it needs a `needs: CombatSkillId` no single char can carry, so
//           it rides `AsciiOpts.barriers` instead, exactly like a `deep`
//           secret already rides `AsciiOpts.hidden` (M-note, not one of the
//           source specs — this file's own established extension point):
//           A Stele of the Stand · V Ward stele · E Ember stele · H Hold stele ·
//           S Sickle chest · Q Sling chest
//   foes:   g `goblin` Bramble imp · r `gargoil` Kiln face · a `dragon` Slag
//           tortoise · s `saramandor` Flint hare · h `ghost` Murk · l `neul`
//           Dusk owlet · k `sparkball` Fizz · o `demonhead` Echo · n `panel`
//           Watch glyph
//   rifts:  M `demonhead` Echo rift · m `saramandor` Hare warren
const CHAR_TILE: Record<string, number> = { '#': WALL, 'B': BRICK }
const CHAR_ENEMY: Record<string, EnemyKind> = {
  g: 'goblin', r: 'gargoil', a: 'dragon', s: 'saramandor', h: 'ghost',
  l: 'neul', k: 'sparkball', o: 'demonhead', n: 'panel',
}
const CHAR_ITEM: Record<string, { kind: ItemKind; value?: number; gives?: CombatSkillId }> = {
  K: { kind: 'key' },
  b: { kind: 'bell' },
  j: { kind: 'jewel', value: 500 },
  J: { kind: 'jewel', value: 5000 },
  $: { kind: 'treasure', value: 2000 },
  f: { kind: 'jar' },
  F: { kind: 'superjar' },
  '/': { kind: 'scroll' },
  t: { kind: 'hourglass' },
  u: { kind: 'hourglassHalf' },
  '+': { kind: 'life' },
  '@': { kind: 'seal' },
  Z: { kind: 'zodiac' },
  W: { kind: 'wings' },
  T: { kind: 'pageTime' },
  Y: { kind: 'pageSpace' },
  R: { kind: 'princess' },
  A: { kind: 'stele', gives: 'stand' },
  V: { kind: 'stele', gives: 'ward' },
  E: { kind: 'stele', gives: 'ember' },
  H: { kind: 'stele', gives: 'hold' },
  S: { kind: 'chest', gives: 'sickle' },
  Q: { kind: 'chest', gives: 'sling' },
}

export interface AsciiOpts {
  hidden?: ItemSpawn[]
  lifeStart?: number
  /** Barriers (§5.3): a `needs: CombatSkillId` can't fit one ASCII char (a
   *  stele/chest can, since each glyph names one exact skill — CHAR_ITEM
   *  above), so a barrier rides here instead, the same way `hidden` already
   *  carries a `deep` secret's extra fields. Painted WALL, never EMPTY;
   *  `kind` is always forced to 'barrier', so callers never supply it. */
  barriers?: Omit<ItemSpawn, 'kind'>[]
}

/** Parse an ASCII room. Entity glyphs leave their cell EMPTY and record a
 *  placement; rows are padded / truncated to `cols`. Enemies face inward. */
export function fromAscii(name: string, art: string[], opts: AsciiOpts = {}): LevelDef {
  const rows = art.length
  const cols = art.reduce((m, r) => Math.max(m, r.length), 0)
  const tiles = new Array<number>(rows * cols).fill(EMPTY)
  let player: Cell = { col: 1, row: rows - 2 }
  let door: Cell = { col: cols - 2, row: rows - 2 }
  const items: ItemSpawn[] = []
  const enemies: EnemySpawn[] = []
  const mirrors: MirrorSpawn[] = []
  const inward = (c: number): 1 | -1 => (c < cols / 2 ? 1 : -1)

  for (let r = 0; r < rows; r++) {
    const line = art[r]
    for (let c = 0; c < cols; c++) {
      const ch = line[c] ?? '.'
      const i = r * cols + c
      if (ch === 'P') { player = { col: c, row: r }; continue }
      if (ch === 'D') { door = { col: c, row: r }; continue }
      if (ch === 'M') { mirrors.push({ col: c, row: r, kind: 'demonhead' }); continue }
      if (ch === 'm') { mirrors.push({ col: c, row: r, kind: 'saramandor' }); continue }
      const en = CHAR_ENEMY[ch]
      if (en) { enemies.push({ col: c, row: r, kind: en, dir: inward(c) }); continue }
      const it = CHAR_ITEM[ch]
      if (it) { items.push({ col: c, row: r, kind: it.kind, value: it.value, gives: it.gives }); continue }
      tiles[i] = CHAR_TILE[ch] ?? EMPTY
    }
  }

  for (const b of opts.barriers ?? []) {
    items.push({ ...b, kind: 'barrier' })
    tiles[b.row * cols + b.col] = WALL
  }
  for (const h of opts.hidden ?? []) {
    items.push({ ...h, hidden: true })
    const i = h.row * cols + h.col
    if (tiles[i] === EMPTY) tiles[i] = BRICK
  }

  return { name, cols, rows, tiles, player, door, enemies, items, mirrors, lifeStart: opts.lifeStart }
}

const MAX_DIM = 120
const MAX_ENTITIES = MAX_DIM * MAX_DIM
export const ENEMY_KINDS: ReadonlySet<EnemyKind> = new Set<EnemyKind>(['goblin', 'gargoil', 'ghost', 'demonhead', 'dragon', 'panel', 'neul', 'saramandor', 'sparkball'])
export const ITEM_KINDS: ReadonlySet<ItemKind> = new Set<ItemKind>(['key', 'jewel', 'treasure', 'bell', 'jar', 'superjar', 'scroll', 'hourglass', 'hourglassHalf', 'fairy', 'life', 'seal', 'zodiac', 'wings', 'pageTime', 'pageSpace', 'princess', 'stele', 'chest', 'barrier'])
export const MIRROR_KINDS: ReadonlySet<string> = new Set(['demonhead', 'saramandor'])

const isInt = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n)

function asCell(v: unknown, cols: number, rows: number): Cell | null {
  if (!v || typeof v !== 'object') return null
  const { col, row } = v as Record<string, unknown>
  if (!isInt(col) || !isInt(row) || col < 0 || col >= cols || row < 0 || row >= rows) return null
  return { col, row }
}

/** Validate untrusted level JSON into a CLEAN LevelDef, or null. Accepts BOTH the
 *  current shape (items[]/typed enemies/mirrors) and the legacy shape (key + gems)
 *  so older saved levels still load. Held to the same limits as a pasted level. */
export function sanitizeLevel(raw: unknown): LevelDef | null {
  if (!raw || typeof raw !== 'object') return null
  const d = raw as Record<string, unknown>
  const cols = d['cols'], rows = d['rows']
  if (!isInt(cols) || !isInt(rows) || cols < 1 || rows < 1 || cols > MAX_DIM || rows > MAX_DIM) return null
  const n = cols * rows
  const tilesRaw = d['tiles']
  if (!Array.isArray(tilesRaw) || tilesRaw.length !== n) return null

  const player = asCell(d['player'], cols, rows)
  const door = asCell(d['door'], cols, rows)
  if (!player || !door) return null

  const items: ItemSpawn[] = []
  if (Array.isArray(d['items'])) {
    if (d['items'].length > MAX_ENTITIES) return null
    for (const raw of d['items']) {
      const c = asCell(raw, cols, rows); if (!c) return null
      const kind = (raw as ItemSpawn)?.kind
      if (!ITEM_KINDS.has(kind)) return null
      const value = (raw as ItemSpawn).value
      const relic = (raw as ItemSpawn).relic
      if (relic !== undefined && (kind !== 'treasure' || !RELIC_IDS.includes(relic))) return null
      const secret = !!(raw as ItemSpawn).secret
      // The Hush's own fields (§5.3): a stele/chest without a real `gives`, or
      // a barrier without a real `needs`, is meaningless content — refuse the
      // whole level rather than silently drop the id, exactly like an unknown
      // `kind` above.
      const gives = (raw as ItemSpawn).gives
      if ((kind === 'stele' || kind === 'chest') && !COMBAT_SKILLS.includes(gives as CombatSkillId)) return null
      const needs = (raw as ItemSpawn).needs
      if (kind === 'barrier' && !COMBAT_SKILLS.includes(needs as CombatSkillId)) return null
      items.push({
        col: c.col, row: c.row, kind, ...(relic ? { relic } : {}),
        hidden: !!(raw as ItemSpawn).hidden || secret,   // a secret is always hidden too
        secret: secret || undefined,
        deep: (secret && !!(raw as ItemSpawn).deep) || undefined,  // deep only means anything on a secret
        value: isInt(value) ? value : undefined,
        gives: (kind === 'stele' || kind === 'chest') ? gives as CombatSkillId : undefined,
        needs: kind === 'barrier' ? needs as CombatSkillId : undefined,
      })
    }
  } else {
    const key = d['key'] == null ? null : asCell(d['key'], cols, rows)
    if (d['key'] != null && !key) return null
    if (key) items.push({ col: key.col, row: key.row, kind: 'key' })
    const gemsRaw = Array.isArray(d['gems']) ? d['gems'] : []
    if (gemsRaw.length > MAX_ENTITIES) return null
    for (const g of gemsRaw) { const c = asCell(g, cols, rows); if (!c) return null; items.push({ col: c.col, row: c.row, kind: 'jewel', value: 500 }) }
  }

  const enemiesRaw = Array.isArray(d['enemies']) ? d['enemies'] : []
  if (enemiesRaw.length > MAX_ENTITIES) return null
  const enemies: EnemySpawn[] = []
  for (const e of enemiesRaw) {
    const c = asCell(e, cols, rows); if (!c) return null
    const kindRaw = (e as EnemySpawn)?.kind
    const kind: EnemyKind = ENEMY_KINDS.has(kindRaw as EnemyKind) ? (kindRaw as EnemyKind) : 'goblin'
    enemies.push({ col: c.col, row: c.row, kind, dir: (e as EnemySpawn)?.dir === -1 ? -1 : 1 })
  }

  const mirrorsRaw = Array.isArray(d['mirrors']) ? d['mirrors'] : []
  if (mirrorsRaw.length > MAX_ENTITIES) return null
  const mirrors: MirrorSpawn[] = []
  for (const m of mirrorsRaw) {
    const c = asCell(m, cols, rows); if (!c) return null
    const k = (m as MirrorSpawn)?.kind
    mirrors.push({ col: c.col, row: c.row, kind: MIRROR_KINDS.has(k as string) ? k : 'demonhead' })
  }

  const tiles = new Array<number>(n)
  for (let i = 0; i < n; i++) { const t = Number(tilesRaw[i]); tiles[i] = Number.isFinite(t) && t >= 0 && t <= 3 ? t : 0 }

  const lifeStart = d['lifeStart']
  const theme = d['theme']
  return {
    name: typeof d['name'] === 'string' ? d['name'].slice(0, 80) : 'Imported',
    cols, rows, tiles, player, door, enemies, items, mirrors,
    theme: theme === 'sandstone' || theme === 'verdant' || theme === 'crystal' || theme === 'abyss' ? theme : undefined,
    lifeStart: isInt(lifeStart) && lifeStart > 0 ? lifeStart : undefined,
  }
}

export function cloneLevel(l: LevelDef): LevelDef {
  return {
    name: l.name, cols: l.cols, rows: l.rows,
    tiles: l.tiles.slice(),
    player: { ...l.player },
    door: { ...l.door },
    enemies: l.enemies.map(e => ({ ...e })),
    items: l.items.map(it => ({ ...it })),
    mirrors: l.mirrors.map(m => ({ ...m })),
    theme: l.theme,
    lifeStart: l.lifeStart,
    ...(l.tower ? { tower: cloneTowerLevel(l.tower) } : {}),
  }
}
