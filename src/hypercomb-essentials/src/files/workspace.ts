// files/workspace.ts
//
// ONE SITE OF THE HIVE AS A FOLDER OF REGULAR FILES.
//
// A checkout walks the tiles under a route and writes what each carries as a
// file, in the same hierarchy, into a folder the participant picked:
//
//   <tile>/page.html           the tile's website page
//   <tile>/card.details.json   its card details
//   <tile>/card.theme.json     its card theme
//   <tile>/<name>              each text file on the tile
//
// Any editor may then change those files. A commit sends back ONLY the files
// that differ, each through the one door a tile's files are written by
// (files/tile-files.drone.ts), so the page is rebuilt and the layer committed
// exactly as a write from the chat or the inspect view would.
//
// THE HIVE IS THE TRUTH, THE FOLDER IS A WORKING COPY. A file whose copy in
// the hive moved since the checkout is refused, never written over. Nothing
// is deleted on either side: a file removed from the folder is reported and
// left alone in the hive.
//
// `.hypercomb/workspace.json` in the folder records what was checked out. A
// name that is not a signature is what every reader of a hive folder ignores.
//
// Not a bee: it registers nothing and is handed everything it uses.

import { writeFile } from '../sharing/folder-sync.service.js'
import type { TileFileRead, TileFileTarget, TileFileWrite } from './tile-files.drone.js'

export const WORKSPACE_SIDECAR = '.hypercomb'
export const WORKSPACE_RECORD = 'workspace.json'
export const WORKSPACE_MAX_TILES = 200

export type WorkspaceEntry = {
  readonly route: readonly string[]
  readonly kind: TileFileTarget['kind']
  readonly name?: string
  readonly part?: 'details' | 'theme'
  /** SHA-256 of the text as it stood in the hive at the checkout. */
  readonly hash: string
}

export type WorkspaceRecord = {
  readonly v: 1
  readonly route: readonly string[]
  readonly at: number
  readonly files: Readonly<Record<string, WorkspaceEntry>>
}

export type WorkspaceDeps = {
  readonly reader: {
    readNode(segments: readonly string[], options: { maxBytes?: number; withContent?: boolean }): Promise<
      | { ok: true; children: readonly { name: string }[]; files?: readonly { name: string }[] }
      | { ok: false; code?: string }
    >
  }
  readonly files: {
    read(target: TileFileTarget): Promise<TileFileRead>
    write(target: TileFileTarget, text: string): Promise<TileFileWrite>
    typeOf(name: string): string | undefined
  }
}

export const hashText = async (text: string): Promise<string> => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('')
}

