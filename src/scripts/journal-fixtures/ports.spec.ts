// @vitest-environment node
// scripts/journal-fixtures/ports.spec.ts
//
// The port table and the free-port check. Every socket here is on a port the
// system handed out; no port of the table, and no never-used port, is touched.

import { createServer, type Server } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import { freePort } from './lib/hosts.js'
import {
  PORT_ROLES, allSeats, loadPortTable, neverPorts, portsOfOrdinal, portsOfSeat, probePort, refusedPort, requireFree, scriptBindings,
  scriptPortProblems, tableProblems,
  type PortTable, type ScriptBinding,
} from './lib/ports.js'

const table = loadPortTable()
const pad = (n: number): string => String(n).padStart(2, '0')

const open: Server[] = []
/** A listener on a port the system picked, counting who connects. */
const listener = async (): Promise<{ port: number; hits: () => number }> => {
  let hits = 0
  const server = createServer(socket => { hits++; socket.destroy() })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  open.push(server)
  const address = server.address()
  return { port: typeof address === 'object' && address ? address.port : 0, hits: () => hits }
}
afterEach(async () => { await Promise.all(open.splice(0).map(server => new Promise(resolve => server.close(resolve)))) })

describe('ports.json', () => {
  it('is sound', () => {
    expect(tableProblems(table)).toEqual([])
  })

  it('never uses 4250, 7777 or 4297', () => {
    const never = neverPorts(table)
    for (const port of [4250, 7777, 4297]) {
      expect(never.has(port)).toBe(true)
      expect(refusedPort(port, table)).toContain(`port ${port} is never used`)
    }
    for (const seat of allSeats(table)) for (const role of PORT_ROLES) expect(never.has(seat[role])).toBe(false)
  })

  it('gives the bases the plan names: dev 4250 + n, relay 4400 + n, worker 4600 + n', () => {
    expect(table.bases).toEqual({ dev: 4250, relay: 4400, worker: 4600 })
    expect(portsOfSeat('W0-15', table)).toEqual({ seat: 'W0-15', ordinal: 1, dev: 4251, relay: 4401, worker: 4601 })
    expect(portsOfSeat('1', table)).toEqual(portsOfSeat('W0-15', table))
  })

  it('seats every package of the plan, once, on ports nobody else has', () => {
    const ids = [
      ...Array.from({ length: 15 }, (_, i) => `W0-${pad(i + 1)}`),
      ...Array.from({ length: 31 }, (_, i) => `W1-${pad(i + 1)}`),
      ...Array.from({ length: 32 }, (_, i) => `W2-${pad(i + 1)}`),
      ...Array.from({ length: 16 }, (_, i) => `W3-${pad(i + 1)}`),
      ...Array.from({ length: 8 }, (_, i) => `H-${pad(i + 1)}`),
      'integrator', 'bench', 'capture',
    ]
    for (const id of ids) expect(table.seats[id], id).toBeGreaterThan(0)
    expect(Object.keys(table.seats).sort()).toEqual([...ids].sort())
    const ports = allSeats(table).flatMap(seat => PORT_ROLES.map(role => seat[role]))
    expect(new Set(ports).size).toBe(ports.length)
    // The three ranges never meet.
    const highest = Math.max(...Object.values(table.seats))
    expect(table.bases.dev + highest).toBeLessThan(table.bases.relay)
    expect(table.bases.relay + highest).toBeLessThan(table.bases.worker)
  })

  it('keeps a retired id on its seat, so the ordinal is never handed out again', () => {
    for (const id of table.retired) expect(table.seats[id]).toBeGreaterThan(0)
  })

  it('makes a hole of every ordinal that would land on a never-used port', () => {
    expect(table.holes).toContain(47)
    expect(() => portsOfOrdinal(47, table)).toThrow(/hole/)
    expect(Object.values(table.seats)).not.toContain(47)
    expect(() => portsOfSeat('W9-99', table)).toThrow(/no seat/)
  })

  it('names what is wrong with a table that is not sound', () => {
    const twice: PortTable = { ...table, seats: { a: 3, b: 3 } }
    expect(tableProblems(twice).join(' | ')).toMatch(/share ordinal 3/)
    const onNever: PortTable = { ...table, holes: [], seats: { a: 47 } }
    const said = tableProblems(onNever).join(' | ')
    expect(said).toMatch(/its dev port 4297 is never used/)
    expect(said).toMatch(/ordinal 47 lands on a never-used port and is not listed as a hole/)
    const forgotten: PortTable = { ...table, retired: ['gone'], seats: { a: 1 } }
    expect(tableProblems(forgotten).join(' | ')).toMatch(/retired id gone has no ordinal/)
  })
})

