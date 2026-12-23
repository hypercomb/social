// scripts/journal-post-harness/shim.ts
//
// What the shell would have made before any bee loads, and no more: a small
// `window.ioc` (a map, `get`, `register`, `whenReady`) and, in the page, the
// published visitor page's read-only mark. Imported FIRST by both entries, so
// it runs before any module that reads them at load.

type Ready = (value: unknown) => void
const held = new Map<string, unknown>()
const waiting = new Map<string, Ready[]>()
const scope = globalThis as unknown as { window?: unknown; ioc?: unknown; __HC_READONLY__?: boolean }

scope.window ??= globalThis
scope.ioc = {
  register: (key: string, value: unknown): void => {
    held.set(key, value)
    for (const ready of waiting.get(key)?.splice(0) ?? []) ready(value)
  },
  unregister: (key: string): void => { held.delete(key) },
  get: (key: string): unknown => held.get(key),
  has: (key: string): boolean => held.has(key),
  list: (): readonly string[] => [...held.keys()],
  onRegister: () => () => undefined,
  whenReady: (key: string, ready: Ready): void => {
    if (held.has(key)) ready(held.get(key))
    else waiting.set(key, [...(waiting.get(key) ?? []), ready])
  },
  graph: () => ({}),
}
// A published visitor page: the only place the post bee acts.
if (typeof document !== 'undefined') scope.__HC_READONLY__ = true

export {}
