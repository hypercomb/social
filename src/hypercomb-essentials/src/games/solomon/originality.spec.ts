// games/solomon/originality.spec.ts
//
// HEXWRIGHT IS ITS OWN GAME. Nothing a player reads or hears may carry
// another game's title, maker, characters, items, signs or foes. This spec
// reads the words the game shows and fails on any banned token, naming the
// word to write instead.
//
// Four surfaces are read:
//   1. the exported tables of the story, the lore, the places, the skills,
//      the island's worlds and every Tower part (foes, items, charms, offers,
//      rooms, worlds and keepsakes, tunes, bosses), walked down every visible
//      key (name, title, words, lore …), through arrays, objects and Maps;
//   2. every string and template literal in the game's source, the story
//      queen and the shared game kit (spec and test files keep fixtures);
//   3. the values of the game's own keys in all fourteen catalogs;
//   4. every comment in those sources, specs included, for a claim that the
//      code copies another game, a mention of that game's title, or one of
//      its names of more than one word (a bare kind word stays).
//
// Each source is parsed once and the tree shared by the literal and comment
// checks; a source none of the comment words match is never walked for its
// comments.
//
// Persisted words keep their spelling (a kind word such as `goblin` is
// identifier-shaped and is never read as text; so is a lowercase path or key
// inside a sentence, and the id lines of a part member's text). A literal
// with spaces passes only through ALLOW, which is frozen: an entry may be
// removed, never added.
//
// ORIGINALITY_FILES=<glob>[,<glob>…] limits the run to the matching files
// (matched against the path from the monorepo `src/` or from the game folder).

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as ts from 'typescript'
import { describe, expect, it } from 'vitest'
import * as catalog from './hive/catalog.js'
import { BUILT_IN_FOES, BUILT_IN_ITEMS, BUILT_IN_ROWS } from './parts/built-ins.js'
import * as attainments from './places/attainments.js'
import * as chamberPlaces from './places/chamber-places.js'
import * as mossback from './places/mossback.story.js'
import * as places from './places/places.js'
import * as rpgOverworld from './places/rpg-overworld.js'
import * as sideCavern from './places/side-cavern.js'
import * as skillNames from './places/skill-names.js'
import * as story from './places/story.js'
import * as labyrinthRooms from './rooms/labyrinth-rooms.js'
import * as islandWays from './places/island-ways.js'
import * as scenes from './places/scenes.js'
import * as worlds from './places/worlds.js'
import * as designer from './shell/designer.js'
import { BUILT_IN_TUNES } from './sound/tunes.js'

const HERE = dirname(fileURLToPath(import.meta.url))
/** The monorepo's `src/` folder: every path below is written from it. */
const ROOT = join(HERE, '..', '..', '..', '..')
const GAME = 'hypercomb-essentials/src/games/solomon'
const GAMES = 'hypercomb-essentials/src/games'
const CATALOGS = 'hypercomb-shared/i18n'

// ---------------------------------------------------------------------------
// The banned words
// ---------------------------------------------------------------------------

/** Another game's title, maker, characters, items, signs and foes
 *  (case-insensitive, whole word). */
const BANNED_ORIGINAL = [
  // title, maker, characters
  'solomon', 'solomons', "solomon's", 'solomon’s', 'tecmo', 'dana', 'lihita', 'princess',
  // localized title forms already found in the catalogs
  'ソロモン', '所罗门', '솔로몬', 'соломон', 'سليمان', 'सोलोमन',
  // items and their rules
  'fairy', 'fairies', 'zodiac', 'constellation', 'golden wings', 'page of time', 'page of space',
  'seal of solomon', 'star of david', 'hexagram', 'six-pointed', 'lyra',
  // the twelve signs
  'aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio',
  'sagittarius', 'capricorn', 'aquarius', 'pisces',
  // foes
  'goblin', 'goblins', 'gargoil', 'gargoyle', 'saramandor', 'salamander', 'neul',
  'sparkball', 'spark ball', 'demonhead', 'demon head', 'demon mirror', 'panel monster',
  'dragon', 'ghost',
] as const

/** Marks that read as the other game's art (matched anywhere). */
const BANNED_GLYPHS = ['✡', '♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓', '👸'] as const

/** Our own old words, renamed on purpose: they must not creep back. The bare
 *  word `sand` stays out because `sandstone` is a persisted theme word. */
const BANNED_HOUSE = [
  'fireball', 'fireballs', 'hourglass', 'hourglasses', 'extra dana', 'star passages', 'enough sand', 'costs sand',
] as const

