// presentation/tiles/cube-code-rows.ts
//
// THE CODE UNDER A CUBE, AS ROWS. jwize, 2026-12-03, of the cubes view's Side
// arrangement: "on the treeview it is a special view so the cubes can act as
// icons but really the tree of code is what is exposed in a nicely organized
// tree for any branch". Earlier: "This way you can look at the beehaviors,
// websites, and views from the structure they are produced from in 3d space."
//
// In the file tree a tile's cube is the picture beside its row. Under that
// row, before the tile's own tiles, stand the rows of what the tile is in code:
//
//   MAKES    what the tile carries that runs: one row per behaviour, view or
//            website, read off its decoration records and its layer's slots
//            through the registry of views (makesRows).
//   MADE OF  what the tile is composed of, as the hive's own reader says it
//            (assistant/composed-parts.ts): the page and what the page is made
//            of, the card and its fields, the traits, the files (partRows).
//   SOURCE   under a MAKES row, read only when it is unfolded: the running code
//            that quotes its kind, as folders, files and the quoting lines
//            (sourceRows).
//
// This file shapes what was read into rows and says which rows are shown
// (flattenRows). It reads nothing: no IoC, no DOM, no awaits. The shapes it
// takes are written out here rather than imported, because the modules that own
// them (the views registry, the parts reader, the 2,400-line tree reader) are
// far heavier than a file of rows should pull into the cubes view; the spec
// holds each copy level with its original at compile time.

// A constant and nothing else: the slot a tile's website pages are listed in.
import { WEBSITE_SLOT } from '../../commands/website-slot.js'

// ── what a row is ──────────────────────────────────────────────────────

/** Says a word in the participant's language: the drone's own `#t`. A catalog
 *  with no answer gives the fallback back. */
export type SayWord = (key: string, fallback: string, params?: Record<string, string | number>) => string

/** How a part is a part of its tile. The same words as PartHow in
 *  assistant/composed-parts.ts. */
export type CodePartHow =
  | 'page' | 'shell' | 'script' | 'style' | 'trait' | 'picture' | 'named' | 'card' | 'field' | 'tile' | 'file' | 'more'

/** How a part stands. The same words as PartState in composed-parts.ts. */
export type CodePartState = 'absent' | 'filled' | 'chosen' | 'offered' | 'own' | 'empty' | 'stale'

/** What a row is: something the tile makes, a part it is made of, or a piece
 *  of the source behind what it makes. A `note` only says something. */
export type CodeRowKind =
  | 'view' | 'website' | 'behaviour'
  | CodePartHow
  | 'folder' | 'source' | 'line' | 'note'

/** What pressing a row opens. Structurally the InspectFrame of
 *  assistant/inspect-window.view.ts, so it is handed to openChatCode as it is. */
export type CodeRowOpens =
  | { readonly kind: 'tile'; readonly segments: readonly string[] }
  | { readonly kind: 'word'; readonly word: string }
  | { readonly kind: 'section'; readonly sig: string; readonly section?: string; readonly at?: number; readonly name?: string }
  | {
    readonly kind: 'resource'; readonly sig: string; readonly name?: string
    readonly file?: { readonly route: readonly string[]; readonly name: string }
  }

export type CodeRow = {
  /** Its own key among the rows beside it. It does not change while the thing
   *  it stands for is the same thing, so what was unfolded stays unfolded. */
  readonly key: string
  readonly kind: CodeRowKind
  /** What the row says, already in the participant's language. */
  readonly name: string
  /** A quiet second word, already said: the slash word of something the tile
   *  makes, or the hive's word for the kind of a part that goes by a name. */
  readonly tail?: string
  /** A Material Symbols name. '' draws none (a line of code, a note). */
  readonly glyph: string
  /** The record, the resource or the module the row stands for. */
  readonly sig?: string
  /** A source file's path, or a folder's. */
  readonly path?: string
  /** Bytes, when known. */
  readonly size?: number
  /** How many lines a source file has, when whoever read it knows. */
  readonly lines?: number
  /** Where in its file a line starts, as the tree reader counts it. */
  readonly at?: number
  readonly state?: CodePartState
  readonly opens?: CodeRowOpens
  /** Rows under it that came with it. */
  readonly children?: readonly CodeRow[]
  /** Its children are read only when it is unfolded: the source behind it. */
  readonly lazy?: 'source'
  /** What to search the running code for when a `lazy` row is unfolded. */
  readonly word?: string
}

