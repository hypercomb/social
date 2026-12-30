// Browser host for the standalone game. No account secret leaves this origin.
import { generateSecretKey, getPublicKey, finalizeEvent } from 'nostr-tools/pure'
import { SignatureService } from '@hypercomb/core'
import { liveOfferedReadIo } from '../../hypercomb-essentials/src/pools/offered-pool.ts'
import { fetchHiveIndex } from '../../hypercomb-essentials/src/sharing/hive-pointer.ts'
import { patchExchange, PATCH_POOL } from '../../hypercomb-essentials/src/games/solomon/hive/patch-pool.ts'

const host = location.host
const statusLine = document.getElementById('status')
const sign = bytes => SignatureService.sign(bytes.slice().buffer)
const address = path => sign(new TextEncoder().encode(JSON.stringify(path)))

function database() {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open('solomons-kingdom', 1)
    opening.onupgradeneeded = () => opening.result.createObjectStore('game')
    opening.onerror = () => reject(opening.error)
    opening.onsuccess = () => resolve(opening.result)
  })
}

function stores(db) {
  function record(name, change) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction('game', change ? 'readwrite' : 'readonly')
      const store = tx.objectStore('game')
      const req = store.get(name)
      let result
      req.onsuccess = () => {
        result = change ? change(req.result) : req.result
        if (change && result !== req.result) store.put(result, name)
      }
      tx.oncomplete = () => resolve(result)
      tx.onabort = () => reject(tx.error)
    })
  }
  const docs = {
    openPool: async name => name, getPool: async name => name,
    getPoolDoc: (name, sub) => record([name, sub ?? '']),
    putPoolDoc: (name, data, sub) => record([name, sub ?? ''], () => data),
  }
  // Adventure squares are regenerated from the game's authored rooms.
  // Their persistent progress lives in the adventure save slots.
  const layers = new Map()
  const history = {
    sign: lineage => address(lineage.explorerSegments()),
    currentLayerAt: async sig => layers.get(sig) ?? null,
    getLayerBySig: async sig => layers.get(sig) ?? null,
    async importTree(updates) {
      const keys = await Promise.all(updates.map(async ({ segments, layer }) => ({
        id: await address(segments), parent: await address(segments.slice(0, -1)), layer,
      })))
      for (const { id, layer } of keys) layers.set(id, { children: layers.get(id)?.children ?? [], ...layer })
      for (const { id, parent } of keys) {
        const list = layers.get(parent)?.children
        if (list && !list.includes(id)) list.push(id)
      }
    },
  }
  const services = new Map([
    ['@hypercomb.social/Store', docs],
    ['@diamondcoreprocessor.com/HistoryService', history],
    ['@diamondcoreprocessor.com/LayerCommitter', history],
  ])
  window.ioc = {
    get: key => services.get(key),
    register: (key, service) => services.set(key, service),
    whenReady(key, run) { if (services.has(key)) run(services.get(key)) },
  }
  return record('builder', current => current ?? generateSecretKey())
}

function connect(secret) {
  const pubkey = getPublicKey(secret)
  const io = liveOfferedReadIo()
  io.own = async () => ({ pubkey, host })
  io.keysOf = async () => []
  const blobs = new Map()
  let previous = '', created = 0, upload = {}
  async function head() {
    const read = await fetchHiveIndex(host, pubkey, undefined, { fresh: true })
    if (!read.ok && !(read.reason === 'http' && read.status === 404)) throw Error('Cannot verify your public index.')
    previous = read.ok ? read.manifest.eventId : ''
    created = read.ok ? read.manifest.createdAt : 0
    return read.ok ? read.manifest.roots['pool:' + PATCH_POOL] ?? null : null
  }
  async function commit(zone, key, hash) {
    if (zone !== host || key !== 'pool:' + PATCH_POOL) throw Error('Unexpected destination')
    const event = finalizeEvent({
      kind: 30564, created_at: Math.max(Math.floor(Date.now() / 1000), created + 1),
      tags: [['host', host], ['previous', previous]],
      content: JSON.stringify({ roots: hash ? { [key]: hash } : {} }),
    }, secret)
    const res = await fetch('/contribute', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event, atoms: hash ? upload : {} }), signal: AbortSignal.timeout(15000),
    })
    return { ok: res.ok, reason: res.status === 429 ? 'Too many edits. Retrying shortly.' : 'Host refused the update (' + res.status + ').' }
  }
  const publisher = () => ({
    async put(bytes) {
      const sig = await sign(bytes)
      blobs.set(sig, bytes)
      if (blobs.size > 512) blobs.delete(blobs.keys().next().value)
      return sig
    },
    bytesOf: async sig => blobs.get(sig) ?? null,
    async publish(_, sigs, read) {
      upload = {}
      for (const sig of sigs) {
        const bytes = await read(sig)
        if (!bytes) return { ok: false, error: 'Missing block' }
        upload[sig] = new TextDecoder().decode(bytes)
      }
      return { ok: true }
    },
    stamp: commit, clear: commit,
  })
  patchExchange({ io, publisher, head, zones: async () => [host] })
  return pubkey
}

async function boot() {
  const secret = await stores(await database())
  const pubkey = connect(secret)
  const { SolomonLabyrinthOverlay } = await import('../../hypercomb-essentials/src/games/solomon/shell/overlay.ts')
  const { SolomonOverlay } = await import('../../hypercomb-essentials/src/games/solomon/shell/designer-overlay.ts')
  const play = document.getElementById('play'), build = document.getElementById('build')
  let current
  const close = () => { current?.unmount(); current = null; play.focus() }
  function start(Game) {
    if (current) return
    current = new Game(close)
    current.mount()
  }
  play.onclick = () => start(SolomonLabyrinthOverlay)
  build.onclick = () => start(SolomonOverlay)
  play.disabled = build.disabled = false
  statusLine.textContent = 'Builder ' + pubkey.slice(0, 8) + ' · Saves and your builder identity stay in this browser. Share a public area through Community to show your blocks at the island’s waystones.'
  if (location.hash === '#build') build.click()
  else if (location.hash !== '#home') play.click()
}
boot().catch(err => {
  console.error(err)
  statusLine.textContent = 'Could not open the game. Allow site storage for your saves and reload.'
})
