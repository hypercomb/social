// hypercomb-shim/src/bootstrap/host-view.ts
//
// THE TWO VIEWS OF A HOST.
//
// jwize, 2026-12-05, after his phone opened the hive's phone editor from the
// first-visit card: "We need the host mobile with the commmunity not some
// broken version." · "it should also be a minimal build there is no desktop and
// other stuff just the host and the commmunity plus the switch between the
// mobile and desktop views." · "even when I click the mobile the switch comes
// up every refresh."
//
// So the two views are not two packages:
//
//   • MOBILE is the host itself: its own front page (search and the domain's
//     creations, the community) and its hosts setup, drawn by these pinned
//     bytes. No package code runs: main.ts stops before the first dependency.
//   • DESKTOP is the package this browser runs (the built-in `desktop`
//     entrance, or the domain's newest under that name, default-entry.ts).
//
// THE CHOICE IS KEPT, so a refresh never asks again. It is one small document
// in the pool `host:view` ({ v: 1, view }), written through the Store like
// every other durable record — never a browser key. A browser that never chose
// keeps what it ran before: boot does not change what runs.
//
// THERE IS NO STANDING SWITCH (jwize, 2026-12-20: "we can't have a link on the
// screen all the time that says desktop or mobile" · asked whether it may stand
// at the start: "to start yes, all the time, no"). The view is asked once, by
// the first-visit card (default-entry.ts), and the answer is kept. After that
// the way to the other view is the root word, `root mobile` or `root desktop`
// on the host's line or in its search, and `?root` on the address.

export type HostView = 'mobile' | 'desktop'

/** The pool the choice is kept in. */
export const HOST_VIEW_POOL = 'host:view'

export const isHostView = (value: unknown): value is HostView => value === 'mobile' || value === 'desktop'

type PoolStore = {
  initialize?: () => Promise<void>
  openPool?: (meaning: string) => Promise<FileSystemDirectoryHandle | null>
  getPool?: (meaning: string) => Promise<FileSystemDirectoryHandle | null>
  getPoolDoc?: (pool: FileSystemDirectoryHandle | undefined, subKey?: string) => Promise<ArrayBuffer | null>
  putPoolDoc?: (pool: FileSystemDirectoryHandle, bytes: ArrayBuffer, subKey?: string, options?: { keep?: 'versions' | 'current' }) => Promise<string | null>
}

const store = async (): Promise<PoolStore | undefined> => {
  const found = (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc?.get?.('@hypercomb.social/Store') as PoolStore | undefined
  await found?.initialize?.()
  return found
}

/** The view this browser chose, or null when it never chose. A read never mints the pool. */
export const readHostView = async (): Promise<HostView | null> => {
  try {
    const held = await store()
    const pool = await held?.openPool?.(HOST_VIEW_POOL)
    const bytes = pool ? await held?.getPoolDoc?.(pool) : null
    if (!bytes) return null
    const view = (JSON.parse(new TextDecoder().decode(bytes)) as { view?: unknown } | null)?.view
    return isHostView(view) ? view : null
  } catch { return null }
}

/** Keep the choice. True when it was written. */
export const writeHostView = async (view: HostView): Promise<boolean> => {
  try {
    const held = await store()
    const pool = await held?.getPool?.(HOST_VIEW_POOL)
    if (!pool || !held?.putPoolDoc) return false
    const bytes = new TextEncoder().encode(JSON.stringify({ v: 1, view }))
    return !!(await held.putPoolDoc(pool, bytes.buffer as ArrayBuffer, undefined, { keep: 'current' }))
  } catch { return false }
}

/** Does the host stand alone on this boot, with no package code? Pure. */
export const hostStandsAlone = (view: HostView | null): boolean => view === 'mobile'

/** The view the address asks for (`?root=mobile`, the `root mobile` word), or null. Pure. */
export const viewAskedBy = (search: string): HostView | null => {
  const asked = new URLSearchParams(search).get('root')?.trim().toLowerCase()
  return asked === 'mobile' ? 'mobile' : null
}