/** A name a folder can hold on every system, and never the sidecar's. */
const holdable = (name: string): boolean =>
  !!name && name !== '.' && name !== '..' && !name.startsWith(WORKSPACE_SIDECAR) && !/[\\/:*?"<>|\u0000-\u001f\u007f]/.test(name) && !/[. ]$/.test(name)

const targetOf = (entry: WorkspaceEntry): TileFileTarget => ({
  route: entry.route,
  kind: entry.kind,
  ...(entry.name ? { name: entry.name } : {}),
  ...(entry.part ? { part: entry.part } : {}),
})

const dirAt = async (root: FileSystemDirectoryHandle, parts: readonly string[], create: boolean): Promise<FileSystemDirectoryHandle | null> => {
  let dir = root
  for (const part of parts) {
    try { dir = await dir.getDirectoryHandle(part, { create }) } catch { return null }
  }
  return dir
}

const readText = async (root: FileSystemDirectoryHandle, relative: string): Promise<string | null> => {
  const parts = relative.split('/')
  const dir = await dirAt(root, parts.slice(0, -1), false)
  if (!dir) return null
  try { return await (await (await dir.getFileHandle(parts[parts.length - 1], { create: false })).getFile()).text() } catch { return null }
}

/** The folder's own record, or null when it is not a workspace. */
export const readWorkspaceRecord = async (root: FileSystemDirectoryHandle): Promise<WorkspaceRecord | null> => {
  const text = await readText(root, `${WORKSPACE_SIDECAR}/${WORKSPACE_RECORD}`)
  if (text === null) return null
  try {
    const record = JSON.parse(text) as WorkspaceRecord
    return record?.v === 1 && Array.isArray(record.route) && record.files && typeof record.files === 'object' ? record : null
  } catch { return null }
}

const writeRecord = async (root: FileSystemDirectoryHandle, record: WorkspaceRecord): Promise<void> => {
  const dir = await dirAt(root, [WORKSPACE_SIDECAR], true)
  if (!dir) throw new Error('the folder would not take the workspace record')
  await writeFile(dir, WORKSPACE_RECORD, JSON.stringify(record, null, 2))
}

const holdsAnything = async (root: FileSystemDirectoryHandle): Promise<boolean> => {
  const entries = (root as unknown as { keys?: () => AsyncIterable<string> }).keys?.()
  if (!entries) return false
  for await (const _name of entries) return true
  return false
}

export type CheckoutOutcome =
  | { readonly ok: true; readonly route: readonly string[]; readonly tiles: number; readonly files: readonly string[]; readonly leftOut: readonly string[] }
  | { readonly ok: false; readonly error: string }

/** Write the site under `route` into `root`. Refuses a folder that holds anything. */
export async function checkoutWorkspace(root: FileSystemDirectoryHandle, route: readonly string[], deps: WorkspaceDeps): Promise<CheckoutOutcome> {
  if (!route.length) return { ok: false, error: 'name the tile the site starts at' }
  if (await holdsAnything(root)) return { ok: false, error: 'that folder already holds something; a checkout never writes over a folder, pick an empty one' }

  // Every tile under the route, each read at its own path.
  const tiles: { segments: readonly string[]; attached: readonly string[] }[] = []
  const queue: (readonly string[])[] = [route]
  while (queue.length) {
    if (tiles.length >= WORKSPACE_MAX_TILES) return { ok: false, error: `more than ${WORKSPACE_MAX_TILES} tiles under /${route.join('/')}; check out a narrower route` }
    const segments = queue.shift() as readonly string[]
    const node = await deps.reader.readNode(segments, { withContent: true }).catch(() => null)
    if (!node?.ok) {
      if (!tiles.length) return { ok: false, error: `there is no tile at /${segments.join('/')}` }
      continue
    }
    tiles.push({ segments, attached: (node.files ?? []).map(file => file.name) })
    for (const child of node.children) queue.push([...segments, child.name])
  }

  const files: Record<string, WorkspaceEntry> = {}
  const leftOut: string[] = []
  const put = async (segments: readonly string[], fileName: string, entry: Omit<WorkspaceEntry, 'hash' | 'route'>): Promise<void> => {
    const below = segments.slice(route.length - 1)
    const relative = [...below, fileName].join('/')
    const target: TileFileTarget = { route: segments, ...entry }
    const read = await deps.files.read(target).catch(() => null)
    if (!read?.ok || read.text === null) return // the tile carries no such thing
    if (![...below, fileName].every(holdable) || files[relative]) { leftOut.push(relative); return }
    const dir = await dirAt(root, below, true)
    if (!dir) { leftOut.push(relative); return }
    await writeFile(dir, fileName, read.text)
    files[relative] = { route: segments, ...entry, hash: await hashText(read.text) }
  }

  for (const tile of tiles) {
    await put(tile.segments, 'page.html', { kind: 'page' })
    await put(tile.segments, 'card.details.json', { kind: 'card', part: 'details' })
    await put(tile.segments, 'card.theme.json', { kind: 'card', part: 'theme' })
    for (const name of tile.attached) {
      if (!deps.files.typeOf(name)) { leftOut.push([...tile.segments.slice(route.length - 1), name].join('/')); continue }
      await put(tile.segments, name, { kind: 'file', name })
    }
  }

  await writeRecord(root, { v: 1, route, at: Date.now(), files })
  return { ok: true, route, tiles: tiles.length, files: Object.keys(files), leftOut }
}

export type WorkspaceChange = { readonly relative: string; readonly state: 'changed' | 'missing'; readonly text?: string }

/** Which checked-out files differ in the folder. Reads the folder only. */
export async function workspaceChanges(root: FileSystemDirectoryHandle, record: WorkspaceRecord): Promise<WorkspaceChange[]> {
  const changes: WorkspaceChange[] = []
  for (const [relative, entry] of Object.entries(record.files)) {
    const text = await readText(root, relative)
    if (text === null) changes.push({ relative, state: 'missing' })
    else if (await hashText(text) !== entry.hash) changes.push({ relative, state: 'changed', text })
  }
  return changes
}

export type CommitRow = { readonly relative: string; readonly outcome: 'committed' | 'moved' | 'refused'; readonly reason?: string }
export type CommitOutcome =
  | { readonly ok: true; readonly route: readonly string[]; readonly rows: readonly CommitRow[]; readonly missing: readonly string[] }
  | { readonly ok: false; readonly error: string }

/**
 * Send the changed files to the hive. A file the hive changed since the
 * checkout is left as it is there (`moved`); a file the write door refuses
 * is reported with its reason. The record advances only for what landed.
 */
export async function commitWorkspace(root: FileSystemDirectoryHandle, deps: WorkspaceDeps): Promise<CommitOutcome> {
  const record = await readWorkspaceRecord(root)
  if (!record) return { ok: false, error: 'that folder is not a workspace; check a site out into it first' }
  const changes = await workspaceChanges(root, record)
  const rows: CommitRow[] = []
  const files: Record<string, WorkspaceEntry> = { ...record.files }

  for (const change of changes) {
    if (change.state !== 'changed' || change.text === undefined) continue
    const entry = record.files[change.relative]
    const target = targetOf(entry)
    const now = await deps.files.read(target).catch(() => null)
    if (!now?.ok) { rows.push({ relative: change.relative, outcome: 'refused', reason: now?.error ?? 'the hive could not be read' }); continue }
    if (now.text === null || await hashText(now.text) !== entry.hash) { rows.push({ relative: change.relative, outcome: 'moved' }); continue }
    const wrote = await deps.files.write(target, change.text).catch((error: unknown) => ({ ok: false as const, error: String((error as Error)?.message ?? error) }))
    if (!wrote.ok) { rows.push({ relative: change.relative, outcome: 'refused', reason: wrote.error }); continue }
    files[change.relative] = { ...entry, hash: await hashText(change.text) }
    rows.push({ relative: change.relative, outcome: 'committed' })
  }

  if (rows.some(row => row.outcome === 'committed')) await writeRecord(root, { ...record, at: Date.now(), files })
  return { ok: true, route: record.route, rows, missing: changes.filter(change => change.state === 'missing').map(change => change.relative) }
}