describe("ports.json against the repo's own scripts", () => {
  // Read from every package.json at ROOT and two folders below it, as they are now.
  const bindings = scriptBindings()
  const bound = (file: string, script: string): number[] => bindings.filter(one => one.file === file && one.script === script).map(one => one.port)

  it('reads the fixed ports the scripts bind', () => {
    expect(bound('hypercomb-web/package.json', 'start:4260')).toEqual([4260])
    expect(bound('hypercomb-shim/package.json', 'start')).toEqual([4270])
    expect(bound('package.json', 'docs')).toEqual([4290])
    expect(bound('package.json', 'revolucion:preview')).toEqual([4336])
    expect(bound('hypercomb-dev/package.json', 'start')).toEqual([4250])
  })

  it('puts no seat on a port one of them binds, but its own dev shell or the one port a seat keeps', () => {
    expect(scriptPortProblems(table, bindings)).toEqual([])
    // The ports the seats moved off are under never now, so no seat can be handed them.
    for (const port of [4270, 4290, 4336]) expect(refusedPort(port, table)).toContain(`port ${port} is never used`)
    // A dev shell on a seat's dev port is that seat's own (hypercomb-dev start:4251 is W0-15's).
    expect(bound('hypercomb-dev/package.json', 'start:4251')).toEqual([4251])
    // The one kept port, kept by the seat that sits on it.
    expect(table.scriptPorts?.map(kept => `${kept.port} ${kept.seat}`)).toEqual(['4260 W0-09'])
    expect(portsOfSeat('W0-09', table).dev).toBe(4260)
  })

  it('names a seat that sits on a port a script binds', () => {
    const serve: ScriptBinding = { file: 'hypercomb-shim/package.json', script: 'start', port: 4270, command: 'node host/serve.mjs dist 4270' }
    // The shim's port before W1-05 moved off it.
    const before: PortTable = { ...table, never: table.never.filter(entry => entry.port !== 4270), holes: table.holes.filter(n => n !== 20), seats: { ...table.seats, 'W1-05': 20 } }
    expect(scriptPortProblems(before, [serve])).toEqual([
      'hypercomb-shim/package.json "start" binds 4270, which is W1-05\'s dev port: list it under never and move the seat, or keep it for the seat under scriptPorts',
    ])
    // A dev shell that is not hypercomb-dev's own, on a dev port, is a collision too.
    const web: ScriptBinding = { file: 'hypercomb-web/package.json', script: 'start:4260', port: 4260, command: 'ng serve --port 4260' }
    expect(scriptPortProblems({ ...table, scriptPorts: [] }, [web])).toHaveLength(1)
    // Keeping a port for a seat that does not sit on it is refused by the table itself.
    expect(tableProblems({ ...table, scriptPorts: [{ port: 4260, script: 'x', seat: 'W0-15', why: '' }] }).join(' | ')).toMatch(/names W0-15, whose ports do not include it/)
  })
})

describe('the free-port check', () => {
  it('answers for a never-used port without touching it', async () => {
    // A table whose never-used port is a listener of this spec's own: it must see nobody.
    const watched = await listener()
    const mine: PortTable = { ...table, never: [{ port: watched.port, why: 'watched by the spec' }] }
    expect(await probePort(watched.port, mine)).toEqual({ port: watched.port, state: 'never', why: 'watched by the spec' })
    await expect(requireFree(watched.port, 'a fixture', mine)).rejects.toThrow(/is never used \(watched by the spec\)/)
    expect(watched.hits()).toBe(0)
    // And the real ones: answered from the table alone.
    expect((await probePort(4250, table)).state).toBe('never')
  })

  it('finds a port nobody holds free, and a port somebody holds busy', async () => {
    const free = await freePort()
    expect(await probePort(free, table)).toEqual({ port: free, state: 'free' })
    await expect(requireFree(free, 'a fixture', table)).resolves.toBeUndefined()

    const held = await listener()
    const state = await probePort(held.port, table)
    expect(state.state).toBe('busy')
    expect(state).toMatchObject({ why: `something is listening on 127.0.0.1:${held.port}` })
    await expect(requireFree(held.port, 'a fixture', table)).rejects.toThrow(/is not free/)
  })
})
