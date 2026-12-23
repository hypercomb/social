// workspace.spec.ts — a site as a folder: out, changed, and back.

import { describe, expect, it } from 'vitest'
import type { TileFileRead, TileFileTarget, TileFileWrite } from './tile-files.drone.js'

;(window as unknown as { ioc: unknown }).ioc = { get: () => undefined, register: () => {}, whenReady: () => {} }
const { checkoutWorkspace, commitWorkspace, readWorkspaceRecord, workspaceChanges, hashText } = await import('./workspace.js')
const { parseWorkspace } = await import('./workspace.queen.js')

// A folder kept in memory, shaped like the handles a browser grants.
type Dir = { name: string; dirs: Map<string, Dir>; files: Map<string, string> }
const dir = (name: string): Dir => ({ name, dirs: new Map(), files: new Map() })
const handle = (d: Dir): FileSystemDirectoryHandle => ({
  name: d.name,
  async getDirectoryHandle(name: string, options?: { create?: boolean }) {
    if (!d.dirs.has(name)) {
      if (!options?.create) throw new Error('NotFound')
      d.dirs.set(name, dir(name))
    }
    return handle(d.dirs.get(name) as Dir)
  },
  async getFileHandle(name: string, options?: { create?: boolean }) {
    if (!d.files.has(name)) {
      if (!options?.create) throw new Error('NotFound')
      d.files.set(name, '')
    }
    return {
      async getFile() { return { text: async () => d.files.get(name) as string } },
      async createWritable() {
        let next = ''
        return { async write(chunk: unknown) { next += String(chunk) }, async close() { d.files.set(name, next) } }
      },
    }
  },
  async *keys() { yield* d.dirs.keys(); yield* d.files.keys() },
} as unknown as FileSystemDirectoryHandle)

// A hive of two tiles: a card with a page, and a child holding one stylesheet.
const hive = () => {
  const held = new Map<string, string>([
    ['card|page', '<html>card</html>'],
    ['card|card:details', '{"t":"Owner"}'],
    ['card/style|file:style.css', 'body{color:red}'],
    ['card/style|file:logo.png', 'not text'],
  ])
  const writes: string[] = []
  let refuse = ''
  const keyOf = (target: TileFileTarget): string =>
    `${target.route.join('/')}|${target.kind === 'page' ? 'page' : target.kind === 'card' ? `card:${target.part ?? 'details'}` : `file:${target.name}`}`
  return {
    held, writes,
    refuseNext(reason: string) { refuse = reason },
    deps: {
      reader: {
        async readNode(segments: readonly string[]) {
          const at = segments.join('/')
          if (at === 'card') return { ok: true as const, children: [{ name: 'style' }], files: [] }
          if (at === 'card/style') return { ok: true as const, children: [], files: [{ name: 'style.css' }, { name: 'logo.png' }] }
          return { ok: false as const, code: 'not-found' }
        },
      },
      files: {
        async read(target: TileFileTarget): Promise<TileFileRead> {
          return { ok: true, tile: target.route, text: held.get(keyOf(target)) ?? null }
        },
        async write(target: TileFileTarget, text: string): Promise<TileFileWrite> {
          if (refuse) { const error = refuse; refuse = ''; return { ok: false, error } }
          held.set(keyOf(target), text)
          writes.push(keyOf(target))
          return { ok: true, tile: target.route, sig: 'x', created: false, unchanged: false }
        },
        typeOf: (name: string) => name.endsWith('.png') ? undefined : 'text/plain',
      },
    },
  }
}

describe('a checkout', () => {
  it('writes each tile\'s page, card and text files in the same hierarchy', async () => {
    const root = dir('work')
    const out = await checkoutWorkspace(handle(root), ['card'], hive().deps)
    expect(out).toMatchObject({ ok: true, tiles: 2 })
    expect(root.dirs.get('card')?.files.get('page.html')).toBe('<html>card</html>')
    expect(root.dirs.get('card')?.files.get('card.details.json')).toBe('{"t":"Owner"}')
    expect(root.dirs.get('card')?.files.has('card.theme.json')).toBe(false)
    expect(root.dirs.get('card')?.dirs.get('style')?.files.get('style.css')).toBe('body{color:red}')
  })

  it('leaves out what is not text and says so', async () => {
    const root = dir('work')
    const out = await checkoutWorkspace(handle(root), ['card'], hive().deps)
    expect(out.ok && out.leftOut).toEqual(['card/style/logo.png'])
    expect(root.dirs.get('card')?.dirs.get('style')?.files.has('logo.png')).toBe(false)
  })

  it('records what was checked out, by the hash of its text', async () => {
    const root = dir('work')
    await checkoutWorkspace(handle(root), ['card'], hive().deps)
    const record = await readWorkspaceRecord(handle(root))
    expect(Object.keys(record?.files ?? {}).sort()).toEqual(['card/card.details.json', 'card/page.html', 'card/style/style.css'])
    expect(record?.files['card/style/style.css']).toMatchObject({ route: ['card', 'style'], kind: 'file', name: 'style.css', hash: await hashText('body{color:red}') })
  })

  it('never writes over a folder that holds something', async () => {
    const root = dir('work')
    root.files.set('notes.txt', 'mine')
    const out = await checkoutWorkspace(handle(root), ['card'], hive().deps)
    expect(out).toMatchObject({ ok: false })
    expect(root.dirs.size).toBe(0)
  })

  it('refuses a route with no tile', async () => {
    expect(await checkoutWorkspace(handle(dir('work')), ['nowhere'], hive().deps)).toMatchObject({ ok: false, error: 'there is no tile at /nowhere' })
  })
})

