// workspace.cjs — one site of the hive as a folder of regular files.
//
//   node scripts/bridge/workspace.cjs checkout <route> --dir <folder>
//   node scripts/bridge/workspace.cjs status   --dir <folder>
//   node scripts/bridge/workspace.cjs commit   --dir <folder> [--label <revision name>]
//
// checkout  walks the tiles under <route> (for example `business-card`) and
//           writes what each tile carries as a file in the same hierarchy:
//             <tile>/page.html           the tile's website page
//             <tile>/card.details.json   its card details
//             <tile>/card.theme.json     its card theme
//             <tile>/<name>              each file attached to the tile
//           and keeps `.hypercomb/workspace.json`: every file's signature as
//           it stood in the hive.
// status    says which files differ from that record. Reads nothing remote.
// commit    sends ONLY the files that differ. A file whose copy in the hive
//           moved since the checkout is refused, never overwritten. The pass
//           ends in one build record on the site's root tile, so the whole
//           commit is one named revision. Publishing stays the owner's act.
//
// The folder is the editor's; the hive is the truth. Nothing here touches git.
// BRIDGE_URL overrides the broker (default ws://localhost:2401). The bridge
// must be opened by the participant: these are raw ops, not lines.

const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const WebSocket = require('ws')

const BRIDGE = process.env.BRIDGE_URL || 'ws://localhost:2401'
const SIG_RE = /^[0-9a-f]{64}$/
const PAGE_KIND = 'visual:website:page'
const CARD_KIND = 'card:data'
const FILE_KIND = 'files:attachment'
const SIDECAR = '.hypercomb'
const RECORD = 'workspace.json'
const MAX_TILES = 400

const fail = message => { console.error(message); process.exit(1) }
const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex')

// ---- bridge ---------------------------------------------------------------

let socket = null
let next = 0
const waiting = new Map()

const open = () => new Promise((resolve, reject) => {
  socket = new WebSocket(BRIDGE, { maxPayload: 64 * 1024 * 1024 })
  socket.on('open', resolve)
  socket.on('error', error => reject(new Error(`the bridge broker did not answer at ${BRIDGE}: ${error.message}`)))
  socket.on('message', raw => {
    let reply
    try { reply = JSON.parse(String(raw)) } catch { return }
    const entry = waiting.get(reply.id)
    if (!entry) return
    waiting.delete(reply.id)
    clearTimeout(entry.timer)
    entry.resolve(reply)
  })
})

const ask = (request, ms = 60000) => new Promise((resolve, reject) => {
  const id = `workspace-${Date.now()}-${++next}`
  const timer = setTimeout(() => {
    waiting.delete(id)
    reject(new Error(`the hive did not answer "${request.op}" within ${ms / 1000} s`))
  }, ms)
  waiting.set(id, { resolve, timer })
  socket.send(JSON.stringify({ id, ...request }))
})

const must = async (request, ms) => {
  const reply = await ask(request, ms)
  if (!reply.ok) throw new Error(`${request.op}: ${reply.error || 'refused'}`)
  return reply.data
}

const textOf = async sig => (await must({ op: 'get-resource', sig, text: 'utf8' })).text

// ---- reading the hive ------------------------------------------------------

// What one tile carries, as files. The newest record of a kind or name wins,
// which is how the hive itself reads the slot.
const filesOnTile = async segments => {
  const layer = await must({ op: 'layer-at', segments })
  const found = new Map()
  for (const sig of layer.decorations || []) {
    let record
    try { record = JSON.parse(await textOf(sig)) } catch { continue }
    const payload = record && record.payload
    if (!payload) continue
    const base = { segments, appliesTo: record.appliesTo, mark: record.mark }
    if (record.kind === PAGE_KIND && SIG_RE.test(payload.htmlSig || '')) {
      found.set('page.html', { ...base, kind: PAGE_KIND, field: 'htmlSig', sig: payload.htmlSig, payload })
    } else if (record.kind === CARD_KIND) {
      if (SIG_RE.test(payload.dataSig || '')) found.set('card.details.json', { ...base, kind: CARD_KIND, field: 'dataSig', sig: payload.dataSig, payload })
      if (SIG_RE.test(payload.themeSig || '')) found.set('card.theme.json', { ...base, kind: CARD_KIND, field: 'themeSig', sig: payload.themeSig, payload })
    } else if (record.kind === FILE_KIND && payload.name && SIG_RE.test(payload.sig || '')) {
      found.set(String(payload.name), { ...base, kind: FILE_KIND, field: 'sig', sig: payload.sig, payload })
    }
  }
  return { layer, found }
}