// ── keys ───────────────────────────────────────────────────────────────

/** Stands between the keys of a row's path. Not a character a tile, a file or
 *  a trait is named with, so two paths never read as one. */
export const ROW_KEY_JOIN = '\u001f'

/** A tile's own row, by its path. The same string the code tree keeps a tile
 *  by (composed-parts.ts tileKey), and never a cube's number: a cube is
 *  numbered again on every build, a path is not. */
export const tileRowKey = (segments: readonly string[]): string => `tile:/${segments.join('/')}`

/** A key one level under another. */
export const joinRowKey = (under: string, key: string): string => (under ? `${under}${ROW_KEY_JOIN}${key}` : key)

/** A code row of a tile, by the tile's path and the row's keys from the first
 *  level down: one string that outlives a rebuild. */
export const codeRowKey = (segments: readonly string[], ...keys: readonly string[]): string =>
  [tileRowKey(segments), ...keys].join(ROW_KEY_JOIN)

// ── MAKES: what the tile carries that runs ─────────────────────────────

/** One decoration record of a tile, read for what a row needs. */
export type CodeRecord = {
  /** The record's own signature, as the layer's `decorations` slot lists it. */
  readonly sig: string
  readonly kind: string
  readonly payload?: unknown
  /** The stored record's size, when known. */
  readonly bytes?: number
}

/** A view as the registry describes it: what a row needs of a
 *  VisualBeeDescriptor (commands/visual-bee-registry.ts). */
export type CodeBee = {
  readonly view: string
  readonly behavior?: string
  readonly decorationKind: string
  readonly legacyKinds?: readonly string[]
  readonly alsoKinds?: readonly string[]
  /** A slot of the layer that carries this view with no record. */
  readonly slot?: string
  readonly labelKey?: string
  readonly slashCommand?: string
  /** The Material Symbols name the view goes by. */
  readonly toggleIcon?: string
  /** Names a drawing in another registry. It is not a glyph and no row draws it. */
  readonly iconName?: string
}

/** The slot a layer lists its decoration records in (commands/decoration-manifest.ts
 *  DECORATIONS_SLOT, said again here so a file of rows does not pull the writer in). */
const DECORATIONS_SLOT = 'decorations'
const SIGNATURE = /^[0-9a-f]{64}$/
const LIGATURE = /^[a-z][a-z0-9_]*$/

const signaturesIn = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string' && SIGNATURE.test(entry)) : []

/** The record signatures a layer lists in its `decorations` slot, in order. */
export const decorationSignatures = (layer: Readonly<Record<string, unknown>> | null | undefined): string[] =>
  signaturesIn(layer?.[DECORATIONS_SLOT])

/** A stored decoration record as a CodeRecord, or null when the text is not
 *  one. `bytes` is the stored size, when the caller has it. */
export function readCodeRecord(sig: string, text: string, bytes?: number): CodeRecord | null {
  let parsed: unknown
  try { parsed = JSON.parse(text) } catch { return null }
  if (!parsed || typeof parsed !== 'object') return null
  const record = parsed as { kind?: unknown; payload?: unknown }
  if (typeof record.kind !== 'string' || !record.kind) return null
  const known = typeof bytes === 'number' && Number.isFinite(bytes) && bytes >= 0
  return { sig, kind: record.kind, payload: record.payload, ...(known ? { bytes } : {}) }
}

/** The view a kind belongs to, asked the way the registry answers
 *  (byDecorationKind): the kind it writes, a further live kind, a retired one. */