describe('a commit', () => {
  const checkedOut = async () => {
    const h = hive()
    const root = dir('work')
    await checkoutWorkspace(handle(root), ['card'], h.deps)
    return { h, root }
  }

  it('sends only the files that differ', async () => {
    const { h, root } = await checkedOut()
    root.dirs.get('card')?.files.set('card.details.json', '{"t":"Author"}')
    const out = await commitWorkspace(handle(root), h.deps)
    expect(out.ok && out.rows).toEqual([{ relative: 'card/card.details.json', outcome: 'committed' }])
    expect(h.writes).toEqual(['card|card:details'])
    expect(h.held.get('card|card:details')).toBe('{"t":"Author"}')
  })

  it('leaves the folder and the hive agreeing afterwards', async () => {
    const { h, root } = await checkedOut()
    root.dirs.get('card')?.files.set('card.details.json', '{"t":"Author"}')
    await commitWorkspace(handle(root), h.deps)
    const record = await readWorkspaceRecord(handle(root))
    expect(await workspaceChanges(handle(root), record as NonNullable<typeof record>)).toEqual([])
    const again = await commitWorkspace(handle(root), h.deps)
    expect(again.ok && again.rows).toEqual([])
  })

  it('does not write over a file the hive changed since the checkout', async () => {
    const { h, root } = await checkedOut()
    root.dirs.get('card')?.dirs.get('style')?.files.set('style.css', 'body{color:teal}')
    h.held.set('card/style|file:style.css', 'body{color:blue}')
    const out = await commitWorkspace(handle(root), h.deps)
    expect(out.ok && out.rows).toEqual([{ relative: 'card/style/style.css', outcome: 'moved' }])
    expect(h.writes).toEqual([])
    expect(h.held.get('card/style|file:style.css')).toBe('body{color:blue}')
  })

  it('reports a file the write door refuses and still commits the rest', async () => {
    const { h, root } = await checkedOut()
    root.dirs.get('card')?.files.set('card.details.json', '{"t":"Author"}')
    root.dirs.get('card')?.files.set('page.html', '<html>new</html>')
    h.refuseNext('too long')
    const out = await commitWorkspace(handle(root), h.deps)
    const rows = out.ok ? out.rows : []
    expect(rows.filter(row => row.outcome === 'refused')).toHaveLength(1)
    expect(rows.find(row => row.outcome === 'refused')?.reason).toBe('too long')
    expect(rows.filter(row => row.outcome === 'committed')).toHaveLength(1)
    // The refused file still differs, so the next commit tries it again.
    const record = await readWorkspaceRecord(handle(root))
    expect(await workspaceChanges(handle(root), record as NonNullable<typeof record>)).toHaveLength(1)
  })

  it('reports a file removed from the folder and deletes nothing in the hive', async () => {
    const { h, root } = await checkedOut()
    root.dirs.get('card')?.files.delete('page.html')
    const out = await commitWorkspace(handle(root), h.deps)
    expect(out.ok && out.missing).toEqual(['card/page.html'])
    expect(h.held.get('card|page')).toBe('<html>card</html>')
    expect(h.writes).toEqual([])
  })

  it('refuses a folder that is not a workspace', async () => {
    expect(await commitWorkspace(handle(dir('work')), hive().deps)).toMatchObject({ ok: false })
  })
})

describe('what a workspace line asks for', () => {
  it('reads each form', () => {
    expect(parseWorkspace('checkout /business-card')).toEqual({ word: 'checkout', route: ['business-card'] })
    expect(parseWorkspace('open')).toEqual({ word: 'open' })
    expect(parseWorkspace('status')).toEqual({ word: 'status' })
    expect(parseWorkspace('commit')).toEqual({ word: 'commit', name: '' })
    expect(parseWorkspace('commit title line')).toEqual({ word: 'commit', name: 'title line' })
  })

  it('says what is missing', () => {
    expect(parseWorkspace('')).toContain('workspace checkout')
    expect(parseWorkspace('checkout')).toContain('needs the tile')
    expect(parseWorkspace('checkout /')).toContain('first page')
    expect(parseWorkspace('checkout /../x')).toContain('not a place')
    expect(parseWorkspace('status now')).toContain('takes nothing')
  })
})
