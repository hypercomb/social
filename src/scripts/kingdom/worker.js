// A dedicated, game-only Hive. Serve the normal pool listing, signed indexes
// and immutable atom addresses. Commit an entire validated edit in one transaction.
import { verifyEvent } from 'nostr-tools/pure'
import { readStamp } from '../../hypercomb-essentials/src/games/solomon/rooms/stamp-format.ts'

const key = 'pool:solomon:patch'
const hex = /^[0-9a-f]{64}$/
async function digest(text) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('')
}
const missing = () => new Response(null, { status: 204 })
const reply = (text, status = 200) => new Response(text, { status, headers: {
  'Content-Type': 'text/plain;charset=utf-8', 'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff', 'Access-Control-Allow-Origin': '*',
} })

export class KingdomHive {
  constructor(ctx) {
    this.store = ctx.storage
    this.sql = ctx.storage.sql
    this.sql.exec('CREATE TABLE IF NOT EXISTS players (owner TEXT PRIMARY KEY, event TEXT, id TEXT, active INT, updated INT)')
    this.sql.exec('CREATE TABLE IF NOT EXISTS atoms (sig TEXT, owner TEXT, body TEXT, PRIMARY KEY(sig,owner))')
    this.sql.exec('CREATE INDEX IF NOT EXISTS contributions ON atoms(owner)')
  }
  async fetch(req) {
    const url = new URL(req.url)
    const path = url.pathname.slice(1)
    if (req.method === 'GET') {
      if (path === await digest(key) + '/') {
        const rows = this.sql.exec('SELECT owner FROM players WHERE active=1 ORDER BY updated DESC LIMIT 32')
        return reply(rows.toArray().map(r => r.owner).join('\n'))
      }
      if (hex.test(path)) {
        const row = this.sql.exec('SELECT body FROM atoms WHERE sig=? LIMIT 1', path).toArray()[0]
        return row ? reply(row.body) : missing()
      }
      const [pool, owner] = path.split('/')
      if (pool !== await digest('hive:indexes') || !hex.test(owner)) return missing()
      const row = this.sql.exec('SELECT event FROM players WHERE owner=?', owner).toArray()[0]
      return row ? reply(row.event) : missing()
    }
    if (path !== 'contribute' || req.method !== 'POST') return reply('Unknown route', 404)
    try {
      const { event, atoms } = await req.json()
      const { id, pubkey, content, tags, created_at, kind, sig } = event
      if (kind !== 30564 || !hex.test(pubkey) || !Number.isSafeInteger(created_at) ||
          Math.abs(Date.now() / 1000 - created_at) > 600 || !verifyEvent(event)) throw Error()
      const previous = tags[1][1]
      if (JSON.stringify(tags) !== JSON.stringify([['host', url.host], ['previous', previous]]) ||
          (previous !== '' && !hex.test(previous))) throw Error()
      const head = JSON.parse(content).roots[key]
      if ((head !== undefined && !hex.test(head)) ||
          content !== JSON.stringify({ roots: head ? { [key]: head } : {} })) throw Error()
      const rows = new Map()
      const load = async hash => {
        const body = atoms[hash] ?? this.sql.exec('SELECT body FROM atoms WHERE owner=? AND sig=?', pubkey, hash).toArray()[0]?.body
        if (typeof body !== 'string' || body.length > 65536 || await digest(body) !== hash) throw Error()
        rows.set(hash, body)
        return body
      }
      let page = head
      const members = new Set()
      for (let depth = 0; page; depth++) {
        if (depth >= 2) throw Error()
        const body = await load(page)
        const { meaning, members: list, older } = JSON.parse(body)
        if (meaning !== 'solomon:patch' || !Array.isArray(list) || !list.length || list.length > 64 ||
            (older !== undefined && !hex.test(older)) || body !== JSON.stringify({ meaning, members: list, older })) throw Error()
        for (const hash of list) {
          if (!hex.test(hash) || members.has(hash)) throw Error()
          const text = await load(hash)
          const patch = readStamp(text)
          if (!patch || JSON.stringify(patch) !== text) throw Error()
          members.add(hash)
        }
        page = older
      }
      const signed = JSON.stringify({ kind, created_at, tags, content, pubkey, id, sig })
      return this.store.transactionSync(() => {
        const old = this.sql.exec('SELECT id FROM players WHERE owner=?', pubkey).toArray()[0]
        if (previous !== (old?.id ?? '')) return reply('Publisher changed. Retry.', 409)
        this.sql.exec('DELETE FROM atoms WHERE owner=?', pubkey)
        for (const [hash, text] of rows) this.sql.exec('INSERT INTO atoms VALUES(?,?,?)', hash, pubkey, text)
        this.sql.exec('INSERT OR REPLACE INTO players VALUES(?,?,?,?,?)', pubkey, signed, id, head ? 1 : 0, Date.now())
        return reply('Saved')
      })
    } catch { return reply('Invalid signed game contribution', 400) }
  }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url)
    const path = url.pathname
    if ((path === '/' || path === '/index.html' || path === '/game.js') && ['GET','HEAD'].includes(req.method)) {
      if (path === '/') url.pathname = '/index.html'
      const file = await env.ASSETS.fetch(new Request(url, req))
      const res = new Response(file.body, file)
      res.headers.set('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob: data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'")
      res.headers.set('Cache-Control', 'no-cache')
      return res
    }
    if (req.method === 'POST' && path === '/contribute') {
      if (req.headers.get('Origin') !== url.origin || req.headers.get('Content-Type') !== 'application/json') return reply('Use the game workshop', 403)
      if (!(Number(req.headers.get('Content-Length')) > 0 && Number(req.headers.get('Content-Length')) <= 262144)) return reply('Edit too large', 413)
      if (!(await env.EDITS.limit({ key: req.headers.get('CF-Connecting-IP') || 'local' })).success) return reply('Slow down', 429)
    } else if (req.method !== 'GET' || !/^\/[a-f0-9]{64}(?:\/(?:[a-f0-9]{64})?)?$/.test(path)) {
      return path === '/favicon.ico' ? missing() : reply('Not found',404)
    }
    return env.HIVE.get(env.HIVE.idFromName('solomons-kingdom')).fetch(req)
  },
}