const beeOfKind = (bees: readonly CodeBee[], kind: string): CodeBee | undefined =>
  bees.find(bee => bee.decorationKind === kind || !!bee.alsoKinds?.includes(kind) || !!bee.legacyKinds?.includes(kind))

/** The name a record gives its own view, when it gives one. */
const labelOf = (payload: unknown): string => {
  const label = payload && typeof payload === 'object' ? (payload as { label?: unknown }).label : undefined
  return typeof label === 'string' ? label.trim() : ''
}

/**
 * What a tile makes: one row for each behaviour, view and website it carries.
 *
 * `records` are the tile's decoration records in slot order; `slots` is the
 * tile's layer (or just its slots), asked for the slot each view names and for
 * the website slot; `bees` is the registry's list. A record whose kind no view
 * owns is a MARK the tile wears (a tag, a title, a reference, a default view),
 * not something it makes, and gets no row.
 *
 * A view carried by several records is one row: the first record names it and
 * gives its signature, and the row's size is all of them together. Rows come
 * in record order, then the views only a slot carries, in registry order.
 */
export function makesRows(
  records: readonly CodeRecord[],
  slots: Readonly<Record<string, unknown>> | null | undefined,
  bees: readonly CodeBee[],
  t: SayWord,
): CodeRow[] {
  type Carried = { readonly bee: CodeBee; readonly label: string; readonly sig: string; bytes: number; sized: boolean }
  const carried = new Map<string, Carried>()

  for (const record of records) {
    const bee = beeOfKind(bees, record.kind)
    if (!bee) continue
    const sized = typeof record.bytes === 'number' && Number.isFinite(record.bytes) && record.bytes >= 0
    const held = carried.get(bee.view)
    if (!held) {
      carried.set(bee.view, { bee, label: labelOf(record.payload), sig: record.sig, bytes: sized ? record.bytes! : 0, sized })
      continue
    }
    if (sized) { held.bytes += record.bytes!; held.sized = true }
  }

  // A view whose content is a slot of the layer needs no record to be carried.
  // The last signature of a slot is the one in force (a page is appended).
  for (const bee of bees) {
    if (carried.has(bee.view)) continue
    const listed = [
      ...(bee.slot ? signaturesIn(slots?.[bee.slot]) : []),
      ...(bee.view === 'website' ? signaturesIn(slots?.[WEBSITE_SLOT]) : []),
    ]
    if (listed.length) carried.set(bee.view, { bee, label: '', sig: listed[listed.length - 1]!, bytes: 0, sized: false })
  }

  return [...carried.values()].map(({ bee, label, sig, bytes, sized }): CodeRow => {
    const website = bee.view === 'website'
    const slash = (bee.slashCommand ?? '').trim()
    const drawn = bee.toggleIcon && LIGATURE.test(bee.toggleIcon) ? bee.toggleIcon : website ? 'web' : 'extension'
    return {
      key: `makes:${bee.view}`,
      kind: website ? 'website' : bee.behavior === 'navigation' ? 'behaviour' : 'view',
      name: label || (bee.labelKey ? t(bee.labelKey, '') : '') || bee.view,
      ...(slash ? { tail: slash } : {}),
      glyph: drawn,
      sig,
      ...(sized ? { size: bytes } : {}),
      word: bee.decorationKind,
      lazy: 'source',
      opens: { kind: 'word', word: bee.decorationKind },
    }
  })
}

// ── MADE OF: the tile's composed parts ─────────────────────────────────

/** A part as composed-parts.ts gives it (PartNode), field for field. */
export type CodePart = {
  readonly key: string
  readonly how: CodePartHow
  /** '' = the row says the kind's word and twelve digits of `sig`. */
  readonly label: string
  readonly sig?: string
  readonly size?: number
  readonly state?: CodePartState
  /** How many were left out, on a `more` row. */
  readonly count?: number
  readonly opens?:
    | { readonly kind: 'tile'; readonly segments: readonly string[] }
    | {
      readonly kind: 'resource'; readonly sig: string; readonly name?: string
      readonly file?: { readonly route: readonly string[]; readonly name: string }
    }
  readonly children?: readonly CodePart[]
  /** A part that is a tile. Not followed here: in this tree a tile is a cube. */
  readonly unfold?: { readonly segments: readonly string[]; readonly claimed?: readonly string[] }
}