/** What to write instead, so a failure says what to type. */
const RENAMES: Readonly<Record<string, string>> = {
  solomon: 'Hexwright', solomons: 'Hexwright', "solomon's": 'Hexwright', 'solomon’s': 'Hexwright',
  tecmo: 'no maker name', dana: 'Wren', lihita: 'the Keeper', princess: 'the Keeper',
  'ソロモン': 'ヘクスライト', '所罗门': 'Hexwright', '솔로몬': 'Hexwright', 'соломон': 'Hexwright',
  'سليمان': 'Hexwright', 'सोलोमन': 'Hexwright',
  fairy: 'wisp', fairies: 'wisps', zodiac: 'Star chart', constellation: 'Star chart', 'golden wings': 'Kite',
  'page of time': 'Sun dial', 'page of space': 'Moon dial', 'seal of solomon': 'Glyph',
  'star of david': 'The Hexagon', hexagram: 'hexagon', 'six-pointed': 'six-sided', lyra: 'Tinder roll',
  aries: 'Warm stone', taurus: 'Moss stone', gemini: 'Frost stone', cancer: 'Deep stone',
  leo: 'a word of our own', virgo: 'a word of our own', libra: 'a word of our own', scorpio: 'a word of our own',
  sagittarius: 'a word of our own', capricorn: 'a word of our own', aquarius: 'a word of our own',
  pisces: 'a word of our own',
  goblin: 'Bramble imp', goblins: 'Bramble imps', gargoil: 'Kiln face', gargoyle: 'Kiln face',
  saramandor: 'Flint hare', salamander: 'Flint hare', neul: 'Dusk owlet', sparkball: 'Fizz', 'spark ball': 'Fizz',
  demonhead: 'Echo', 'demon head': 'Echo', 'demon mirror': 'Echo rift', 'panel monster': 'Watch glyph',
  "solomon's seal": 'Glyph', 'solomon’s seal': 'Glyph', 'constellation panel': 'Star chart', 'princess lihita': 'the Keeper',
  hexagrams: 'hexagons',
  dragon: 'Slag tortoise', ghost: 'Murk',
  '✡': '⬡', '👸': '🏮',
  fireball: 'ember', fireballs: 'embers', hourglass: 'Wax drop or Stillflame', hourglasses: 'Wax drops',
  'extra dana': 'Spare candle', 'star passages': 'Hexagon Passages', 'enough sand': 'enough wax',
  'costs sand': 'costs wax',
}

