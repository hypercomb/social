// scripts/journal-fixtures/loopback-only.mjs
//
// Preloaded into the fixture relay child:
//
//   node --import <this file> hypercomb-relay/relay.js --port <n> ...
//
// relay.js is not this package's to edit and runs unchanged. This preload
// makes the PROCESS it runs in a loopback-only one (the rules themselves are
// lib/loopback-rules.mjs):
//
//   LISTENING  relay.js calls `server.listen(port)`, which binds every
//              interface. A listen that names no address is given 127.0.0.1;
//              a listen that names any other address is refused. (relay.js's
//              own start line still says 0.0.0.0; the line printed here, from
//              the server's real address, is the true one.)
//
//   CONNECTING a fixture relay follows what a posted index tells it to follow
//              and replicates from where it is told. Every outgoing connection
//              is checked first: 127.0.0.1, localhost and ::1 pass, anything
//              else is refused before a name is even looked up. So are the
//              never-used ports (JOURNAL_FIXTURES_NEVER_PORTS, from ports.json).
//
// It also ends the child when the process that started it goes away, so a
// fixture relay can never outlive its launcher.

import net from 'node:net'
import { connectRefusal, destinationOf, loopbackListen, neverPorts } from './lib/loopback-rules.mjs'

const NEVER = neverPorts(process.env.JOURNAL_FIXTURES_NEVER_PORTS)
const tell = message => { try { process.send?.(message) } catch { /* no launcher listening */ } }

const listen = net.Server.prototype.listen

net.Server.prototype.listen = function (...args) {
  const decided = loopbackListen(args, NEVER)
  if (decided.refused) throw new Error(`[journal-fixtures] ${decided.refused}`)
  this.once('listening', () => {
    const address = this.address()
    if (!address || typeof address === 'string') return
    console.log(`[journal-fixtures] bound ${address.address}:${address.port}`)
    tell({ fixture: 'listening', address: address.address, port: address.port })
  })
  return listen.apply(this, decided.args)
}

const connect = net.Socket.prototype.connect

net.Socket.prototype.connect = function (...args) {
  const to = destinationOf(args)
  const why = connectRefusal(to, NEVER)
  if (why) {
    console.log(`[journal-fixtures] refused a connection to ${to.host}:${to.port} (${why})`)
    tell({ fixture: 'refused', host: to.host, port: to.port, why })
    const error = Object.assign(new Error(`[journal-fixtures] a fixture host reaches loopback only; refused ${to.host}:${to.port} (${why})`), { code: 'ECONNREFUSED' })
    process.nextTick(() => this.destroy(error))
    return this
  }
  return connect.apply(this, args)
}

// Started with a channel to its launcher: when the launcher goes, so does this.
if (typeof process.send === 'function') process.on('disconnect', () => process.exit(0))