/** One tile's level as composed-parts.ts gives it (Composition). */
export type CodeComposition = { readonly parts: readonly CodePart[]; readonly also: readonly CodePart[] }

/** A file on a tile as composed-parts.ts takes it (TileFile). */
export type CodeTileFile = { readonly name: string; readonly sig: string; readonly size: number }

const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/g

/**
 * A tile's files, from its `files:attachment` records in slot order: one file
 * per name, the newest record of it. Told the way the hive tree reader tells
 * them (assistant/hive-tree-reader.ts, a tile's files by name), so the cubes
 * view can read a tile's files itself and compose the same parts from them:
 * a name is trimmed and loses its control characters; a record with no name,
 * a name past 200 characters, or no signature is not a file; names differing
 * only by case are one file; a size that is not a whole number of bytes is 0.
 * A file written again moves to the end, where its newest record stands.
 *
 * Every file is answered. How many are listed under a tile is the view's
 * business, which says how many it left out.
 */
export function tileFiles(
  listed: readonly { readonly payload?: { readonly name?: unknown; readonly sig?: unknown; readonly size?: unknown } | null }[],
): CodeTileFile[] {
  const newest = new Map<string, CodeTileFile>()
  for (const { payload } of listed) {
    const name = typeof payload?.name === 'string' ? payload.name.replace(CONTROL_CHARACTERS, '').trim() : ''
    const sig = payload?.sig
    if (!name || name.length > 200 || typeof sig !== 'string' || !SIGNATURE.test(sig)) continue
    const size = typeof payload?.size === 'number' && Number.isInteger(payload.size) && payload.size >= 0 ? payload.size : 0
    const key = name.toLowerCase()
    newest.delete(key)
    newest.set(key, { name, sig, size })
  }
  return [...newest.values()]
}

/** The glyph each kind of part is drawn with: the code tree's own choices
 *  (assistant/code-tree.view.ts), so a part looks the same in both trees. A
 *  `more` row is a note and has none. */
const PART_GLYPH: Readonly<Record<CodePartHow, string>> = {
  page: 'web', shell: 'description', file: 'description', script: 'code', style: 'palette', picture: 'image',
  named: 'data_object', field: 'data_object', trait: 'extension', card: 'badge', tile: 'folder', more: '',
}

/** The words the hive already has for a kind of part, by the code tree's own
 *  keys. A kind missing here has no word of its own yet. */
const PART_WORDS: Readonly<Partial<Record<CodePartHow, { readonly key: string; readonly fallback: string }>>> = {
  page: { key: 'code-tree.page', fallback: 'Page' },
  card: { key: 'code-tree.card', fallback: 'Card' },
  script: { key: 'code-tree.kind.script', fallback: 'script' },
  style: { key: 'code-tree.kind.style', fallback: 'style sheet' },
  picture: { key: 'code-tree.kind.picture', fallback: 'picture' },
  named: { key: 'code-tree.kind.named', fallback: 'resource' },
}
const FIELD_WORDS: Readonly<Record<string, string>> = { dataSig: 'details', themeSig: 'theme', artSig: 'picture' }
const STATE_WORDS: Readonly<Record<CodePartState, string>> = {
  absent: 'not on this device', filled: 'filled', chosen: 'chosen version', offered: 'several offered',
  own: 'the page’s own', empty: 'empty', stale: 'older than the page',
}

/** The hive's word for a kind of part, as a key and what it falls back to, or
 *  null where the hive has none: page, card, script, style, picture, named. */
export const partKindWord = (how: CodePartHow): { readonly key: string; readonly fallback: string } | null =>
  PART_WORDS[how] ?? null

