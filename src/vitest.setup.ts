// No real network from the suite.
//
// The suite runs on developers' machines and, through .github/workflows/tests.yml,
// on a GitHub runner for every pull request. Code under test reaches for real
// hosts in places no spec stubbed: a showcase reading a zone's publications.json,
// an invite asking the swarm hosts for a package root, the providers window
// fetching OpenRouter's catalogue. Each of those is a third-party request
// (documentation/no-third-party-requests.md) fired by a test run, and its answer
// depends on the day: up, down, slow, or a different body. Those specs already
// pass on a machine with no network, so the suite is made to BE that machine
// everywhere. A connection to anything but this machine fails exactly as it
// fails offline, and a CI runner, a laptop on a train and a desk on fibre all
// run the same suite.
//
// The guard sits under every client instead of in front of each one, at
// net.Socket#connect, which every outbound TCP connection in Node passes
// through. A host that is not this machine is refused there, before any lookup,
// with the error an offline machine gives: getaddrinfo ENOTFOUND for a name,
// connect ENETUNREACH for an address. fetch, Node's WebSocket, jsdom's
// WebSocket and XMLHttpRequest, http/https and the ws package all report it
// through their own code, as they would offline: fetch rejects with
// TypeError('fetch failed') whose cause is that error, and a WebSocket fires
// error and then close 1006. dns.lookup answers a name the same way when code
// asks it directly, so no DNS query leaves either. Nothing replaces fetch or
// WebSocket, so a spec that stubs or spies on them and then restores gets the
// real one back, and the real one is still guarded. Loopback (localhost,
// *.localhost, 127.0.0.0/8, ::1) passes untouched, so the local servers specs
// start behave as before. Child processes a spec spawns do not run this file;
// the ones the suite spawns talk only to 127.0.0.1.
//
// The deliberately live specs (device-owner.live, device-owner.home and the live
// case of showcase-record.sites) are switched on by HC_LIVE_* variables and skip
// without them. Setting any HC_LIVE_* variable is the developer asking for the
// network, so the guard stands down for that run. Nothing else lifts it.
import dns from 'node:dns'
import { syncBuiltinESMExports } from 'node:module'
import net from 'node:net'
import { promisify } from 'node:util'

// A worker process can run several spec files, and this file runs before each.
const GUARDED = Symbol.for('hypercomb.vitest.offline')
const live = Object.keys(process.env).some(name => name.startsWith('HC_LIVE_') && process.env[name])

const loopback = new net.BlockList()
loopback.addSubnet('127.0.0.0', 8, 'ipv4')
loopback.addAddress('::1', 'ipv6')

// No host at all is not remote: net's own default is localhost.
function remote(host: unknown): boolean {
  if (typeof host !== 'string' || host === '') return false
  const name = host.toLowerCase().replace(/^\[(.*)\]$/, '$1').replace(/\.$/, '')
  if (net.isIP(name)) return !loopback.check(name, net.isIPv6(name) ? 'ipv6' : 'ipv4')
  return name !== 'localhost' && !name.endsWith('.localhost')
}

// What an offline machine answers: a name it cannot resolve, or an address on
// a network it cannot reach.
function refusal(host: string, port?: unknown): Error {
  return net.isIP(host)
    ? Object.assign(new Error(`connect ENETUNREACH ${host}:${port}`), { code: 'ENETUNREACH', syscall: 'connect', address: host, port })
    : Object.assign(new Error(`getaddrinfo ENOTFOUND ${host}`), { code: 'ENOTFOUND', syscall: 'getaddrinfo', hostname: host })
}

if (!live && !(GUARDED in net.Socket.prototype.connect)) {
  // Socket#connect takes (options, cb), (port, host, cb) or (path, cb); net.connect,
  // tls.connect and http's agent hand it their already-normalised [options, cb].
  const connect = net.Socket.prototype.connect
  net.Socket.prototype.connect = Object.assign(function (this: net.Socket, ...args: unknown[]) {
    const first = Array.isArray(args[0]) ? args[0][0] : args[0]
    const options = (first !== null && typeof first === 'object' ? first : { port: first, host: args[1] }) as { path?: unknown, host?: unknown, port?: unknown }
    if (options.path || !remote(options.host)) return Reflect.apply(connect, this, args)
    const error = refusal(String(options.host), options.port)
    process.nextTick(() => this.destroy(error))
    return this
  }, { [GUARDED]: true }) as typeof connect

  // An address literal resolves without the network, so only a name is refused.
  // A call without a callback goes to the real lookup, which throws its own
  // argument error before it looks anything up.
  const lookup = dns.lookup
  const lookupPromise = dns.promises.lookup
  const remoteName = (hostname: unknown) => remote(hostname) && !net.isIP(hostname as string)
  const offlineLookupPromise = function (this: unknown, hostname: string, ...rest: unknown[]) {
    return remoteName(hostname) ? Promise.reject(refusal(hostname)) : Reflect.apply(lookupPromise, this, [hostname, ...rest])
  }
  const offlineLookup = function (this: unknown, hostname: string, ...rest: unknown[]) {
    const callback = rest[rest.length - 1]
    if (!remoteName(hostname) || typeof callback !== 'function') return Reflect.apply(lookup, this, [hostname, ...rest])
    process.nextTick(callback as (error: Error) => void, refusal(hostname))
  }
  Object.assign(dns, { lookup: Object.assign(offlineLookup, { [promisify.custom]: offlineLookupPromise }) })
  Object.assign(dns.promises, { lookup: offlineLookupPromise })

  // `import { lookup } from 'node:dns'` holds the export as it was at load; this
  // points it at the guarded one too.
  syncBuiltinESMExports()
}

// A closed page takes its timers with it.
//
// Vitest gives each file a jsdom window over Node's own timers. When the file
// ends the window goes and the timers stay, so a retry or a start-up delay that
// code under test left pending can fire with no window: "window is not defined",
// an unhandled error that fails a run whose tests all passed. Which file it lands
// on is a matter of milliseconds, so it came and went from one CI run to the
// next. In a browser it cannot happen: closing a page ends its timers. The same
// holds here: a callback set while there was a window does not run once there is
// none. Nothing else changes; a file with no window keeps Node's behaviour, and
// fake timers replace these and give them back as they do Node's.
const PAGED = Symbol.for('hypercomb.vitest.page-timers')
for (const name of ['setTimeout', 'setInterval'] as const) {
  const real = globalThis[name] as unknown as (...args: unknown[]) => unknown
  if (PAGED in real) continue
  const paged = function (this: unknown, callback: unknown, ...rest: unknown[]) {
    if (typeof callback !== 'function' || typeof window === 'undefined') return Reflect.apply(real, this, [callback, ...rest])
    return Reflect.apply(real, this, [function (this: unknown, ...args: unknown[]) {
      if (typeof window !== 'undefined') return Reflect.apply(callback, this, args)
    }, ...rest])
  }
  // Node hangs util.promisify's version on the function itself.
  Object.defineProperties(paged, Object.getOwnPropertyDescriptors(real))
  Object.defineProperty(paged, PAGED, { value: true })
  Object.defineProperty(globalThis, name, { value: paged, configurable: true, writable: true, enumerable: true })
}
