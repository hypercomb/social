// scripts/journal-fixtures/lib/loopback-rules.mjs
//
// The rules of a loopback-only process, as plain functions with no effect, so
// they can be read and tested without opening a socket. loopback-only.mjs
// applies them to a fixture relay child.

export const LOOPBACK = '127.0.0.1'

/** Is this name one of this machine's own loopback names? */
export function isLoopbackHost(host) {
  const name = String(host ?? '').toLowerCase().replace(/^\[|\]$/g, '')
  return name === LOOPBACK || name === 'localhost' || name === '::1'
}

/** The never-used ports, from a comma list (JOURNAL_FIXTURES_NEVER_PORTS). */
export function neverPorts(list) {
  return new Set(String(list ?? '').split(',').map(Number).filter(port => Number.isInteger(port) && port > 0))
}

/**
 * What a `server.listen(...)` should become. Returns `{ args, port }` with a
 * listen that named no address given 127.0.0.1, or `{ refused }` for one that
 * named an address that is not loopback or a never-used port. A listen on a
 * pipe or a handle is returned as it came.
 */
export function loopbackListen(args, never = new Set()) {
  const out = [...args]
  const first = out[0]
  let port = -1
  if (typeof first === 'number' || (typeof first === 'string' && /^\d+$/.test(first))) {
    port = Number(first)
    if (typeof out[1] === 'string') {
      if (!isLoopbackHost(out[1])) return { refused: `a fixture host binds loopback only; refused ${out[1]}` }
    } else out.splice(1, 0, LOOPBACK)
  } else if (first && typeof first === 'object' && 'port' in first) {
    port = Number(first.port)
    if (first.host === undefined) out[0] = { ...first, host: LOOPBACK }
    else if (!isLoopbackHost(first.host)) return { refused: `a fixture host binds loopback only; refused ${first.host}` }
  }
  if (never.has(port)) return { refused: `port ${port} is never used; refused` }
  return { args: out, port }
}

/** Where a `socket.connect(...)` is going: `{ host, port }`, or null for a pipe (never a network address). */
export function destinationOf(args) {
  // net.connect hands Socket.prototype.connect its arguments already gathered into one array.
  const list = Array.isArray(args[0]) ? args[0] : args
  const first = list[0]
  if (first && typeof first === 'object') {
    if (first.path) return null
    return { host: String(first.host ?? 'localhost'), port: Number(first.port) }
  }
  if (typeof first === 'string' && !/^\d+$/.test(first)) return null
  return { host: typeof list[1] === 'string' ? list[1] : 'localhost', port: Number(first) }
}

/** Why a connection may not be made, or '' when it may. */
export function connectRefusal(to, never = new Set()) {
  if (!to) return ''
  if (!isLoopbackHost(to.host)) return 'not loopback'
  if (never.has(to.port)) return 'a never-used port'
  return ''
}