/** The hive's word for how a part stands, as a key and what it falls back to. */
export const partStateWord = (state: CodePartState): { readonly key: string; readonly fallback: string } =>
  ({ key: `code-tree.state.${state}`, fallback: STATE_WORDS[state] ?? state })

/** A said word with its `{tokens}` filled, whether or not whoever said it
 *  filled them. */
const tokensFilled = (said: string, params: Record<string, string | number>): string =>
  said.replace(/\{(\w+)\}/g, (whole, token: string) => (token in params ? String(params[token]) : whole))

const plainly: SayWord = (_key, fallback) => fallback

/**
 * What a tile is made of, as rows: every part, each with the rows that came
 * with it (a page's shell, scripts, style sheets, traits, pictures and named
 * resources; a card's fields), then what else is on the tile that is not a
 * tile. The child tiles are left out: they stand in this tree as cubes.
 *
 * A part is named as the code tree names it: by its own name, else by its
 * kind's word, with twelve digits of its signature for a resource the page
 * names without a name.
 */
export function partRows(composition: CodeComposition, t: SayWord = plainly): CodeRow[] {
  const word = (how: CodePartHow): string => {
    const known = PART_WORDS[how]
    return known ? t(known.key, known.fallback) : how
  }
  const nameOf = (part: CodePart): string => {
    if (part.how === 'field') return t(`code-tree.field.${part.label}`, FIELD_WORDS[part.label] ?? part.label.replace(/Sig$/, ''))
    if (part.label) return part.label
    if (part.how === 'page' || part.how === 'card') return word(part.how)
    const digits = (part.sig ?? '').slice(0, 12)
    return digits ? `${word(part.how)} · ${digits}` : word(part.how)
  }
  const rowOf = (part: CodePart): CodeRow => {
    if (part.how === 'more') {
      const count = part.count ?? 0
      return {
        key: `part:${part.key}`, kind: 'more', glyph: '',
        name: tokensFilled(t('code-tree.more-parts', '{count} more are not listed.', { count }), { count }),
      }
    }
    // The kind is said beside a part that goes by its own name. One named by
    // its kind already says it.
    const kind = part.label && part.how !== 'field' && PART_WORDS[part.how] ? word(part.how) : ''
    const children = (part.children ?? []).map(rowOf)
    return {
      key: `part:${part.key}`,
      kind: part.how,
      name: nameOf(part),
      ...(kind ? { tail: kind } : {}),
      glyph: PART_GLYPH[part.how],
      ...(part.sig ? { sig: part.sig } : {}),
      ...(typeof part.size === 'number' && Number.isFinite(part.size) && part.size >= 0 ? { size: part.size } : {}),
      ...(part.state ? { state: part.state } : {}),
      ...(part.opens ? { opens: part.opens } : {}),
      ...(children.length ? { children } : {}),
    }
  }
  return [...composition.parts, ...composition.also.filter(part => part.how !== 'tile')].map(rowOf)
}

// ── SOURCE: the running code behind what a tile makes ──────────────────

/** One line of running code that quotes a word: the CodeHit of
 *  assistant/hive-tree-reader.ts. `section` is the source file's path inside a
 *  module that bundles many; with none, the module is one file and `name` is
 *  its path. */
export type CodeSourceHit = {
  readonly sig: string
  readonly name: string
  readonly section?: string
  readonly at: number
  readonly text: string
}

type SourceFile = { readonly path: string; readonly sig: string; readonly module: string; readonly section?: string; readonly lines: CodeRow[] }
type SourceFolder = { label: string; path: string; folders: Map<string, SourceFolder>; files: SourceFile[] }

const fileRow = (file: SourceFile, label: string): CodeRow => ({
  key: `source:${file.path}`,
  kind: 'source',
  name: label,
  glyph: 'code',
  sig: file.sig,
  path: file.path,
  opens: { kind: 'section', sig: file.sig, ...(file.section ? { section: file.section } : {}), name: file.module },
  ...(file.lines.length ? { children: file.lines } : {}),
})

