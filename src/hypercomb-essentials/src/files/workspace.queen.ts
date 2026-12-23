// files/workspace.queen.ts
//
// /workspace — A SITE OF THIS HIVE AS A FOLDER ON YOUR MACHINE.
//
//   workspace checkout /<route>   pick an EMPTY folder; every page, card and
//                                 text file on the tiles under /<route> lands
//                                 there as a regular file, same hierarchy
//   workspace open                pick a folder that already holds a checkout
//                                 (after a reload the hive has forgotten it)
//   workspace status              which files differ from the checkout
//   workspace commit [<name>]     send ONLY the files that differ back to
//                                 their tiles; with a name, or once a
//                                 revision line exists, save the result as
//                                 the next revision of the site
//
// Any editor works on the folder between a checkout and a commit: a person,
// or an agent on the participant's own machine. Nothing is signed and nothing
// is published: sharing the new head stays its own act (`share`).
//
// The participant's alone. The folder is granted by the browser's own picker,
// which needs a press of theirs, and no machine block is declared.
//
// The folder is kept for the length of the page. Nothing about it is stored.

import { EffectBus, QueenBee } from '@hypercomb/core'
import { saveRevision } from '../history/revision-lines.js'
import { checkoutWorkspace, commitWorkspace, readWorkspaceRecord, workspaceChanges, type WorkspaceDeps } from './workspace.js'

export const WORKSPACE_FORMS = 'workspace checkout /<route> | open | status | commit [<name>]'

export type WorkspaceRequest =
  | { readonly word: 'checkout'; readonly route: readonly string[] }
  | { readonly word: 'open' | 'status' }
  | { readonly word: 'commit'; readonly name: string }

const unsafe = (part: string): boolean => part === '.' || part === '..' || /[\\\u0000-\u001f\u007f]/.test(part)

/** What a workspace line asks for, or the reason it asks for nothing. */
export const parseWorkspace = (args: string): WorkspaceRequest | string => {
  const text = String(args ?? '').trim()
  const [word, ...rest] = text.split(/\s+/)
  const tail = text.slice(word.length).trim()
  if (word === 'open' || word === 'status') return rest.length ? `${word} takes nothing after it: ${WORKSPACE_FORMS}` : { word }
  if (word === 'commit') return { word, name: tail }
  if (word === 'checkout') {
    if (rest.length !== 1 || !rest[0].startsWith('/')) return `checkout needs the tile the site starts at: ${WORKSPACE_FORMS}`
    const route = rest[0].split('/').map(part => part.trim()).filter(Boolean)
    if (!route.length) return `the first page is the whole hive; name a tile: ${WORKSPACE_FORMS}`
    if (route.some(unsafe)) return `that is not a place in this hive: ${WORKSPACE_FORMS}`
    return { word, route }
  }
  return `say what to do with the folder: ${WORKSPACE_FORMS}`
}

type Picker = (options: { id: string; mode: 'readwrite' }) => Promise<FileSystemDirectoryHandle>

const service = <T,>(key: string): T | undefined =>
  (window as { ioc?: { get?: (k: string) => unknown } }).ioc?.get?.(key) as T | undefined

export class WorkspaceQueenBee extends QueenBee {
  readonly namespace = 'diamondcoreprocessor.com'
  readonly command = 'workspace'
  override description = 'Check a site out into a folder on this machine, and commit what changed there'
  override options = ['checkout /<route>', 'open', 'status', 'commit [<name>]']
  override examples = [
    { input: '/workspace checkout /business-card', result: 'Asks for an empty folder, then writes the page, card and files of /business-card there' },
    { input: '/workspace status', result: 'Lists the files in the folder that differ from the checkout' },
    { input: '/workspace commit title line', result: 'Sends the changed files to their tiles and saves the revision "title line"' },
  ]
  // A route and a revision name are never other words.
  override rawArgs = true

  /** The folder in hand. Held for this page only. */
  #folder: FileSystemDirectoryHandle | null = null