// Child sigs are read ONLY for their names; every tile is then read at its
// own path, where its current layer lives.
const childNames = async layer => {
  const names = []
  for (const sig of layer.children || []) {
    if (!SIG_RE.test(sig)) continue
    const child = await ask({ op: 'layer-by-sig', cell: sig })
    if (child.ok && child.data && child.data.name) names.push(String(child.data.name))
  }
  return names
}

const walk = async root => {
  const tiles = []
  const queue = [root]
  while (queue.length) {
    if (tiles.length >= MAX_TILES) throw new Error(`more than ${MAX_TILES} tiles under /${root.join('/')}: check out a narrower route`)
    const segments = queue.shift()
    const { layer, found } = await filesOnTile(segments)
    tiles.push({ segments, found })
    for (const name of await childNames(layer)) queue.push([...segments, name])
  }
  return tiles
}

// ---- the folder ------------------------------------------------------------

const safeName = name => !/[\\/:*?"<>|]/.test(name) && name !== '.' && name !== '..' && !name.startsWith(SIDECAR)

const recordPath = dir => path.join(dir, SIDECAR, RECORD)
const readRecord = dir => {
  const file = recordPath(dir)
  if (!fs.existsSync(file)) fail(`${dir} is not a workspace: no ${SIDECAR}/${RECORD}. Run checkout first.`)
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

const changedIn = (dir, record) => {
  const rows = []
  for (const [relative, entry] of Object.entries(record.files)) {
    const file = path.join(dir, relative)
    if (!fs.existsSync(file)) { rows.push({ relative, entry, state: 'missing' }); continue }
    const bytes = fs.readFileSync(file)
    if (sha256(bytes) !== entry.sig) rows.push({ relative, entry, state: 'changed', bytes })
  }
  return rows
}

// ---- words -----------------------------------------------------------------

const checkout = async (route, dir) => {
  const root = route.split('/').filter(Boolean)
  if (!root.length) fail('name the site: checkout <route>, for example checkout business-card')
  if (fs.existsSync(dir) && fs.readdirSync(dir).length) fail(`${dir} is not empty. A checkout never writes over a folder that holds something.`)
  await open()
  const tiles = await walk(root)
  const files = {}
  let skipped = 0
  for (const tile of tiles) {
    const below = tile.segments.slice(root.length - 1)
    for (const [name, entry] of tile.found) {
      if (![...below, name].every(safeName)) { skipped++; continue }
      const text = await textOf(entry.sig)
      const bytes = Buffer.from(text, 'utf8')
      if (sha256(bytes) !== entry.sig) { skipped++; console.error(`left out ${[...below, name].join('/')}: not text this folder can hold byte for byte`); continue }
      const relative = [...below, name].join('/')
      const file = path.join(dir, ...below, name)
      fs.mkdirSync(path.dirname(file), { recursive: true })
      fs.writeFileSync(file, bytes)
      files[relative] = { segments: entry.segments, kind: entry.kind, field: entry.field, sig: entry.sig, appliesTo: entry.appliesTo, mark: entry.mark, payload: entry.payload }
      console.log(`${String(bytes.length).padStart(9)}  ${relative}`)
    }
  }
  fs.mkdirSync(path.join(dir, SIDECAR), { recursive: true })
  fs.writeFileSync(recordPath(dir), JSON.stringify({ v: 1, route: root, at: new Date().toISOString(), files }, null, 2))
  console.log(`\n/${root.join('/')}: ${tiles.length} tile(s), ${Object.keys(files).length} file(s) in ${dir}${skipped ? `, ${skipped} left out` : ''}`)
}

const status = dir => {
  const record = readRecord(dir)
  const rows = changedIn(dir, record)
  if (!rows.length) { console.log(`nothing differs from the checkout of /${record.route.join('/')}`); return }
  for (const row of rows) console.log(`${row.state.padEnd(8)} ${row.relative}`)
}

const commit = async (dir, label) => {
  const record = readRecord(dir)
  const rows = changedIn(dir, record).filter(row => row.state === 'changed')
  if (!rows.length) { console.log('nothing to commit'); return }
  await open()

  // Refuse before writing anything: the hive's copy must be the one checked out.
  const live = new Map()
  for (const row of rows) {
    const key = row.entry.segments.join('/')
    if (!live.has(key)) live.set(key, (await filesOnTile(row.entry.segments)).found)
    const name = path.posix.basename(row.relative)
    const now = live.get(key).get(name)
    if (!now || now.sig !== row.entry.sig) {
      fail(`refused: ${row.relative} changed in the hive since the checkout (was ${row.entry.sig.slice(0, 12)}, is ${now ? now.sig.slice(0, 12) : 'gone'}). Nothing was written. Check out again.`)
    }
    row.now = now
    if (row.entry.kind === FILE_KIND) fail(`refused: ${row.relative} is a file attached to a tile, and this script does not write those yet. Nothing was written.`)
    if (row.entry.kind === CARD_KIND) { try { JSON.parse(row.bytes.toString('utf8')) } catch { fail(`refused: ${row.relative} is not JSON. Nothing was written.`) } }
  }

  // Group by tile and kind: a card's details and theme are one record.
  const groups = new Map()
  for (const row of rows) {
    const key = `${row.entry.segments.join('/')}|${row.entry.kind}`
    if (!groups.has(key)) groups.set(key, { entry: row.entry, payload: { ...row.now.payload }, rows: [] })
    const group = groups.get(key)
    const put = await must({ op: 'put-resource', text: row.bytes.toString('utf8') }, 120000)
    const local = sha256(row.bytes)
    if (put.sig !== local) fail(`refused: the hive stored ${row.relative} as ${put.sig.slice(0, 12)}, this folder holds ${local.slice(0, 12)}. No record was changed.`)
    group.payload[row.entry.field] = put.sig
    group.rows.push({ row, sig: put.sig })
  }

  for (const group of groups.values()) {
    const { entry } = group
    const request = { op: 'decoration-add', segments: entry.segments, kind: entry.kind, payload: group.payload, replaceKind: true }
    if (Array.isArray(entry.appliesTo)) request.appliesTo = entry.appliesTo
    if (entry.mark === 'persistent') request.mark = 'persistent'
    await must(request, 120000)
    for (const { row, sig } of group.rows) {
      record.files[row.relative] = { ...row.entry, sig, payload: group.payload }
      console.log(`committed ${row.relative}  ${row.entry.sig.slice(0, 12)} -> ${sig.slice(0, 12)}`)
    }
  }

  const name = label || `workspace ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`
  const build = await must({ op: 'build-record', segments: record.route, label: name }, 120000)
  record.at = new Date().toISOString()
  fs.writeFileSync(recordPath(dir), JSON.stringify(record, null, 2))
  console.log(`\nrevision "${name}" on /${record.route.join('/')}: ${build && build.sig ? build.sig.slice(0, 12) : 'recorded'}. Not published: that is the owner's act.`)
}

// ---- entry -----------------------------------------------------------------

const argv = process.argv.slice(2)
const word = argv.shift()
let dir = ''
let label = ''
const rest = []
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--dir') dir = argv[++i] || ''
  else if (argv[i] === '--label') label = argv[++i] || ''
  else rest.push(argv[i])
}
if (!dir) fail('usage: workspace.cjs checkout <route> --dir <folder> | status --dir <folder> | commit --dir <folder> [--label <name>]')
dir = path.resolve(dir)

const run = word === 'checkout' ? checkout(rest[0] || '', dir)
  : word === 'status' ? Promise.resolve(status(dir))
  : word === 'commit' ? commit(dir, label)
  : Promise.reject(new Error(`unknown word "${word}"`))

run.then(() => { if (socket) socket.close() }, error => { console.error(error.message); if (socket) socket.close(); process.exit(1) })