/** A folder as rows: folders first, then files, each by name, the order of a
 *  file explorer. A folder that holds one folder and nothing else reads as one
 *  row (`presentation/tiles`), as the code tree folds them (code-tree.ts). */
const folderRows = (folder: SourceFolder): CodeRow[] => [
  ...[...folder.folders.values()]
    .map(inner => {
      let label = inner.label
      let at = inner
      while (!at.files.length && at.folders.size === 1) {
        at = [...at.folders.values()][0]!
        label = `${label}/${at.label}`
      }
      return { label, at }
    })
    .sort((a, b) => a.label.localeCompare(b.label))
    .map(({ label, at }): CodeRow => ({
      key: `folder:${at.path}`, kind: 'folder', name: label, glyph: 'folder', path: at.path, children: folderRows(at),
    })),
  ...[...folder.files]
    .map(file => ({ file, label: file.path.slice(file.path.lastIndexOf('/') + 1) }))
    .sort((a, b) => a.label.localeCompare(b.label) || a.file.path.localeCompare(b.file.path))
    .map(({ file, label }) => fileRow(file, label)),
]

/**
 * The source behind a word, as rows: folders, then the files that quote it,
 * then under each file its quoting lines in the order they were found.
 *
 * A hit's file is its `section` when the module bundles many files, else the
 * module's own name (in the dev shell that name is the file's path). The same
 * file bundled into two modules is one row, and a line said twice is one line.
 * The leading `src` every bundled path shares is not drawn as a folder, as in
 * the code tree. A line row opens its file at that line.
 */
export function sourceRows(hits: readonly CodeSourceHit[]): CodeRow[] {
  const files = new Map<string, SourceFile>()
  const said = new Set<string>()
  for (const hit of hits) {
    const section = hit.section?.trim()
    const path = section || hit.name.trim()
    if (!path) continue
    let file = files.get(path)
    if (!file) {
      file = { path, sig: hit.sig, module: hit.name, ...(section ? { section } : {}), lines: [] }
      files.set(path, file)
    }
    const text = hit.text.trim()
    const once = `${path}\n${hit.at}\n${text}`
    if (!text || said.has(once)) continue
    said.add(once)
    file.lines.push({
      key: `line:${hit.sig}:${hit.at}`,
      kind: 'line',
      name: text,
      glyph: '',
      sig: hit.sig,
      path,
      at: hit.at,
      opens: { kind: 'section', sig: hit.sig, ...(section ? { section } : {}), at: hit.at, name: hit.name },
    })
  }

  const root: SourceFolder = { label: '', path: '', folders: new Map(), files: [] }
  for (const file of files.values()) {
    const segments = file.path.split('/').map(segment => segment.trim()).filter(Boolean)
    if (segments[0] === 'src' && segments.length > 1) segments.shift()
    let at = root
    for (const segment of segments.slice(0, -1)) {
      let next = at.folders.get(segment)
      if (!next) {
        next = { label: segment, path: at.path ? `${at.path}/${segment}` : segment, folders: new Map(), files: [] }
        at.folders.set(segment, next)
      }
      at = next
    }
    at.files.push(file)
  }
  return folderRows(root)
}

// ── the code written into a page ───────────────────────────────────────

/** One piece of code that lives INSIDE a page: its markup, or a stylesheet or
 *  script that was never moved out to a file of its own. */
export type CodePageBlock = {
  /** The path the hive reads it by: `src/page/markup.html`, `src/page/script-2.js`. */
  readonly path: string
  readonly kind: 'markup' | 'style' | 'script'
  readonly bytes: number
}

/**
 * THE CODE WRITTEN INTO A PAGE, as rows under the page's own row. A page that
 * was never broken into parts is one resource, and its row alone says nothing
 * of what is in it: the stylesheets and scripts it carries are its code as
 * much as a file is. Each is named as the hive itself names it when it reads
 * one (`read <signature> src/page/script-2.js`), sized in bytes, and opens the
 * page it is written in.
 */