  #deps(): WorkspaceDeps {
    const reader = service<WorkspaceDeps['reader']>('@diamondcoreprocessor.com/HypercombHiveTreeReader')
    const files = service<WorkspaceDeps['files']>('@diamondcoreprocessor.com/TileFilesDrone')
    if (!reader?.readNode || !files?.read || !files.write) throw new Error('this hive cannot read or write tile files here; nothing was changed')
    return { reader, files }
  }

  async #pick(): Promise<FileSystemDirectoryHandle> {
    const picker = (window as unknown as { showDirectoryPicker?: Picker }).showDirectoryPicker
    if (!picker) throw new Error('this browser cannot grant a folder; a workspace needs Chrome or Edge on a computer')
    try {
      return await picker.call(window, { id: 'hypercomb-workspace', mode: 'readwrite' })
    } catch {
      throw new Error('no folder was picked; nothing was changed')
    }
  }

  #inHand(): FileSystemDirectoryHandle {
    if (!this.#folder) throw new Error('no workspace folder is open on this page: say "workspace open" for one you checked out, or "workspace checkout /<route>" for a new one')
    return this.#folder
  }

  #say(message: string, type: 'success' | 'warning' = 'success'): void {
    EffectBus.emit('toast:show', { type, message })
    EffectBus.emit('activity:log', { message, icon: '●' })
  }

  protected async execute(args: string): Promise<void> {
    const asked = parseWorkspace(args)
    if (typeof asked === 'string') throw new Error(asked)

    if (asked.word === 'checkout') {
      const deps = this.#deps()
      const folder = await this.#pick()
      const out = await checkoutWorkspace(folder, asked.route, deps)
      if (!out.ok) throw new Error(`${out.error}. Nothing was written`)
      this.#folder = folder
      this.#say(`/${out.route.join('/')} is checked out into "${folder.name}": ${out.files.length} file(s) from ${out.tiles} tile(s)${out.leftOut.length ? `; left out (not text, or a name a folder cannot hold): ${out.leftOut.join(', ')}` : ''}. Change the files, then say "workspace commit"`)
      return
    }

    if (asked.word === 'open') {
      const folder = await this.#pick()
      const record = await readWorkspaceRecord(folder)
      if (!record) throw new Error(`"${folder.name}" holds no checkout; say "workspace checkout /<route>" with an empty folder`)
      this.#folder = folder
      this.#say(`"${folder.name}" is open: the checkout of /${record.route.join('/')}, ${Object.keys(record.files).length} file(s)`)
      return
    }

    const folder = this.#inHand()

    if (asked.word === 'status') {
      const record = await readWorkspaceRecord(folder)
      if (!record) throw new Error(`"${folder.name}" no longer holds its checkout record`)
      const changes = await workspaceChanges(folder, record)
      this.#say(changes.length
        ? `"${folder.name}" differs from the checkout of /${record.route.join('/')}: ${changes.map(change => `${change.relative} (${change.state})`).join(', ')}`
        : `nothing in "${folder.name}" differs from the checkout of /${record.route.join('/')}`)
      return
    }

    const out = await commitWorkspace(folder, this.#deps())
    if (!out.ok) throw new Error(`${out.error}. Nothing was changed`)
    const landed = out.rows.filter(row => row.outcome === 'committed')
    const held = out.rows.filter(row => row.outcome !== 'committed')
    const heldWords = held.map(row => row.outcome === 'moved'
      ? `${row.relative} (changed in the hive since the checkout, left as it is there)`
      : `${row.relative} (${row.reason ?? 'refused'})`)
    if (!landed.length) {
      const why = held.length ? `nothing was committed: ${heldWords.join('; ')}` : `nothing in "${folder.name}" differs from the checkout`
      this.#say(why, held.length ? 'warning' : 'success')
      return
    }

    let revision = ''
    const saved = await saveRevision(out.route, (asked.word === 'commit' ? asked.name : '') || undefined).catch(() => null)
    if (saved?.ok) revision = `; saved as "${saved.name}" step ${saved.step}`
    else if (saved && 'needsName' in saved) revision = '; no revision was saved, name one with "workspace commit <name>"'
    else revision = '; the revision could not be saved'

    this.#say(
      `committed to /${out.route.join('/')}: ${landed.map(row => row.relative).join(', ')}${revision}${held.length ? `. Not committed: ${heldWords.join('; ')}` : ''}${out.missing.length ? `. Missing from the folder, left alone in the hive: ${out.missing.join(', ')}` : ''}. Not shared: say "share /${out.route.join('/')}" to put it live`,
      held.length ? 'warning' : 'success',
    )
  }
}

const _workspace = new WorkspaceQueenBee()
window.ioc.register('@diamondcoreprocessor.com/WorkspaceQueenBee', _workspace)