/** A comment that claims the code copies another game, or names that game. */
const COPY_CLAIM = [/\bNES\b/, /tecmo|faithful|clone of|remaster/i, /solomon['’]s key/i] as const

/** The other game's names a comment may not use either: every name of more
 *  than one word in BANNED_ORIGINAL, and the names that only read as theirs
 *  together (a bare `seal` or `panel` is a kind word and stays). */
const COMMENT_BANNED = [
  ...BANNED_ORIGINAL.filter(token => /[\s-]/.test(token)),
  "solomon's seal", 'solomon’s seal', 'constellation panel', 'princess lihita', 'lihita', 'hexagram', 'hexagrams',
] as const

/** The keys a table shows a player. */
const VISIBLE_KEYS = new Set([
  'name', 'title', 'label', 'words', 'text', 'description', 'subtitle', 'clue', 'question', 'answers', 'retry',
  'insight', 'lore', 'role', 'lines', 'eyebrow', 'glyph', 'empty', 'hint', 'caption', 'offer', 'effect', 'note',
])

/** The catalog keys the game owns. */
const CATALOG_KEYS = new Set([
  'slash.solomon', 'command-line.solomon', 'slash.story', 'slash.hexwright', 'command-line.hexwright',
])
const CATALOG_PREFIXES = ['hexwright.', 'solomon.'] as const

/** The only literals that may carry a banned word, each with its reason.
 *  FROZEN: an entry may be removed, never added. */
const ALLOW: readonly { readonly file: string; readonly literal: string; readonly why: string }[] = [
  { file: `${GAME}/solomon.drone.ts`, literal: "Solomon's Key", why: 'jwize kept the launcher label, 2026-12-09' },
  { file: `${GAME}/solomon.queen.ts`, literal: '/solomon design', why: 'the typed first word, kept beside /hexwright' },
  { file: `${GAME}/places/mossback.story.ts`, literal: 'Timbers, then dark, then a goblin.', why: 'persisted story bytes' },
]
const ALLOW_LENGTH = 3

// ---------------------------------------------------------------------------
// The scanner
// ---------------------------------------------------------------------------

interface Hit {
  readonly file: string
  readonly line: number
  readonly text: string
  readonly token: string
}

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** A whole-word, case-insensitive test for one token. */
const wordTest = (token: string): RegExp =>
  new RegExp('(?<![\\p{L}\\p{N}])' + escapeRegExp(token) + '(?![\\p{L}\\p{N}])', 'iu')
/** One cheap pass that says whether any of the tokens may be in a text at
 *  all (no word edges): a text it misses holds none of them, so the per-token
 *  tests run only on the few texts it catches. */
const anyOf = (tokens: readonly string[]): RegExp => new RegExp(tokens.map(escapeRegExp).join('|'), 'iu')
const WORD_TOKENS: readonly string[] = [...BANNED_ORIGINAL, ...BANNED_HOUSE]
const WORD_TESTS = WORD_TOKENS.map(token => ({ token, test: wordTest(token) }))
const ANY_WORD = anyOf([...WORD_TOKENS, ...BANNED_GLYPHS])
const COMMENT_TESTS = COMMENT_BANNED.map(token => ({ token, test: wordTest(token) }))
const ANY_COMMENT_WORD = anyOf(COMMENT_BANNED)

/** A lowercase path or key inside a sentence (`documentation/solomon-story-addons.md`,
 *  `game:solomon`) names a persisted file or word, never the game: it is
 *  joined by a slash or a colon AND holds a dot, an `@` or a `word:` prefix.
 *  A typed command (`/solomon`) starts with its slash and is still read, and
 *  so is a plain pair such as `goblin/wisp`. */
const PATH_SHAPE = /^[a-z0-9._~-]+(?:[/:][a-z0-9._~@-]+)+$/
const isPathWord = (bare: string): boolean => PATH_SHAPE.test(bare) && (/[.@]/.test(bare) || /^[a-z-]+:/.test(bare))

/** The banned tokens a text carries. */
function bannedIn(text: string): string[] {
  if (!ANY_WORD.test(text)) return []
  const words = text.split(/(\s+)/).map(word => {
    const bare = word.replace(/^[(“"'‘]+|[)”"'’.,;:!?]+$/g, '')
    return isPathWord(bare) ? word.replace(bare, ' ') : word
  }).join('')
  const found: string[] = []
  for (const { token, test } of WORD_TESTS) if (test.test(words)) found.push(token)
  for (const glyph of BANNED_GLYPHS) if (words.includes(glyph)) found.push(glyph)
  return found
}

/** A literal a player may read: it has a space, a capital or a non-ASCII
 *  letter. An identifier-shaped literal (no space, starting lowercase, `@` or
 *  a digit) is a code or persisted word and is never read as text. */
function readsAsText(text: string): boolean {
  const spaced = /\s/.test(text)
  if (!spaced && /^[a-z@0-9]/.test(text)) return false
  return spaced || /^[A-Z]/.test(text) || /[^\x00-\x7f]/.test(text)
}

const allowed = (file: string, text: string): boolean =>
  ALLOW.some(entry => entry.file === file && entry.literal === text)

/** A part member's text (first line `solomon:<family> <version>`) carries
 *  persisted kind words as ids; only its visible fields (`name`, `note` …)
 *  are read as text, and the names a keepsake line ends with
 *  (`set <id> <name>`, `piece <id> <look> <name>`). */
const MEMBER_HEAD = /^solomon:[a-z-]+ \d+\n/
/** The words before a keepsake line's name. */
const NAMED_LINE_LEADS: Readonly<Record<string, number>> = { set: 2, piece: 3 }
function memberText(text: string): string {
  if (!MEMBER_HEAD.test(text)) return text
  return text.split('\n').flatMap(line => {
    const words = line.split(' ')
    const lead = NAMED_LINE_LEADS[words[0]!]
    if (lead !== undefined) return words.length > lead ? [words.slice(lead).join(' ')] : []
    const space = line.indexOf(' ')
    return space > 0 && VISIBLE_KEYS.has(line.slice(0, space)) ? [line.slice(space + 1)] : []
  }).join('\n')
}

/** A source's tree. Parents are not set: every walk below goes down with
 *  `ts.forEachChild` and passes the tree wherever a position is read. */
const parse = (file: string, source: string): ts.SourceFile =>
  ts.createSourceFile(file, source, ts.ScriptTarget.ES2022, false, ts.ScriptKind.TS)

/** Every literal in a source that reads as text and carries a banned word. */
function literalHits(file: string, source: string, tree: ts.SourceFile = parse(file, source)): Hit[] {
  const hits: Hit[] = []
  const look = (node: ts.Node, text: string): void => {
    if (!readsAsText(text) || allowed(file, text)) return
    const line = tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1
    for (const token of bannedIn(memberText(text))) hits.push({ file, line, text, token })
  }
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) look(node, node.text)
    else if (ts.isTemplateExpression(node)) {
      look(node.head, node.head.text)
      for (const span of node.templateSpans) look(span.literal, span.literal.text)
    }
    ts.forEachChild(node, visit)
  }
  visit(tree)
  return hits
}

/** The node kinds whose text is a word or a literal: their bytes are never
 *  read for comments (a `//` inside a string is not a comment). */
const isOpaque = (node: ts.Node): boolean =>
  ts.isIdentifier(node) || ts.isPrivateIdentifier(node) || ts.isLiteralExpression(node) ||
  ts.isTemplateLiteralToken(node) || node.kind === ts.SyntaxKind.JsxText

/** Every comment in a source, each once, in order. The tree is walked with
 *  `ts.forEachChild`; the text of a node that its child nodes do not cover
 *  (its punctuation, keywords and trivia, never a literal) is run through the
 *  scanner, which reads each comment there as a token. That reaches every
 *  comment in the file, a comment inside an empty block or before a closing
 *  brace included. */
function commentsOf(source: string, tree: ts.SourceFile): ts.CommentRange[] {
  const scanner = ts.createScanner(ts.ScriptTarget.ES2022, false, ts.LanguageVariant.Standard, source)
  const comments: ts.CommentRange[] = []
  const scan = (start: number, end: number): void => {
    if (end <= start) return
    scanner.resetTokenState(start)
    for (let token = scanner.scan(); token !== ts.SyntaxKind.EndOfFileToken && scanner.getTokenStart() < end; token = scanner.scan()) {
      if (token === ts.SyntaxKind.SingleLineCommentTrivia || token === ts.SyntaxKind.MultiLineCommentTrivia) {
        comments.push({ pos: scanner.getTokenStart(), end: scanner.getTokenEnd(), kind: token })
      }
    }
  }
  const visit = (node: ts.Node, from: number): void => {
    if (isOpaque(node)) return
    let cursor = from
    ts.forEachChild(node, child => {
      const start = child.getStart(tree)
      scan(cursor, start)
      visit(child, start)
      cursor = child.end
    })
    scan(cursor, node.end)
  }
  visit(tree, 0)
  return comments
}

/** Whether a source may hold a comment hit at all. A comment is a slice of
 *  its source with the same neighbours, so a source none of the claims and
 *  names match holds no hit, and its comments need not be read. */
const mayHoldCommentHit = (source: string): boolean =>
  COPY_CLAIM.some(claim => claim.test(source)) || ANY_COMMENT_WORD.test(source)

/** Every comment in a source that claims the code copies another game, or
 *  names that game or one of its many-word names. The tree is asked for only
 *  when the source may hold a hit. */
function commentHits(file: string, source: string, treeOf: () => ts.SourceFile = () => parse(file, source)): Hit[] {
  if (!mayHoldCommentHit(source)) return []
  const tree = treeOf()
  const hits: Hit[] = []
  for (const range of commentsOf(source, tree)) {
    const text = source.slice(range.pos, range.end)
    const line = tree.getLineAndCharacterOfPosition(range.pos).line + 1
    for (const claim of COPY_CLAIM) {
      const match = claim.exec(text)
      if (match) hits.push({ file, line, text: text.trim(), token: match[0] })
    }
    if (!ANY_COMMENT_WORD.test(text)) continue
    for (const { token, test } of COMMENT_TESTS) if (test.test(text)) hits.push({ file, line, text: text.trim(), token })
  }
  return hits
}

/** Every string a table shows a player, with its path: walked down its
 *  visible keys, through objects, arrays and Maps. */
function visibleStrings(table: unknown, name: string): { readonly path: string; readonly value: string }[] {
  const found: { readonly path: string; readonly value: string }[] = []
  const seen = new WeakSet<object>()
  const walk = (value: unknown, visible: boolean, path: string): void => {
    if (typeof value === 'string') {
      if (visible) found.push({ path, value })
      return
    }
    if (!value || typeof value !== 'object' || seen.has(value)) return
    seen.add(value)
    if (value instanceof Map) {
      for (const [key, item] of value) walk(item, visible, `${path}.get(${String(key)})`)
      return
    }
    if (Array.isArray(value)) {
      value.forEach((item, index) => walk(item, visible, `${path}[${index}]`))
      return
    }
    for (const [key, item] of Object.entries(value)) walk(item, VISIBLE_KEYS.has(key), `${path}.${key}`)
  }
  walk(table, false, name)
  return found
}

/** Every visible string in a table that reads as text and carries a banned word. */
function tableHits(file: string, table: unknown, name: string): Hit[] {
  return visibleStrings(table, name)
    .filter(({ value }) => readsAsText(value) && !allowed(file, value))
    .flatMap(({ path, value }) => bannedIn(value).map(token => ({ file, line: 0, text: `${path}: ${value}`, token })))
}

/** Every catalog value under the game's own keys that carries a banned word. */
function catalogHits(file: string, catalog: Readonly<Record<string, unknown>>): Hit[] {
  const hits: Hit[] = []
  for (const [key, value] of Object.entries(catalog)) {
    if (typeof value !== 'string') continue
    if (!CATALOG_KEYS.has(key) && !CATALOG_PREFIXES.some(prefix => key.startsWith(prefix))) continue
    for (const token of bannedIn(value)) hits.push({ file, line: 0, text: `${key}: ${value}`, token })
    for (const claim of COPY_CLAIM) {
      const match = claim.exec(value)
      if (match) hits.push({ file, line: 0, text: `${key}: ${value}`, token: match[0] })
    }
  }
  return hits
}

const describeHit = (hit: Hit): string =>
  `${hit.file}${hit.line ? `:${hit.line}` : ''} ${JSON.stringify(hit.text)} carries '${hit.token}'` +
  ` — write '${RENAMES[hit.token.toLowerCase()] ?? RENAMES[hit.token] ?? 'a word of our own'}'`

// ---------------------------------------------------------------------------
// The filter and the files
// ---------------------------------------------------------------------------

/** Splits a glob list on the commas that sit outside braces. */
function splitGlobs(list: string): string[] {
  const globs: string[] = []
  let depth = 0
  let current = ''
  for (const character of list) {
    if (character === '{') depth++
    if (character === '}') depth--
    if (character === ',' && depth === 0) {
      globs.push(current.trim())
      current = ''
    } else current += character
  }
  globs.push(current.trim())
  return globs.filter(glob => glob.length > 0)
}

/** A glob as a pattern: `**` crosses folders, `*` and `?` stay inside one,
 *  `{a,b}` picks one of its parts. */
function globPattern(glob: string): RegExp {
  let pattern = ''
  for (let index = 0; index < glob.length; index++) {
    const character = glob[index]
    if (character === '*' && glob[index + 1] === '*') {
      index++
      if (glob[index + 1] === '/') {
        index++
        pattern += '(?:.*/)?'
      } else pattern += '.*'
    } else if (character === '*') pattern += '[^/]*'
    else if (character === '?') pattern += '[^/]'
    else if (character === '{') pattern += '(?:'
    else if (character === '}') pattern += ')'
    else if (character === ',') pattern += '|'
    else pattern += escapeRegExp(character)
  }
  return new RegExp(`^${pattern}$`)
}

const FILTER = splitGlobs(process.env['ORIGINALITY_FILES'] ?? '').map(globPattern)

/** Whether a file (its path from the monorepo `src/`) is in this run. */
function inRun(file: string): boolean {
  if (FILTER.length === 0) return true
  const fromGame = file.startsWith(`${GAME}/`) ? file.slice(GAME.length + 1) : null
  return FILTER.some(pattern => pattern.test(file) || (fromGame !== null && pattern.test(fromGame)))
}

const toPath = (absolute: string): string => relative(ROOT, absolute).split('\\').join('/')

function sourcesUnder(folder: string): string[] {
  const found: string[] = []
  for (const entry of readdirSync(folder)) {
    const full = join(folder, entry)
    if (statSync(full).isDirectory()) found.push(...sourcesUnder(full))
    else if (entry.endsWith('.ts') && entry !== 'index.ts' && !entry.endsWith('-keys.ts')) found.push(full)
  }
  return found
}

const isFixture = (file: string): boolean => /\.(spec|test)\.ts$/.test(file)

/** Every source the spec reads: the game, the story queen and the game kit. */
function allSources(): string[] {
  const outside = [
    join(ROOT, GAMES, 'story.queen.ts'),
    join(ROOT, GAMES, 'game-guards.ts'),
    ...['kit', 'look'].flatMap(folder => (existsSync(join(ROOT, GAMES, folder)) ? sourcesUnder(join(ROOT, GAMES, folder)) : [])),
  ].filter(file => existsSync(file))
  return [...sourcesUnder(HERE), ...outside].map(toPath).filter(inRun).sort()
}

const read = (file: string): string => readFileSync(join(ROOT, file), 'utf8')

/** Each source read once and parsed at most once, shared by the literal and
 *  comment checks. */
const SOURCES = new Map<string, string>()
const TREES = new Map<string, ts.SourceFile>()
function sourceOf(file: string): string {
  let source = SOURCES.get(file)
  if (source === undefined) {
    source = read(file)
    SOURCES.set(file, source)
  }
  return source
}
function treeOf(file: string): ts.SourceFile {
  let tree = TREES.get(file)
  if (!tree) {
    tree = parse(file, sourceOf(file))
    TREES.set(file, tree)
  }
  return tree
}

/** Member texts as a table: each row's visible fields under `text`. */
const memberRows = (rows: readonly string[]): { readonly text: readonly string[] } => ({ text: rows.map(memberText) })

/** A pack's member rows, read from its source: the packs stand beside this
 *  spec in the folder order, so it reads their text instead of importing
 *  them. Every string literal in the file that opens a member is a row. */
function packRows(file: string): string[] {
  const tree = ts.createSourceFile(file, read(file), ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS)
  const rows: string[] = []
  const visit = (node: ts.Node): void => {
    if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && MEMBER_HEAD.test(node.text)) rows.push(node.text)
    ts.forEachChild(node, visit)
  }
  visit(tree)
  return rows
}
const PACKS = ['tower-common', 'cellar', 'kiln', 'tide', 'loft', 'crown'] as const

/** The boss table, read off the catalog's namespace: until the catalog
 *  exports it this is undefined, and the check that every table holds words
 *  fails by name. */
const bossText = (catalog as Readonly<Record<string, unknown>>)['BOSS_TEXT']

/** The exported tables, with the file each is written in. A table keyed by
 *  ids (skill names, boss words) is given as its values under a visible key. */
const TABLES: readonly { readonly file: string; readonly name: string; readonly table: unknown }[] = [
  { file: `${GAME}/places/attainments.ts`, name: 'attainments', table: attainments },
  { file: `${GAME}/places/story.ts`, name: 'story', table: story },
  { file: `${GAME}/places/rpg-overworld.ts`, name: 'rpg-overworld', table: rpgOverworld },
  { file: `${GAME}/places/skill-names.ts`, name: 'skill-names', table: { name: Object.values(skillNames.SKILL_NAMES) } },
  { file: `${GAME}/places/places.ts`, name: 'places', table: places },
  { file: `${GAME}/places/chamber-places.ts`, name: 'chamber-places', table: chamberPlaces },
  { file: `${GAME}/places/side-cavern.ts`, name: 'side-cavern', table: sideCavern },
  { file: `${GAME}/places/mossback.story.ts`, name: 'mossback', table: mossback },
  { file: `${GAME}/rooms/labyrinth-rooms.ts`, name: 'labyrinth-rooms', table: labyrinthRooms },
  { file: `${GAME}/shell/designer.ts`, name: 'designer', table: designer },
  // the island's worlds, scenes and ways
  { file: `${GAME}/places/worlds.ts`, name: 'worlds', table: worlds },
  { file: `${GAME}/places/scenes.ts`, name: 'scenes', table: scenes },
  { file: `${GAME}/places/island-ways.ts`, name: 'island-ways', table: islandWays },
  // every Tower part: foes, items, charms, shop offers, rooms, worlds and their keepsakes, tunes, bosses
  { file: `${GAME}/parts/built-ins.ts`, name: 'built-in-foes', table: { name: BUILT_IN_FOES } },
  { file: `${GAME}/parts/built-ins.ts`, name: 'built-in-items', table: { name: BUILT_IN_ITEMS } },
  { file: `${GAME}/parts/built-ins.ts`, name: 'built-in-rows', table: memberRows(BUILT_IN_ROWS) },
  ...PACKS.map(pack => {
    const file = `${GAME}/packs/${pack}/${pack}.rows.ts`
    return { file, name: pack, table: memberRows(packRows(file)) }
  }),
  { file: `${GAME}/parts/built-ins.ts`, name: 'tunes', table: memberRows(BUILT_IN_TUNES) },
  { file: `${GAME}/hive/catalog.ts`, name: 'held-parts', table: { name: Object.values(catalog.HELD_PART_TEXT) } },
  { file: `${GAME}/hive/catalog.ts`, name: 'bosses', table: { name: bossText ? Object.values(bossText) : undefined } },
]

// ---------------------------------------------------------------------------
// The checks
// ---------------------------------------------------------------------------

describe('originality: the scanner itself', () => {
  it('reads a player-facing literal and skips a persisted word', () => {
    const source = [
      "const a = 'goblin'",
      "const b = 'A goblin bites'",
      'const c = `Dana has ${n} lives`',
      "const d = 'Costs sand to cast.'",
      "const e = 'sandstone walls'",
      "const f = 'Mark ✡'",
      "const g = 'see // a ghost here'",
      "import x from './goblin hall.js'",
      "const h = 'fairyCount'",
      "const i = 'see documentation/solomon-story-addons.md, or game:solomon.'",
      "const j = 'type /solomon design'",
      "const k = 'Wren (once Dana/x)'",
    ].join('\n')
    expect(literalHits('x.ts', source).map(hit => `${hit.line} ${hit.token}`)).toEqual([
      '2 goblin', '3 dana', '4 costs sand', '6 ✡', '7 ghost', '11 solomon', '12 dana',
    ])
  })

  it('reads a comment for a copy claim, and only a comment', () => {
    const source = [
      '// a faithful copy of nothing',
      "const a = 'faithful' // the NES way",
      '/* a clone of it */ const b = 1',
      '// a goblin is a kind word, not a claim',
      "/** the Solomon's Key way, remastered */",
      "const c = \"Solomon's Key\" // the label only",
    ].join('\n')
    expect(commentHits('x.ts', source).map(hit => `${hit.line} ${hit.token}`)).toEqual([
      '1 faithful', '2 NES', '3 clone of', "5 remaster", "5 Solomon's Key",
    ])
  })

  it('reads a comment for the other game\'s many-word names, wherever the comment sits', () => {
    const source = [
      '// the Golden Wings warp ahead',
      'function a(): void { /* a Solomon\'s Seal */ }',
      'const b = {',
      '  c: 1,',
      '  // a constellation panel, then Princess Lihita',
      '}',
      "const d = 'a // hexagram in a string' // a hexagram",
      '/** a `seal`, a `wings` and a panel monster */',
      '// a `seal` kept, a `zodiac` held, a `panel` foe',
    ].join('\n')
    expect(commentHits('x.ts', source).map(hit => `${hit.line} ${hit.token}`)).toEqual([
      '1 golden wings', "2 solomon's seal", '5 constellation panel', '5 princess lihita', '5 lihita',
      '7 hexagram', '8 panel monster',
    ])
  })

  it('reads a part member by its visible fields only', () => {
    const source = [
      'const a = `solomon:foe 1\\nid goblin\\nname Bramble imp\\nnote Walks its ledge.\\nbehaviour goblin\\nend\\n`',
      'const b = `solomon:foe 1\\nid imp\\nname Goblin\\nnote A fairy friend.\\nend\\n`',
      'const c = `not a member\\nid goblin\\n`',
    ].join('\n')
    expect(literalHits('x.ts', source).map(hit => `${hit.line} ${hit.token}`)).toEqual(['2 fairy', '2 goblin', '3 goblin'])
  })

  it('walks a table down its visible keys only', () => {
    const table = { ROWS: [{ id: 'goblin', name: 'Goblin den', note: { words: 'A fairy waits' }, look: 'Dragon' }] }
    expect(tableHits('x.ts', table, 't').map(hit => hit.token)).toEqual(['goblin', 'fairy'])
  })

  it('walks a table held in a Map', () => {
    const table = { M: new Map([['a', { name: 'Goblin den' }]]) }
    expect(tableHits('x.ts', table, 't').map(hit => hit.token)).toEqual(['goblin'])
  })

  it('reads an id-keyed table by its values, given under a visible key', () => {
    expect(tableHits('x.ts', { name: Object.values({ ward: 'Ward of Solomon' }) }, 't').map(hit => hit.token)).toEqual(['solomon'])
    expect(tableHits('x.ts', { SKILL_NAMES: { ward: 'Ward of Solomon' } }, 't')).toEqual([])
  })

  it('reads a member row\'s keepsake names, never its ids or looks', () => {
    const row = 'solomon:tower-world 1\nid goblin-wood\nname Wood\nset fairy-set Princess hoard\npiece dana-a dragon Goblin cup\nend\n'
    expect(tableHits('x.ts', memberRows([row]), 't').map(hit => hit.token)).toEqual(['princess', 'goblin'])
  })

  it('reads a catalog value for banned words and for a copy claim, under the game\'s keys only', () => {
    const catalog = {
      'hexwright.a': 'A faithful NES tribute',
      'solomon.b': 'Wren meets a goblin',
      'slash.hexwright': 'Play Hexwright',
      'other.c': 'A goblin elsewhere',
    }
    expect(catalogHits('x.json', catalog).map(hit => hit.token)).toEqual(['NES', 'faithful', 'goblin'])
  })

  it('skips a persisted path or key in a sentence, never a plain pair of words', () => {
    const source = [
      'const a = "See documentation/solomon-story-addons.md and game:solomon"',
      'const b = "Type /solomon to begin"',
      'const c = "A goblin/wisp pair"',
    ].join('\n')
    expect(literalHits('x.ts', source).map(hit => `${hit.line} ${hit.token}`)).toEqual(['2 solomon', '3 goblin'])
  })

  it('lets an ALLOW literal pass only in its own file', () => {
    const source = 'const label = "Solomon\'s Key"'
    expect(literalHits(`${GAME}/solomon.drone.ts`, source)).toEqual([])
    expect(literalHits(`${GAME}/shell/overlay.ts`, source).length).toBeGreaterThan(0)
  })

  it('matches the filter from the monorepo or from the game folder', () => {
    const patterns = splitGlobs('places/*.ts,{hive,shell}/x.ts').map(globPattern)
    expect(patterns.map(pattern => pattern.source)).toHaveLength(2)
    expect(patterns[0]!.test('places/story.ts')).toBe(true)
    expect(patterns[0]!.test('places/deep/story.ts')).toBe(false)
    expect(patterns[1]!.test('shell/x.ts')).toBe(true)
    expect(globPattern('**/story.queen.ts').test(`${GAMES}/story.queen.ts`)).toBe(true)
  })
})

describe('originality: Hexwright is its own game', () => {
  const sources = allSources()

  it('the ALLOW list is frozen, and every entry still stands where it says', () => {
    expect(ALLOW).toHaveLength(ALLOW_LENGTH)
    const stale = ALLOW.filter(entry => inRun(entry.file)).filter(entry => {
      if (!existsSync(join(ROOT, entry.file))) return true
      const tree = treeOf(entry.file)
      let found = false
      const visit = (node: ts.Node): void => {
        if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && node.text === entry.literal) found = true
        ts.forEachChild(node, visit)
      }
      visit(tree)
      return !found
    })
    expect(stale.map(entry => `${entry.file} no longer holds ${JSON.stringify(entry.literal)}: remove its ALLOW entry`)).toEqual([])
  })

  it('no literal in the source carries another game\'s words', () => {
    const hits = sources.filter(file => !isFixture(file)).flatMap(file => literalHits(file, sourceOf(file), treeOf(file)))
    expect(hits.map(describeHit)).toEqual([])
  }, 60_000)

  it('every table the check walks shows the player words to read', () => {
    const empty = TABLES
      .filter(entry => inRun(entry.file))
      .filter(entry => visibleStrings(entry.table, entry.name).length === 0)
    expect(empty.map(entry => `${entry.name} (${entry.file}) gives the check nothing to read`)).toEqual([])
  })

  it('no exported table shows another game\'s words', () => {
    const hits = TABLES.filter(entry => inRun(entry.file)).flatMap(entry => tableHits(entry.file, entry.table, entry.name))
    expect(hits.map(describeHit)).toEqual([])
  })

  it('no catalog value of the game carries another game\'s words', () => {
    const folder = join(ROOT, CATALOGS)
    const files = readdirSync(folder).filter(entry => entry.endsWith('.json')).map(entry => `${CATALOGS}/${entry}`)
    expect(files).toHaveLength(14)
    const hits = files.filter(inRun).flatMap(file => catalogHits(file, JSON.parse(read(file)) as Record<string, unknown>))
    expect(hits.map(describeHit)).toEqual([])
  })

  it('no comment calls the code a copy of another game, or uses its names', () => {
    const hits = sources.flatMap(file => commentHits(file, sourceOf(file), () => treeOf(file)))
    expect(hits.map(describeHit)).toEqual([])
  }, 60_000)
})