export function pageBlockRows(pageSig: string, blocks: readonly CodePageBlock[]): CodeRow[] {
  return blocks.map(block => {
    const how: CodePartHow = block.kind === 'markup' ? 'shell' : block.kind
    return {
      key: `inline:${block.path}`,
      kind: how,
      name: block.path.slice(block.path.lastIndexOf('/') + 1),
      glyph: PART_GLYPH[how],
      path: block.path,
      size: block.bytes,
      opens: { kind: 'resource', sig: pageSig, name: block.path },
    }
  })
}

/** The rows with `inline` hung under the row keyed `key`, after what it already
 *  holds. The row list is not changed when nothing is given. */
export function withRowsUnder(rows: readonly CodeRow[], key: string, inline: readonly CodeRow[]): CodeRow[] {
  if (!inline.length) return [...rows]
  return rows.map(row => (row.key === key ? { ...row, children: [...(row.children ?? []), ...inline] } : row))
}

// ── which rows are shown ───────────────────────────────────────────────

/** A row that only says something: the code is not loaded yet, the tree
 *  stops here. */
export const noteRow = (key: string, name: string): CodeRow => ({ key, kind: 'note', name, glyph: '' })

/** Is this row unfolded? `key` is the row's whole key (see flattenRows). */
export type CodeRowOpenTest = (key: string, row: CodeRow) => boolean

/**
 * How rows stand until the participant says otherwise: a row that came with
 * its children is open (a page, a card, a folder of source), and a row whose
 * children are read on demand is closed. `opened` holds the keys of the lazy
 * rows the participant unfolded; `closed` the keys of the others they folded.
 * A tile's first level of code rows is always shown: folding it away is
 * folding the tile.
 */
export const openPolicy = (opened: ReadonlySet<string>, closed: ReadonlySet<string>): CodeRowOpenTest =>
  (key, row) => (row.lazy ? opened.has(key) : !closed.has(key))

/** Fold an unfolded row, or unfold a folded one, in the two sets openPolicy
 *  reads. Says whether the row is open afterwards. */
export function toggleRowOpen(key: string, row: CodeRow, opened: Set<string>, closed: Set<string>): boolean {
  const set = row.lazy ? opened : closed
  if (set.has(key)) set.delete(key)
  else set.add(key)
  return row.lazy ? opened.has(key) : !closed.has(key)
}

/** A row as it is drawn. */
export type VisibleCodeRow = {
  readonly row: CodeRow
  /** The row's whole key: what it stands under, then each key down to its own. */
  readonly key: string
  /** 0 = the first level under the tile. */
  readonly depth: number
  /** It can be unfolded: it has rows under it, or reads them on demand. */
  readonly hasChildren: boolean
  readonly open: boolean
}

export type FlattenOptions = {
  /** The key of what the rows stand under, a tile's (tileRowKey): every key
   *  handed out starts with it, so it is the key the unfold state is kept by. */
  readonly under?: string
  /** Rows read after their parent was made (the source behind a lazy row), by
   *  the parent's whole key. Given, they stand in for the parent's own. */
  readonly children?: (key: string, row: CodeRow) => readonly CodeRow[] | undefined
}

/**
 * The rows of one tile that are shown, top to bottom: each row, then, when it
 * is open, the rows under it one step deeper. How many there are is how many
 * rows the layout leaves under the tile.
 */
export function flattenRows(
  rows: readonly CodeRow[],
  isOpen: CodeRowOpenTest = openPolicy(new Set(), new Set()),
  options: FlattenOptions = {},
): VisibleCodeRow[] {
  const out: VisibleCodeRow[] = []
  const walk = (level: readonly CodeRow[], under: string, depth: number): void => {
    for (const row of level) {
      const key = joinRowKey(under, row.key)
      const children = options.children?.(key, row) ?? row.children ?? []
      const hasChildren = children.length > 0 || !!row.lazy
      const open = hasChildren && isOpen(key, row)
      out.push({ row, key, depth, hasChildren, open })
      if (open) walk(children, key, depth + 1)
    }
  }
  walk(rows, options.under ?? '', 0)
  return out
}
