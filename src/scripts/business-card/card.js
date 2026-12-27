
(() => {
'use strict'
// Mounted inside the hive, this page is re-run each time it is shown and removed when you leave:
// every window/document listener rides this signal, and the page cleans up after itself.
const life = new AbortController(), sig = { signal: life.signal }
const embedded = !!document.currentScript?.closest?.('#hc-site-view-host')
const chromeEl = document.currentScript?.closest?.('#hc-site-view-host') || document.documentElement
/* QR encoder — byte mode, error correction L, versions 1–40, best mask.
   Self-contained so the page makes no third-party requests. */
const QR = (() => {
  const ECC_PER_BLOCK = [-1,7,10,15,20,26,18,20,24,30,18,20,24,26,30,22,24,28,30,28,28,28,28,30,30,26,28,30,30,30,30,30,30,30,30,30,30,30,30,30,30]
  const BLOCKS = [-1,1,1,1,1,1,2,2,2,2,4,4,4,4,4,6,6,6,6,7,8,8,9,9,10,12,12,12,13,14,15,16,17,18,19,19,20,21,22,24,25]
  const FORMAT_BITS = 1 // level L — a screen is a clean surface, so the code stays as small as it can

  const rawModules = v => {
    let r = (16 * v + 128) * v + 64
    if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36 }
    return r
  }
  const dataCodewords = v => Math.floor(rawModules(v) / 8) - ECC_PER_BLOCK[v] * BLOCKS[v]

  const gfMul = (x, y) => {
    let z = 0
    for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x }
    return z & 0xff
  }
  const rsDivisor = degree => {
    const r = new Array(degree).fill(0); r[degree - 1] = 1
    let root = 1
    for (let i = 0; i < degree; i++) {
      for (let j = 0; j < r.length; j++) { r[j] = gfMul(r[j], root); if (j + 1 < r.length) r[j] ^= r[j + 1] }
      root = gfMul(root, 2)
    }
    return r
  }
  const rsRemainder = (data, div) => {
    const r = new Array(div.length).fill(0)
    for (const b of data) {
      const f = b ^ r.shift(); r.push(0)
      for (let i = 0; i < div.length; i++) r[i] ^= gfMul(div[i], f)
    }
    return r
  }

  function encode(text) {
    const bytes = Array.from(new TextEncoder().encode(text))
    let ver = 1
    for (; ver <= 40; ver++) {
      const cc = ver <= 9 ? 8 : 16
      if (4 + cc + bytes.length * 8 <= dataCodewords(ver) * 8) break
    }
    if (ver > 40) throw new Error('Too much data for a QR code')
    const cap = dataCodewords(ver) * 8
    const bits = []
    const put = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1) }
    put(4, 4); put(bytes.length, ver <= 9 ? 8 : 16)
    for (const b of bytes) put(b, 8)
    put(0, Math.min(4, cap - bits.length))
    put(0, (8 - bits.length % 8) % 8)
    for (let pad = 0xec; bits.length < cap; pad ^= 0xec ^ 0x11) put(pad, 8)
    const data = []
    for (let i = 0; i < bits.length; i += 8) { let v = 0; for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j]; data.push(v) }

    // Error correction and interleaving.
    const nBlocks = BLOCKS[ver], eccLen = ECC_PER_BLOCK[ver]
    const raw = Math.floor(rawModules(ver) / 8)
    const nShort = nBlocks - raw % nBlocks, shortLen = Math.floor(raw / nBlocks)
    const div = rsDivisor(eccLen), blocks = []
    for (let i = 0, k = 0; i < nBlocks; i++) {
      const dat = data.slice(k, k + shortLen - eccLen + (i < nShort ? 0 : 1)); k += dat.length
      const ecc = rsRemainder(dat, div)
      if (i < nShort) dat.push(0)
      blocks.push(dat.concat(ecc))
    }
    const final = []
    for (let i = 0; i < blocks[0].length; i++)
      for (let j = 0; j < blocks.length; j++)
        if (i !== shortLen - eccLen || j >= nShort) final.push(blocks[j][i])

    // Matrix.
    const size = ver * 4 + 17
    const mod = Array.from({ length: size }, () => new Array(size).fill(false))
    const fn = Array.from({ length: size }, () => new Array(size).fill(false))
    const setF = (x, y, dark) => { mod[y][x] = dark; fn[y][x] = true }
    for (let i = 0; i < size; i++) { setF(6, i, i % 2 === 0); setF(i, 6, i % 2 === 0) }
    const finder = (cx, cy) => {
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy
        if (x >= 0 && x < size && y >= 0 && y < size) setF(x, y, d !== 2 && d !== 4)
      }
    }
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4)
    if (ver > 1) {
      const n = Math.floor(ver / 7) + 2
      const step = ver === 32 ? 26 : Math.ceil((ver * 4 + 4) / (n * 2 - 2)) * 2
      const pos = [6]
      for (let p = size - 7; pos.length < n; p -= step) pos.splice(1, 0, p)
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0)) continue
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++)
          setF(pos[i] + dx, pos[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
      }
    }
    const formatBits = mask => {
      const d = (FORMAT_BITS << 3) | mask
      let rem = d
      for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537)
      const b = ((d << 10) | rem) ^ 0x5412
      const bit = i => ((b >>> i) & 1) === 1
      for (let i = 0; i <= 5; i++) setF(8, i, bit(i))
      setF(8, 7, bit(6)); setF(8, 8, bit(7)); setF(7, 8, bit(8))
      for (let i = 9; i < 15; i++) setF(14 - i, 8, bit(i))
      for (let i = 0; i < 8; i++) setF(size - 1 - i, 8, bit(i))
      for (let i = 8; i < 15; i++) setF(8, size - 15 + i, bit(i))
      setF(8, size - 8, true)
    }
    formatBits(0)
    if (ver >= 7) {
      let rem = ver
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25)
      const b = (ver << 12) | rem
      for (let i = 0; i < 18; i++) {
        const dark = ((b >>> i) & 1) === 1, a = size - 11 + i % 3, c = Math.floor(i / 3)
        setF(a, c, dark); setF(c, a, dark)
      }
    }
    // Codewords in the zigzag.
    let bi = 0
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5
      for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
        const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert
        if (!fn[y][x] && bi < final.length * 8) { mod[y][x] = ((final[bi >>> 3] >>> (7 - (bi & 7))) & 1) === 1; bi++ }
      }
    }
    const MASKS = [
      (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
      (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0,
      (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0,
    ]
    const applyMask = m => {
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && MASKS[m](x, y)) mod[y][x] = !mod[y][x]
    }
    const penalty = () => {
      let p = 0, dark = 0
      for (let y = 0; y < size; y++) {
        for (const axis of [0, 1]) {
          let run = 1
          for (let i = 1; i < size; i++) {
            const a = axis ? mod[i][y] : mod[y][i], b = axis ? mod[i - 1][y] : mod[y][i - 1]
            if (a === b) { run++; if (run === 5) p += 3; else if (run > 5) p++ } else run = 1
          }
        }
        for (let x = 0; x < size; x++) {
          if (mod[y][x]) dark++
          if (x < size - 1 && y < size - 1) { const c = mod[y][x]; if (c === mod[y][x + 1] && c === mod[y + 1][x] && c === mod[y + 1][x + 1]) p += 3 }
        }
      }
      const total = size * size
      p += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10
      return p
    }
    let best = 0, bestP = Infinity
    for (let m = 0; m < 8; m++) {
      applyMask(m); formatBits(m)
      const p = penalty()
      if (p < bestP) { bestP = p; best = m }
      applyMask(m)
    }
    applyMask(best); formatBits(best)
    return mod
  }

  function svg(text) {
    const m = encode(text), n = m.length, q = 4
    let d = ''
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (m[y][x]) d += `M${x + q} ${y + q}h1v1h-1z`
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + q * 2} ${n + q * 2}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`
  }
  return { encode, svg }
})()


// The chat, its groups and the reader every app's chat shares (scripts/business-card/card-chat.ts, groups.ts).
const { CardChat, changed, groupsRead, groupNamed, inGroup, interviewReader, opensOn, turnGroup, turnPerson, withGroup, without } = (() => { /*part:card-chat.js*/ return cardChatBundle })()

/* ---------- state — kept on this device ---------- */
// Where this browser has storage and it refuses a write, it has no room left. That is said each time the room runs out,
// after whatever the moment itself says, and while anything is still unkept the chat tells nobody that what is made
// here is kept. A later write that fits is kept again, and the word is taken back.
const refused = new Map()   // key -> what could not be kept, kept as soon as there is room again
const store = {
  get(k, f) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : f } catch { return f } },
  set(k, v) {
    if (life.signal.aborted) return false   // a page the hive took away writes nothing
    try {
      localStorage.setItem(k, JSON.stringify(v)); refused.delete(k)
      for (const [k2, v2] of [...refused]) { try { localStorage.setItem(k2, JSON.stringify(v2)); refused.delete(k2) } catch {} }
      return true
    } catch {
      if (keeps(k)) {
        if (!refused.size) setTimeout(() => { if (!life.signal.aborted) toast('This browser has no room left. What you add now is gone when you close the page') })
        refused.set(k, v)
      }
      return false
    }
  },
}
const FIELDS = [['n', 'name'], ['t', 'title'], ['o', 'company'], ['r', 'role at company'], ['b', 'second line'], ['p', 'phone'], ['e', 'email'], ['w', 'website'], ['a', 'location']]
const $ = s => document.querySelector(s)
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const initials = n => (n || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?'
const href = u => /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(u) ? u : 'https://' + u   // "host:8080" has a port, not a scheme
const safeHref = u => { const h = href(u); return /^(https?|mailto|tel):/i.test(h) ? h : null }   // anything else is shown as plain text
const linkOrText = u => { const h = safeHref(u); return h ? `<a href="${esc(h)}" target="_blank" rel="noopener">${esc(shownUrl(u))}</a>` : esc(shownUrl(u)) }
// A phone number as the phone dials it: full-width digits made plain, the first of several numbers, no extension.
const telOf = p => { const s = String(p || '').normalize('NFKC').split(/\s*[\/|]\s*|\s+or\s+/i)[0].split(/\s*(?:ext\.?|x|[,;])\s*/i)[0]; const d = s.replace(/[^\d+]/g, '').replace(/(?!^)\+/g, ''); return /\d{3,}/.test(d) ? d : '' }
const bare = u => String(u || '').replace(/^https?:\/\//, '').replace(/\/$/, '')
const shownUrl = u => { const h = safeHref(u); return /^https?:/i.test(h) ? h.replace(/\/$/, '') : bare(u) }   // a web address is shown whole: https:// and all
// Ids count up in each list (c1, c2… your cards; d1, d2… your Hyperdex), never random, and times are kept to the
// day: what this page keeps says nothing about you or this device beyond what you put on a card.
// An id is never given out twice, even after its entry is gone: state that outlives an entry (an update on offer,
// the card first here) can then never land on a different one.
const idNumber = (prefix, id) => { const m = /^([cd])(\d{1,9})$/.exec(String(id ?? '')); return m && m[1] === prefix ? +m[2] : 0 }
let issued = (() => { const v = store.get('bc.next', null), n = x => Number.isSafeInteger(x) && x >= 0 && x < 1e9 ? x : 0; return { c: n(v?.c), d: n(v?.d) } })()
const nextId = (prefix, list) => {
  const n = 1 + list.reduce((top, x) => Math.max(top, idNumber(prefix, x?.id)), issued[prefix])
  issued = { ...issued, [prefix]: n }; store.set('bc.next', issued); return prefix + n
}
const toDay = t => { const d = new Date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) }   // the day you saw it, shown as that day anywhere
const dayText = t => t ? new Date(t).toLocaleDateString(undefined, { timeZone: 'UTC' }) : ''
// What a device keeps here, at most: a few cards of your own, the people you keep, the versions of each you took.
const MAX_CARDS = 16, MAX_HELD = 500, MAX_VERSIONS = 16
const toast = msg => { if (life.signal.aborted) return; const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 2200) }

const compact = c => {
  const o = { v: 1 }
  for (const [k] of FIELDS) if (c[k]) o[k] = String(c[k]).slice(0, 300)
  if (c.h && typeof c.h === 'string') o.h = c.h.slice(0, 40)   // the theme the card names (none = Honeycomb Edge)
  // where its type sits: per block, moved (mm), sized and aligned — only what differs from the card as made
  const num = (v, lo, hi, d) => Math.min(hi, Math.max(lo, Number.isFinite(+v) ? +v : d))
  if (c.y && typeof c.y === 'object') { const y = {}
    for (const b of ['name', 'roles', 'contact']) { const l = c.y[b]; if (!l || typeof l !== 'object') continue
      const v = { dx: num(l.dx, -60, 60, 0), dy: num(l.dy, -90, 90, 0), s: num(l.s, 0.6, 1.6, 1), a: ['center', 'right'].includes(l.a) ? l.a : 'left' }
      if (v.dx || v.dy || v.s !== 1 || v.a !== 'left') y[b] = v }
    if (Object.keys(y).length) o.y = y }
  const l = (Array.isArray(c.l) ? c.l : []).filter(x => x && typeof x === 'object' && x.u).slice(0, 8).map(x => ({ t: String(x.t || '').slice(0, 40), u: String(x.u).slice(0, 200) }))
  if (l.length) o.l = l
  return o
}
const cardKey = c => c && typeof c === 'object' ? (String(c.n ?? '') + '|' + (c.e || c.p || c.o || '')).toLowerCase() : ''
// THE CARD THIS PAGE SHOWS. The page is shared: every card wears the same page, and each tile carries its
// own card as a `card:data` record that names the card's JSON by signature. In the hive (and on a published
// site) the page reads that record from the tile it is mounted on. On its own (development, the phone) it
// reads card.json beside it.
let owner = null, ownerLogo = ''
// THEMES. The page carries its starter themes; a card names one with `h` (none = Honeycomb Edge, the card as
// it was made). A tile can give its own card a theme of its own and a middle picture instead (card:data ->
// themeSig, artSig). A theme only names what it changes: every value it leaves out stays Honeycomb Edge.
const THEMES = (() => { try { return JSON.parse($('#themes')?.textContent || '{}') } catch { return {} } })()
let ownerTheme = null, ownerThemeKey = '', ownerArt = null, ownerArtKey = ''
const isOwner = c => !!owner && cardKey(c) === cardKey(owner)
const themeFor = c => (isOwner(c) && ownerTheme) || THEMES[c.h] || null
const themeKeyOf = c => (isOwner(c) && ownerThemeKey) || c.h || ''
const artFor = c => (isOwner(c) && ownerArt) || null
// A theme is somebody's data: a value that could fetch anything (url(), @import) or break out of its
// declaration never reaches the page's CSS. Colours and gradients only — no third-party requests.
const cssSafe = v => typeof v === 'string' && v.length < 200 && !/url\s*\(|image-set|@|;|\\|[{}<>]|expression|javascript:/i.test(v)
const CHROME_KEYS = new Set(['--red', '--red-rgb', '--gold', '--gold-hi', '--gold-rgb', '--ink', '--muted', '--glass', '--glass-hi', '--line', '--bg'])   // the page's own tokens, and only those
let chromeSet = []
function applyChrome(t) {   // the page's own colours follow its card's theme
  for (const k of chromeSet) chromeEl.style.removeProperty(k)
  chromeSet = []
  for (const [k, v] of Object.entries(t?.chrome || {})) if (CHROME_KEYS.has(k) && cssSafe(v)) { chromeEl.style.setProperty(k, v); chromeSet.push(k) }
}
const SIG64 = /^[0-9a-f]{64}$/
// WHO READS ADDRESSES. In the hive, its CardReader. On a door the visitor shell keeps the page from other hosts, so
// there an address is kept for your hive. On its own (a domain whose participant turned this version on, or the
// hive's preview of it) the page reads them itself, with the same reader inlined when the page is built, so the
// reader is part of the bytes that were reviewed.
let inlined
const inlineReader = () => inlined !== undefined ? inlined : (inlined = (() => { try { /*part:card-reader.js*/ return cardReaderBundle } catch { return null } })())
const reader = () => document.documentElement.dataset.hypercombMode === 'visitor' ? null
  : embedded ? window.ioc?.get?.('@diamondcoreprocessor.com/CardReader') : inlineReader()
// The address this page answers at, on its own: its origin on https. The hive's preview has no address of its own,
// so it carries the domain after the #.
let selfRead = false   // the page's card was read from its own address
const selfAddress = () => embedded ? null : location.protocol === 'https:' ? location.origin + '/'
  : /^#[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(location.hash) ? 'https://' + location.hash.slice(1).toLowerCase() + '/' : null
// The middle picture: any image the browser can decode, an SVG included (createImageBitmap refuses SVG).
async function decodeArt(blob) {
  try { return await createImageBitmap(blob) } catch {}
  const svg = /<svg[\s>]/i.test(await blob.slice(0, 512).text())
  const url = URL.createObjectURL(svg ? new Blob([blob], { type: 'image/svg+xml' }) : blob), img = new Image()
  try { img.src = url; await img.decode(); if (!img.naturalWidth) { img.width = 1024; img.height = 1024 } return img } catch { return null } finally { URL.revokeObjectURL(url) }
}
async function readTileCard() {
  const ioc = window.ioc
  const lineage = ioc?.get?.('@hypercomb.social/Lineage'), history = ioc?.get?.('@diamondcoreprocessor.com/HistoryService'), hive = ioc?.get?.('@hypercomb.social/Store')
  if (!lineage?.explorerSegments || !history?.sign || !history?.currentLayerAt || !hive?.getResource) return null
  const segments = [...lineage.explorerSegments()]
  const layer = await history.currentLayerAt(await history.sign({ explorerSegments: () => segments }))
  const slot = Array.isArray(layer?.decorations) ? layer.decorations.map(String).filter(x => SIG64.test(x)) : []
  const blobOf = async sig => SIG64.test(String(sig || '')) ? await hive.getResource(sig) : null
  const json = async sig => { const blob = await blobOf(sig); return blob ? JSON.parse(await blob.text()) : null }
  for (const recordSig of slot) {
    try {
      const record = await json(recordSig)
      if (record?.kind !== 'card:data') continue
      const p = record.payload || {}
      const card = await json(p.dataSig)
      if (!card) continue
      const theme = await json(p.themeSig).catch(() => null)
      const artBlob = await blobOf(p.artSig).catch(() => null)
      const art = artBlob ? await decodeArt(artBlob) : null
      return { card, theme, themeKey: p.themeSig || '', art, artKey: art ? p.artSig : '' }
    } catch { /* not a record this page reads */ }
  }
  return null
}
// A reload on a tile can mount the page before the hive has walked to that tile (it reads the root, where there is
// no card). At boot, keep reading until the tile's card is there, a few seconds at most, so the page never decides
// "no card" and shows the Hyperdex first (jwize, 2026-10-11: the list and icons flashed on a reload on the tile).
async function tileCardOnArrival() {
  const until = performance.now() + 4000
  for (;;) {
    const r = await readTileCard().catch(() => null)
    if (r || life.signal.aborted || performance.now() > until) return r
    await new Promise(res => setTimeout(res, 150))
  }
}
async function loadOwner(boot) {
  if (embedded) { try { return await (boot ? tileCardOnArrival() : readTileCard()) } catch { return null } }
  const self = selfAddress(), r = self && reader()
  const h = r?.head ? await r.head(self).catch(() => null) : null
  const got = h && !('error' in h) ? await r.card(h.head, h.host).catch(() => null) : null
  if (got) {   // on its own at an address: the card that address publishes, checked like any card you keep
    selfRead = true
    const bytesOf = sig => sig ? r.bytes(h.host, sig).catch(() => null) : null
    const themeBytes = await bytesOf(got.themeSig), artBytes = await bytesOf(got.artSig)
    let theme = null; try { theme = themeBytes ? JSON.parse(new TextDecoder().decode(themeBytes)) : null } catch {}
    const art = artBytes ? await decodeArt(new Blob([artBytes])) : null
    return { card: JSON.parse(got.text), theme, themeKey: theme ? got.themeSig : '', art, artKey: art ? got.artSig : '' }
  }
  // Elsewhere (development, a page hosted as plain files): card.json beside the page; ?theme=<name> and ?art=<path>
  // preview a theme or a picture. A card door answers every other path with its page, so a redirect is no card.
  const params = new URLSearchParams(location.search)
  let card = null, art = null
  try { const r = await fetch('card.json', { cache: 'no-cache', redirect: 'error' }); card = r.ok ? await r.json() : null } catch {}
  const artPath = params.get('art')
  const artUrl = (() => { try { const u = new URL(artPath || '', location.href); return artPath && u.origin === location.origin ? u : null } catch { return null } })()
  if (artUrl) { try { art = await decodeArt(await (await fetch(artUrl, { credentials: 'same-origin' })).blob()) } catch {} }
  const named = params.get('theme')
  return card ? { card: named ? { ...card, h: named } : card, art, artKey: art ? artPath : '' } : null
}
function applyOwner(r) {
  const c = r?.card
  owner = null; ownerLogo = ''; ownerTheme = null; ownerThemeKey = ''; ownerArt = null; ownerArtKey = ''
  if (c?.n) {
    owner = compact(c); ownerLogo = String(c.logo || '')
    ownerTheme = r.theme || THEMES[owner.h] || null; ownerThemeKey = r.themeKey || owner.h || ''
    ownerArt = r.art || null; ownerArtKey = r.artKey || ''
  }
  applyChrome(ownerTheme)
  if (!life.signal.aborted) renderList()
}
const ownerReady = loadOwner(true).then(applyOwner, () => {})
// The hive keeps a page mounted while you move between tiles that wear the same page, so the page itself
// follows the move: on a new tile it reads that tile's card, and an open card view shows it.
if (embedded) {
  const lineage = window.ioc?.get?.('@hypercomb.social/Lineage')
  let at = JSON.stringify(lineage?.explorerSegments?.() ?? [])
  lineage?.addEventListener?.('change', () => {
    const now = JSON.stringify(lineage.explorerSegments?.() ?? [])
    if (now === at) return
    at = now
    rereadCard(() => JSON.stringify(lineage.explorerSegments?.() ?? []) === at)
  }, sig)
  // `card wear` changed this tile's card: read it again (the page stays mounted when only the theme changed)
  addEventListener('hypercomb-card', e => { if (e.detail?.type === 'hypercomb-card:wear') rereadCard(() => true) }, sig)
}
function rereadCard(stillHere) {
  const wasOwner = !!shown && isOwner(shown)
  loadOwner().then(r => {
    if (life.signal.aborted || !stillHere()) return
    applyOwner(r)
    if (wasOwner && owner && !ed && !$('#cardView').classList.contains('hidden')) showCard(owner, browsed(owner, { under: true }))
  }, () => {})
}

// My cards: each is { id, card, mark } — mark is a scribble template (or null).
let cards = store.get('bc.cards', null)
if (!cards) {   // first run after the single-card version
  const old = store.get('bc.me', null)
  cards = old && old.n ? [{ id: 'c1', card: compact(old), mark: null }] : []
  store.set('bc.cards', cards)
}
// A mark is a scribble: an array of number pairs, and nothing else ever reaches the page as one —
// a bad mark in saved data or in a cards file is dropped, so it can neither break the page nor inject markup.
const MARK_POINTS = 64   // a mark is kept as Scribble's resampled points
const cleanMark = m => Array.isArray(m) && m.length === MARK_POINTS && m.every(p => Array.isArray(p) && p.length >= 2 && Number.isFinite(+p[0]) && Number.isFinite(+p[1])) ? m.map(([x, y]) => [+x, +y]) : null
// WHAT IS KEPT IS CHECKED AS IT LOADS, each key to its own rule, and a bad entry is dropped on its own: whatever
// wrote here before (an older page, other code at this address) only ever hands this page values it allows.
// An id from before ids counted up is renumbered, and whatever named it follows.
// The caps hold only where values could have been planted (on its own at an address): in the hive nothing you
// already keep is ever cut.
const capped = (list, max) => embedded ? list : list.slice(0, max)
const settleIds = (prefix, list, renamed) => {   // a duplicate of a good id is renumbered, but only an id that was never good is renamed
  const good = new Set(list.map(x => x.id).filter(id => idNumber(prefix, id))), seen = new Set()
  const out = list.map(x => { const ok = idNumber(prefix, x.id) && !seen.has(x.id); if (ok) seen.add(x.id); return ok ? x : { ...x, id: null, was: x.id } })
  for (const x of out) if (x.id === null) { x.id = nextId(prefix, out); if (typeof x.was === 'string' && !good.has(x.was)) renamed[x.was] = x.id; delete x.was }
  return out
}
const cardRenamed = Object.create(null), renamedTo = id => typeof id === 'string' && cardRenamed[id] || id
cards = settleIds('c', capped((Array.isArray(cards) ? cards : []).filter(x => x && x.card && typeof x.card === 'object' && !Array.isArray(x.card)), MAX_CARDS)
  .map(x => ({ id: x.id, card: compact(x.card), mark: cleanMark(x.mark) })), cardRenamed)
let currentId = renamedTo(store.get('bc.current', null))
if (!cards.some(x => x.id === currentId)) currentId = cards[0]?.id || null
{ const def = store.get('bc.default', ''), now = renamedTo(def), ok = cards.some(x => x.id === now) ? now : ''   // a card made here, or none ('site', from an older page, is no longer a choice)
  if (ok !== def) store.set('bc.default', ok) }
if (embedded && Object.keys(cardRenamed).length) {   // a waiting edit follows its card's new id
  const v = store.get('bc.ring', null)
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const m = typeof v.id === 'string' && v.card ? { [v.id]: { ring: v.ring, card: v.card, mark: v.mark } } : v, next = {}
    for (const [k, r] of Object.entries(m)) next[renamedTo(k)] = r
    store.set('bc.ring', next)
  }
}
let hyperdex = store.get('bc.hyperdex', null) || store.get('bc.rolodex', [])   // the Hyperdex was once the rolodex: read the old key, write the new
// A card held by its ADDRESS keeps the heads you took: versions[0] is on (the current one), the rest are history you
// may go back to. A card's bytes are kept by their signature in bc.sigs, never with the entry, and forgetting a
// version never removes them. A card received as a link (#c=…) is a snapshot, kept as it came.
let sigs = store.get('bc.sigs', null) || {}
if (!sigs || typeof sigs !== 'object' || Array.isArray(sigs)) sigs = {}
sigs = Object.fromEntries(Object.entries(sigs).filter(([k, t]) => {   // a card's bytes by their signature: a card, and no bigger than one
  if (!SIG64.test(k) || typeof t !== 'string' || t.length > 65536) return false
  try { const c = JSON.parse(t); return !!c && typeof c === 'object' && !Array.isArray(c) && typeof c.n === 'string' } catch { return false }
}))
const cardOfSig = sig => { try { const c = JSON.parse(sigs[sig] || 'null'); return c && typeof c === 'object' && !Array.isArray(c) && c.n ? compact(c) : null } catch { return null } }
const hostOf = a => { try { return new URL(a).host } catch { return String(a || '') } }
const heldCard = x => (x.versions?.length && cardOfSig(x.versions[0].data)) || { v: 1, n: hostOf(x.address) }
const cleanVersions = vs => { const seen = new Set(); return (Array.isArray(vs) ? vs : []).filter(v => v && SIG64.test(String(v.sig)) && SIG64.test(String(v.data)) && !seen.has(String(v.sig)) && seen.add(String(v.sig)))
  .map(v => ({ sig: String(v.sig), data: String(v.data), at: Number.isFinite(+v.at) ? toDay(+v.at) : 0,
    publishedAt: Number.isFinite(+v.publishedAt) ? Math.max(0, Math.min(Math.trunc(+v.publishedAt), Math.floor(Date.now() / 1000))) : 0,   // a signed time from the future would hold back every real update
    ...(v.unverified ? { unverified: true } : {}) })) }
hyperdex = settleIds('d', capped((Array.isArray(hyperdex) ? hyperdex : []).filter(x => x && typeof x === 'object' && (x.address ? typeof x.address === 'string' && /^https?:\/\/[^/]+\/$/.test(x.address) : x.card && typeof x.card === 'object' && !Array.isArray(x.card) && x.card.n)), MAX_HELD)
  .map(x => ({ id: x.id, met: String(x.met ?? '').slice(0, 300), ...(x.address
    ? { address: x.address, ...(SIG64.test(String(x.pubkey)) ? { pubkey: String(x.pubkey) } : {}), ...(typeof x.lineage === 'string' && x.lineage.length <= 200 ? { lineage: x.lineage } : {}),
        versions: capped(cleanVersions(x.versions).filter(v => typeof sigs[v.data] === 'string'), MAX_VERSIONS), ...(x.me === true ? { me: true } : {}) }
    : { card: compact(x.card) }) })), Object.create(null))
for (const x of hyperdex) if (x.address) x.card = heldCard(x)
// YOU: one held address may be marked as yours (`me`), your own domain, first in the list wherever this page runs.
// Only the first entry that says so is you; the mark comes off any other, and the entries stay.
{ let you = false; for (const x of hyperdex) if (x.me) { if (you) delete x.me; you = true } }
// One entry per address: a later entry for an address held already is dropped, and hands the first its mark and note.
{ const at = new Map(); hyperdex = hyperdex.filter(x => { if (!x.address) return true; const y = at.get(x.address); if (!y) { at.set(x.address, x); return true } if (x.me) y.me = true; if (!y.met) y.met = x.met; return false }) }
// The versions held against their own head on this load. Only these (or the very card this site carries) decide what
// opens and what stands for you; this is never kept, so each load checks again.
const seenAtHead = new WeakSet()
const meEntry = () => hyperdex.find(x => x.me && x.address) || null
const meCard = () => { const x = meEntry(), v = x?.versions[0]; return v && cardOfSig(v.data) && (seenAtHead.has(v) || JSON.stringify(x.card) === JSON.stringify(owner)) ? x.card : null }   // your domain's card, once read and checked
const markMe = x => { for (const y of hyperdex) if (y !== x) delete y.me; if (x) x.me = true; saveDex() }   // moving or clearing the mark never removes an entry
const saveDex = () => store.set('bc.hyperdex', hyperdex.map(({ card, ...x }) => x.address ? x : { ...x, card }))   // a held card's card is read from its bytes
let base = embedded ? store.get('bc.base', '') : ''   // on its own, the page's address is where it is: never a kept value
if (typeof base !== 'string') base = ''
const saveCards = () => store.set('bc.cards', cards)
// What loaded is what is kept: the checked values replace whatever was there.
const sameAs = (k, v) => JSON.stringify(store.get(k, null)) === JSON.stringify(v)
if (!sameAs('bc.cards', cards)) saveCards()
if (!sameAs('bc.current', currentId)) store.set('bc.current', currentId)
if (!sameAs('bc.hyperdex', hyperdex.map(({ card, ...x }) => x.address ? x : { ...x, card }))) saveDex()
if (!sameAs('bc.sigs', sigs)) store.set('bc.sigs', sigs)
// Each card's bytes are checked against their signature once per load (after the page has started); any that
// fail are dropped with the versions that pointed to them.
Promise.resolve().then(async () => {
  const bad = []
  for (const [k, t] of Object.entries(sigs)) { const got = await sha256(t); if (got && got !== k) bad.push(k) }
  if (!bad.length || life.signal.aborted) return
  for (const k of bad) delete sigs[k]
  for (const x of hyperdex) if (x.address) { x.versions = x.versions.filter(v => !bad.includes(v.data)); x.card = heldCard(x) }
  store.set('bc.sigs', sigs); saveDex(); renderList()
})
const current = () => cards.find(x => x.id === currentId) || cards[0] || null

/* ---------- card <-> link: the site's own card is just the address ---------- */
const b64dec = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)))
const shareBase = () => (base || (selfRead && selfAddress()) || (/^https?:/.test(location.protocol) ? location.origin + location.pathname : 'https://business-card.example.com/')).replace(/#.*$/, '').replace(/\?.*$/, '')
const LINK_FIELDS = ['n', 't', 'o', 'p', 'e', 'w', 'a', 'b', 'r', 'h']   // new fields only ever go on the end, so old links still read
const enc = v => encodeURIComponent(v).replace(/%20/g, '+').replace(/~/g, '%7E')
const dec = v => decodeURIComponent(v.replace(/\+/g, ' '))
function cardLink(c) {
  const mc = meCard()
  if (mc && cardKey(c) === cardKey(mc)) return meEntry().address   // your card is your domain's root, wherever you share it from
  if (owner && cardKey(c) === cardKey(owner)) return shareBase()
  const f = LINK_FIELDS.map(k => k === 'w' ? bare(c.w) : String(c[k] || ''))
  while (f.length && !f.at(-1)) f.pop()
  return shareBase() + '#c=' + f.map(enc).join('~')
}
// In the hive the shell reads the address's # part as a tile selection and clears it before this
// page mounts, so a card carried in the link (#c=…) would be lost. The browser's record of how
// this document was opened still holds it: read it from there, once per load, so coming back to
// the page later in the same visit does not show the same card again.
function entryHash() {
  try {
    const name = performance.getEntriesByType('navigation')[0]?.name || '', i = name.indexOf('#')
    if (i < 0) return ''
    const seen = 'bc.entry:' + Math.round(performance.timeOrigin)
    if (sessionStorage.getItem(seen)) return ''
    sessionStorage.setItem(seen, '1')
    return name.slice(i)
  } catch { return '' }
}
function parseLink(text) {
  const t = String(text), m = t.match(/#c=([^\s]+)/)
  if (m) {
    try { const f = m[1].split('~').map(dec), c = {}; LINK_FIELDS.forEach((k, i) => { if (f[i]) c[k] = f[i].slice(0, 300) }); return c.n ? compact(c) : null } catch { return null }
  }
  const old = t.match(/#card=([A-Za-z0-9_-]+)/)   // links from the first version
  if (old) { try { const c = JSON.parse(b64dec(old[1])); return c && c.n ? compact(c) : null } catch {} }
  return null
}

/* ---------- completeness ---------- */
function missingOf(c) {
  const miss = FIELDS.filter(([k]) => !String(c[k] || '').trim()).map(([k, label]) => ({ k, label }))
  if (!(c.l || []).some(x => x.u)) miss.push({ k: 'l', label: 'a link' })
  return miss
}

/* =====================================================================
   Scribble — a tiny unistroke recogniser ($1-style, uniform scale, small
   rotation search). Strokes drawn in one go are joined in order.
   ===================================================================== */
const Scribble = (() => {
  const N = MARK_POINTS, SIZE = 250, HALF = 0.5 * Math.hypot(SIZE, SIZE)
  const len = p => { let d = 0; for (let i = 1; i < p.length; i++) d += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return d }
  function resample(pts) {
    const I = len(pts) / (N - 1), p = pts.map(q => q.slice()), out = [p[0]]
    let D = 0
    for (let i = 1; i < p.length; i++) {
      const d = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])
      if (d > 0 && D + d >= I) {
        const t = (I - D) / d, q = [p[i - 1][0] + t * (p[i][0] - p[i - 1][0]), p[i - 1][1] + t * (p[i][1] - p[i - 1][1])]
        out.push(q); p.splice(i, 0, q); D = 0
      } else D += d
    }
    while (out.length < N) out.push(p[p.length - 1])
    return out.slice(0, N)
  }
  function normalize(pts) {
    if (pts.length < 2 || len(pts) < 20) return null
    const p = resample(pts)
    const xs = p.map(q => q[0]), ys = p.map(q => q[1])
    const s = SIZE / Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 1)
    const cx = xs.reduce((a, b) => a + b, 0) / N, cy = ys.reduce((a, b) => a + b, 0) / N
    return p.map(([x, y]) => [Math.round((x - cx) * s * 10) / 10, Math.round((y - cy) * s * 10) / 10])
  }
  function distance(a, b) {
    let best = Infinity
    for (let deg = -15; deg <= 15; deg += 5) {
      const r = deg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r)
      let d = 0
      for (let i = 0; i < N; i++) { const x = a[i][0] * c - a[i][1] * s, y = a[i][0] * s + a[i][1] * c; d += Math.hypot(x - b[i][0], y - b[i][1]) }
      best = Math.min(best, d / N)
    }
    return best
  }
  function recognize(pts, candidates) {
    const g = normalize(pts); if (!g) return null
    let best = null
    for (const c of candidates) if (Array.isArray(c.mark) && c.mark.length === N) { const score = 1 - distance(g, c.mark) / HALF; if (!best || score > best.score) best = { c, score } }
    return best
  }
  const path = mark => mark ? 'M' + mark.map(([x, y]) => x + ' ' + y).join('L') : ''
  return { normalize, recognize, path }
})()

/* =====================================================================
   Gestures — plug-ins. A TRIGGER fires "present" (launch, shake, …).
   A CHOOSER picks one of several creations (scribble, …). Any creation
   that can show itself can be presented; cards are the first kind.
   ===================================================================== */
const Gestures = (() => {
  const triggers = new Map(), choosers = new Map()
  return {
    trigger(name, def) { triggers.set(name, def) },     // def: { label, arm(fire) → bool, disarm?() }
    chooser(name, def) { choosers.set(name, def) },     // def: { label, record(creation) → mark, choose(list) → creation|null }
    get: name => triggers.get(name), chooserOf: name => choosers.get(name), triggers, choosers,
  }
})()

// The creations this device opens with. A card you made first here (Make first, or ★ while editing) opens your cards
// made here, that one first. Otherwise your own domain's card opens, on its own, once it has been read and checked,
// wherever this page runs: it is the default, never one more choice. Else your cards made here; else the site's card.
function creations() {
  const def = store.get('bc.default', ''), mine = cards.filter(x => x.card?.n), me = meCard()
  const made = list => list.map(x => ({ id: x.id, title: x.card.n, mark: x.mark, show: () => showCard(x.card, handed(x.card)) }))
  const first = mine.find(x => x.id === def)
  if (first) return made([first, ...mine.filter(x => x !== first)])
  if (me) return [{ id: 'me', title: me.n, mark: null, show: () => showCard(me, handed(me)) }]
  if (mine.length) return made(mine)
  return owner ? [{ id: 'site', title: owner.n, mark: null, show: () => showCard(owner, handed(owner)) }] : []
}
async function present() {
  if (ed || life.signal.aborted) return   // never under an open editor (returning to the app, a shake), nor on a page the hive took away
  const list = creations(); if (!list.length) { listOn(); firstHowto(); return }   // no card to open: the Hyperdex is what there is
  if (list.length === 1) return list[0].show()
  const chosen = await (Gestures.chooserOf(store.get('bc.chooser', 'scribble')) || Gestures.chooserOf('scribble')).choose(list)
  if (life.signal.aborted) return
  if (chosen) chosen.show(); else listOn()
}
// The Hyperdex comes into view once you go to it from a card, or once there is no card to open; until then the
// page is the card's (the list stays unseen behind it, so it never shows first).
const listOn = () => document.documentElement.classList.add('dex-on')

/* ---------- overlays ---------- */
const open = id => $(id).classList.remove('hidden')
function closeView(el) {
  el.classList.add('hidden')
  if (el.id === 'scanView') stopScan()
  if (el.id === 'cardView') { if (ed) leaveEdit(); document.documentElement.classList.remove('card-open', 'card-up', 'card-away'); anim?.setCard(false) }
  if (el.id === 'pad') { document.documentElement.classList.remove('pad-open'); padDone?.(null) }
  if (el.id === 'manageView') managePull.reset()
  if (el.id === 'howtoView') howtoPull.reset()
  if (!document.documentElement.classList.contains('card-open')) listOn()   // whatever closes with no card open lands on the list
}
document.querySelectorAll('.overlay').forEach(o => o.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeView(o) }))
document.addEventListener('keydown', e => { if (e.key === 'Escape') { const top = [...document.querySelectorAll('.overlay:not(.hidden)')].filter(o => !chatOn() || o.id !== 'cardView').pop(); if (top) closeView(top); else if (chatOn()) toInfo() } }, sig)

/* ---------- the 3D card ---------- */
let anim = null, stage = null, animKey = '', animAspect = 0, shown = null, shownId = null, received = null
let asked = 0   // counts the cards asked for: one still on its way gives way to one asked for after it
const barHeight = () => $('#tabs').getBoundingClientRect().height   // Chat and Info stand over the card, never on it
function stageArea() {   // the area the card lives in: the page's stage layer (the window, less any docked hive panel) under the two tabs
  const r = $('#stageHost').getBoundingClientRect(), top = barHeight()
  return { w: r.width || document.documentElement.clientWidth, h: (r.height || innerHeight) - top, top }
}
function cardFrame() {
  const { w, h } = stageArea(), margin = Math.round(Math.min(32, Math.max(12, Math.min(w, h) * 0.04)))
  return { margin, aspect: (w - 2 * margin) / (h - 2 * margin) }
}
// A template's DEFAULT ELEMENTS: the lines a card made from it offers. Ours is the default set — the business
// card's own fields. While a card is edited, the ones it does not have yet are drawn faint where they belong.
const DEFAULT_ELEMENTS = { roles: ['t', 'b', 'r', 'o'], contact: ['w', 'e'] }
const SEEDED = { p: '+1 555 0100', l: 'example.com' }   // an added line starts as its sample so it has a place on the card
const PLACEHOLDER = { n: 'Your Name', t: 'Your title', b: 'What you make', r: 'Your role', o: 'Your company', w: 'yourwebsite.com', e: 'you@example.com', p: '+1 555 0100' }
function contentOf(c, opt = {}) {   // what the card draws, and which field each line comes from (for editing it in place)
  const g = !!opt.ghosts, def = (b, k) => g && DEFAULT_ELEMENTS[b].includes(k)
  const offered = [
    (c.w || def('contact', 'w')) && ['w', c.w ? shownUrl(c.w) : PLACEHOLDER.w, c.w ? safeHref(c.w) : null, !c.w],
    ...(c.l || []).map((x, i) => x && x.u ? ['l' + i, !x.t || bare(x.t) === bare(x.u) ? shownUrl(x.u) : x.t, safeHref(x.u), false] : null),   // a title that is only the address shows as the address
    (c.e || def('contact', 'e')) && ['e', c.e || PLACEHOLDER.e, c.e ? 'mailto:' + c.e : null, !c.e],
    c.p && ['p', c.p, telOf(c.p) ? 'tel:' + telOf(c.p) : null, false],
  ].filter(Boolean)
  // three ways to reach you: the card's own lines first, faint ones only in the room left, all in their usual order
  const real = offered.filter(l => !l[3]).slice(0, 3), kept = new Set([...real, ...offered.filter(l => l[3]).slice(0, 3 - real.length)])
  const lines = offered.filter(l => kept.has(l))
  const roles = [['t', c.t], ['b', c.b], ['r', c.r], ['o', c.o]].filter(x => x[1] || def('roles', x[0])).slice(0, 4)
  return { name: c.n || (g ? PLACEHOLDER.n : ''), roles: roles.map(x => x[1] || PLACEHOLDER[x[0]]), contact: lines.map(l => l[1]), links: lines.map(l => l[2]), layout: c.y || null,
    fields: { roles: roles.map(x => x[0]), contact: lines.map(l => l[0]) },
    ghost: g ? { name: !c.n, roles: roles.map((x, i) => x[1] ? -1 : i).filter(i => i >= 0), contact: lines.map((l, i) => l[3] ? i : -1).filter(i => i >= 0) } : null }
}
async function showCard(c, opts = {}) {   // opts.settle: show it at rest (coming from the list), no entrance; opts.from: where it slides in from
  if (openRow) { openRow = null; renderList() }
  if (!$('#manageView').classList.contains('hidden')) closeView($('#manageView'))   // the defaults land first; managing stays on
  for (const id of ['#howtoPop', '#howtoView']) if (!$(id).classList.contains('hidden')) closeView($(id))
  const fromChat = !opts.under && leaveChat()
  if (typeof window.startCardAnimation !== 'function') { showQr(c); return }
  shown = c; shownId = opts.received || ed ? null : idOf(c); received = opts.received ? c : null
  openedHere(); drawPlate()
  $('#keepBtn').classList.toggle('hidden', !received)
  const f = cardFrame(), mine = ++asked
  document.documentElement.classList.add('card-open'); $('#cardView').style.setProperty('--m', f.margin + 'px'); open('#cardView')
  if (fromChat) $('#cardView').focus({ preventScroll: true })   // on the card the arrows turn it; on a tab they would change the tab
  const fresh = await mountScene(c, f, opts)
  if (mine !== asked) return
  if ($('#cardView').classList.contains('hidden')) { anim?.setCard(false); return }   // it landed in the list while it was mounting
  anim?.setCard(true); placeIcons(f)
  if (opts.settle) { anim?.finish?.(); document.documentElement.classList.add('card-up'); requestAnimationFrame(() => anim?.finish?.()) }   // a fresh scene queues its entrance for the next frame
  else if (!fresh) anim?.play()   // a fresh scene plays its own intro
}
// The two icons sit in the openings the card's frame leaves at its top corners, measured in the card's own mm.
function placeIcons(f) {
  if (!anim?.cardMM) return
  const { w: vw, h: vh } = stageArea(), { w, h } = anim.cardMM
  const k = Math.min((vw - 2 * f.margin) / w, (vh - 2 * f.margin) / h)   // px per mm at rest
  const left = (vw - w * k) / 2, top = (vh - h * k) / 2, v = $('#cardView').style
  v.setProperty('--is', Math.round(Math.min(52, Math.max(28, anim.icon.size * k))) + 'px')
  v.setProperty('--ix', (left + anim.icon.c * k).toFixed(1) + 'px')
  v.setProperty('--iy', (top + anim.icon.c * k).toFixed(1) + 'px')
}
// One scene, built to the screen's exact proportions less one even margin. With the card
// hidden it is the page's living backdrop: black metal, creeping red light, drifting glows.
let mounting = null
const lookKey = c => themeKeyOf(c) + '|' + (artFor(c) ? ownerArtKey : '') + '|' + (ownerLogo === 'pbs' && isOwner(c))   // what a scene is built with, besides the words
const sceneKey = (c, f) => JSON.stringify(c) + '|' + f.aspect.toFixed(3) + '|' + lookKey(c)
let animLook = '', animW = 0
// The scene shows itself only once it has something to draw: the animation's start, or a moment after it is built.
const sceneLive = () => requestAnimationFrame(() => setTimeout(() => { if (!life.signal.aborted) document.documentElement.classList.add('scene-live') }, 120))
addEventListener('hypercomb-card', e => { if (e.detail?.type === 'hypercomb-card:start') document.documentElement.classList.add('scene-live') }, sig)
// The card is UP once it has landed: its entrance is done, or it was shown at rest. Only then do its icons come.
// An entrance starting takes them away again; the backdrop behind the list never brings them.
addEventListener('hypercomb-card', e => {
  const k = e.detail?.type, h = document.documentElement
  if (k === 'hypercomb-card:start') h.classList.remove('card-up')
  else if (k === 'hypercomb-card:slide') h.classList.toggle('card-away', e.detail.away)
  else if (k === 'hypercomb-card:done' && h.classList.contains('card-open')) h.classList.add('card-up')
}, sig)
// A tap while the card makes its entrance lands it at once (its icons, the way back to the list, wait for that).
$('#stageHost').addEventListener('pointerdown', () => { if (anim?.state === 'intro' && document.documentElement.classList.contains('card-open')) anim.finish() }, sig)
const dropStage = el => { el?.remove(); try { el?.renderer?.dispose(); el?.renderer?.forceContextLoss?.() } catch {} }   // a browser draws only so many scenes at once
async function mountScene(c, f = cardFrame(), { from = null, settle = false } = {}) {
  const key = sceneKey(c, f)
  if (key === animKey && (anim || mounting)) {   // already up, or on its way
    await mounting
    if (from && anim) { anim.faceUp(); await anim.slideTo(from.x, from.y) }   // the next group opens on the same person: they come in like anybody else
    return false
  }
  if (from && anim && !mounting && lookKey(c) === animLook && Math.abs(f.aspect / animAspect - 1) < 0.01) {   // the next card in the same dress: its words, on the scene that is up
    anim.setContent(contentOf(c)); anim.faceUp(); animKey = key; await anim.slideTo(from.x, from.y); return false
  }
  const last = from ? stage : null   // the world stays up behind until the next one can be drawn
  if (!last) dropStage(stage)
  anim = null
  const own = stage = document.createElement('three-d-stage')
  if (last) own.style.visibility = 'hidden'
  stage.setAttribute('background', (cssSafe(themeFor(c)?.stage) && themeFor(c).stage) || 'radial-gradient(ellipse 85% 75% at 50% 55%, #1a1a1c 0%, #0d0d0e 55%, #050505 100%)')
  $('#stageHost').append(stage); animKey = key; animLook = lookKey(c); animAspect = f.aspect; animW = stageArea().w
  const run = mounting = window.startCardAnimation(stage, contentOf(c), {
    signal: life.signal, pbs: ownerLogo === 'pbs' && isOwner(c), aspect: f.aspect, margin: f.margin, top: barHeight(), theme: themeFor(c), art: artFor(c),
    still: !!from && settle, slides, onSlide,
    onQR: () => showQr(shown || c), onLink: openLink,
  })
  try {
    const a = await run
    if (stage === own) { anim = a; document.documentElement.classList.remove('card-away'); if (from) a.slideTo(from.x, from.y); sceneLive() }   // a newer mount may have replaced this one meanwhile. The card aside was the last scene's; this one says where its own is
  } catch (err) { console.warn('card animation', err); if (stage === own) { dropStage(own); stage = null; anim = null; animKey = ''; closeView($('#cardView')); if (c?.n) showQr(c); else toast('This screen cannot draw the 3D card') } }
  finally { if (mounting === run) mounting = null; if (last) { own.style.visibility = ''; dropStage(last) } if (stage !== own) dropStage(own) }
  return true
}
$('#flipBtn').addEventListener('click', () => anim?.toggleSide())
$('#dexBtn').addEventListener('click', () => { if (!turning) toList() })
$('#keepBtn').addEventListener('click', () => {
  const entry = received && keep(received); if (!entry) return   // no room for it: the button stays
  received = null; shownId = entry.id; $('#keepBtn').classList.add('hidden')   // from here on it is a card like any other held
  openedHere(); drawPlate()
})
// The card is built to the screen's exact proportions less one even margin,
// so a resize or a turn of the phone rebuilds it.
let resizeTimer = 0
addEventListener('resize', resized, sig)
function resized() {
  clearTimeout(resizeTimer)
  resizeTimer = setTimeout(function again() {
    if (chatOn()) return   // once the chat is left (toInfo): it may only be the keyboard
    if (morph || pd || turning || mounting) { resizeTimer = setTimeout(again, 200); return }   // never rebuild the card mid-morph, nor while its scene is still being built; once it has landed
    if (!anim) return
    if (Math.abs(cardFrame().aspect / animAspect - 1) < 0.01 || (ed && Math.abs(stageArea().w - animW) < 1)) {   // the same shape, or the keyboard under an edit (only the height changed): the scene stays
      anim.refit(cardFrame().margin); if (ed) layoutEditor(); return
    }
    const cardOpen = !$('#cardView').classList.contains('hidden')
    animKey = ''
    if (cardOpen && shown) showCard(shown, { received: !!received, settle: true }).then(() => { if (ed) enterEditing() })
    else if (shown || myCard()) mountScene(shown || myCard()).then(() => anim?.setCard(false))
  }, 200)
}
const installed = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches
// Links open inside the app: installed, leaving the app's address makes Android show the
// site in an in-app tab with a way back to the card; in a browser, a new tab.
// When the page itself sends the participant out (a call, a link, a share, a contact file), coming back is not the
// phone gesture: the installed app's resume trigger leaves the screen as it was.
let leftAt = -1e9
const leaving = () => { leftAt = performance.now() }
const shareOut = d => { leaving(); return navigator.share(d) }
function openLink(url) {
  leaving()
  if (/^(mailto|tel):/.test(url) || (installed && !embedded)) location.href = url
  else window.open(url, '_blank', 'noopener')
}
function showQr(c) {
  if (!c || !c.n) { toast('Make your card first'); editMine(); return }
  showCode(c.n, cardLink(c))
}
function showCode(title, url) { $('#qrName').textContent = title; $('#bigQr').innerHTML = QR.svg(url); open('#qrView') }

/* ---------- trigger: launch (the phone gesture opens the app) ---------- */
let launch = () => {}
Gestures.trigger('launch', {
  label: 'Opening the app',
  arm(fire) {
    // The card is the front door: a load plays your card's entrance, and the Hyperdex only preloads behind it, unseen,
    // until you go to it (jwize, 2026-10-11: the Hyperdex showing first is the glitch; "It should only preload and
    // then upon click load"). A card carried in a link is the one that opens.
    launch = () => { const c = parseLink(location.hash || entryHash()); if (c) showCard(c, handed(c, { received: true })); else youReady().then(fire) }
    // installed, the phone gesture usually resumes the app rather than reloading it
    let wentOut = false
    document.addEventListener('visibilitychange', () => {
      if (!installed || embedded) return
      if (document.visibilityState === 'hidden') { wentOut = performance.now() - leftAt < 3000; return }
      if (wentOut) { wentOut = false; return }   // back from somewhere this page sent you
      if (chatBusy()) return
      fire()
    }, sig)
    return true
  },
})

/* ---------- trigger: shake ---------- */
Gestures.trigger('shake', {
  label: 'Shake',
  arm(fire) {
    let last = null, hits = []
    this.handler = e => {
      const a = e.accelerationIncludingGravity; if (!a || a.x == null) return
      if (last) {
        const delta = Math.abs(a.x - last.x) + Math.abs(a.y - last.y) + Math.abs(a.z - last.z), now = Date.now()
        if (delta > 25) { hits = hits.filter(t => now - t < 800); hits.push(now); if (hits.length >= 3) { hits = []; if ($('#pad').classList.contains('hidden')) fire() } }
      }
      last = { x: a.x, y: a.y, z: a.z }
    }
    addEventListener('devicemotion', this.handler, sig)
    return true
  },
  disarm() { removeEventListener('devicemotion', this.handler) },
})

/* ---------- chooser: scribble ---------- */
let padDone = null
function scribblePad(hint, picks) {
  return new Promise(resolve => {
    const pad = $('#pad'), cv = $('#padCanvas'), g = cv.getContext('2d'), dpr = devicePixelRatio || 1
    document.documentElement.classList.add('pad-open'); open('#pad')
    const pr = pad.getBoundingClientRect(); cv.width = pr.width * dpr; cv.height = pr.height * dpr; g.scale(dpr, dpr)
    g.lineWidth = 2.5; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#f6c453'; const accent = getComputedStyle(chromeEl).getPropertyValue('--gold-hi').trim(); if (accent) g.strokeStyle = accent   // the theme's accent, and nothing that glows
    $('#padHint').textContent = hint; $('#padHint').style.opacity = 1
    $('#padPick').innerHTML = (picks || []).map((p, i) => `<button data-pick="${i}">${esc(p.title)}</button>`).join('')
    let pts = [], down = false, idle = 0
    const finish = v => { padDone = null; cv.onpointerdown = cv.onpointermove = cv.onpointerup = null; closeView(pad); resolve(v) }
    padDone = v => { clearTimeout(idle); padDone = null; resolve(v) }
    $('#padPick').onclick = e => { const b = e.target.closest('[data-pick]'); if (b) finish({ pick: picks[+b.dataset.pick] }) }
    const at = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top] }
    cv.onpointerdown = e => { down = true; clearTimeout(idle); try { cv.setPointerCapture(e.pointerId) } catch {} const [x, y] = at(e); pts.push([x, y]); g.beginPath(); g.moveTo(x, y); $('#padHint').style.opacity = 0 }
    cv.onpointermove = e => { if (!down) return; const [x, y] = at(e); pts.push([x, y]); g.lineTo(x, y); g.stroke() }
    cv.onpointerup = () => { down = false; idle = setTimeout(() => finish({ points: pts }), 650) }   // a pause ends the scribble
  })
}
Gestures.chooser('scribble', {
  label: 'Scribble',
  async record(creation) {
    const r = await scribblePad(`Draw the mark for ${creation.title}`)
    return r && r.points ? Scribble.normalize(r.points) : null
  },
  async choose(list) {
    const r = await scribblePad("Draw a card's mark", list)
    if (!r) return null
    if (r.pick) return r.pick
    const best = Scribble.recognize(r.points, list)
    if (best && best.score > 0.78) return best.c
    toast(list.some(x => x.mark) ? "Didn't recognise that — tap a card below" : 'No marks yet — tap a card below')
    return this.choose(list)
  },
})

/* ---------- the entrance: when a card is handed over ---------- */
// The card's entrance plays when a card starts: tapped in the Hyperdex (the list only preloads it; a tap is
// what opens it, jwize 2026-10-11), shown with the gesture, or received by scan or link. Coming back to a card
// (from editing, a contact's sheet) shows it at rest. A viewer can choose "every time"
// or "never" (the ⋯ menu while editing); a link can choose for its own visit (?entrance=starts|always|never),
// over the viewer's choice. A phone set to reduce motion never plays it.
const ENTRANCE = { starts: ['Starts', 'The entrance plays when a card starts: tapped in your Hyperdex, shown with the gesture, or received'], always: ['Always', 'The entrance always plays'], never: ['Never', 'The entrance never plays'] }
const entranceWord = v => { v = String(v ?? '').toLowerCase(); v = v === 'handover' ? 'starts' : v; return Object.hasOwn(ENTRANCE, v) ? v : null }   // 'handover' was its first name
const entranceFlag = entranceWord(new URLSearchParams(location.search).get('entrance'))
const entranceSetting = () => entranceWord(store.get('bc.entrance', 'starts')) || 'starts'
// A card can carry its own flag here (its row's Entrance): every time, or never, over the default.
const ENTRANCE_FOR = { '': 'Default', always: 'Always', never: 'Never' }
const cardEntrance = c => { const v = (store.get('bc.entranceFor', {}) || {})[cardKey(c)]; return v === 'always' || v === 'never' ? v : '' }
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const entranceMode = c => reducedMotion() ? 'never' : entranceFlag || (c && cardEntrance(c)) || entranceSetting()
const entrance = (handover, c) => { const m = entranceMode(c); return m === 'always' || (m === 'starts' && handover) }
const handed = (c, opts = {}) => ({ ...opts, settle: !entrance(true, c) })     // a card handed over
const browsed = (c, opts = {}) => ({ ...opts, settle: !entrance(false, c) })   // a card you came back to
const entranceSaid = said => reducedMotion() ? 'Saved. This phone reduces motion, so the entrance never plays here' : entranceFlag ? 'Saved. On this visit the link decides' : said

/* ---------- arm the triggers ---------- */
Gestures.get('launch').arm(present)
let shakeOn = false
function armShake() { shakeOn = Gestures.get('shake').arm(present) }
async function turnOnShake() {
  if (shakeOn) { toast('Shake is on'); return }
  try {
    if (typeof DeviceMotionEvent === 'undefined') { toast('This device has no motion sensor'); return }
    if (typeof DeviceMotionEvent.requestPermission === 'function' && await DeviceMotionEvent.requestPermission() !== 'granted') { toast('Motion access was declined'); return }
    armShake(); store.set('bc.shake', true); toast('Shake to show your card')
  } catch { toast('Motion access needs a tap first') }
}
// Android needs no permission prompt, so shake stays on once turned on.
if (store.get('bc.shake', false) === true && typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission !== 'function') armShake()

/* ---------- show and share ---------- */
// The card behind the list: the one that opens first (the card made first here, or your domain's), else the card you
// made last, else the site's.
const myCard = () => cards.find(x => x.id === store.get('bc.default', '') && x.card?.n)?.card || meCard() || (current()?.card?.n ? current().card : owner)
// What you share (Show code, Share): your own domain's root whenever you have one, named by its card once that is
// read and checked, else by its host. Else the card you made last, else the site's. Make first only chooses what opens.
function myShare() {
  const me = meEntry()
  if (me) return { title: meCard()?.n || hostOf(me.address), url: me.address }
  const c = current()?.card?.n ? current().card : owner
  return c?.n ? { title: c.n, url: cardLink(c) } : null
}
$('#showQrBtn').addEventListener('click', () => { const s = myShare(); if (!s) { showQr(null); return } showCode(s.title, s.url) })
$('#shareBtn').addEventListener('click', async () => {
  const s = myShare(); if (!s) { toast('Make your card first'); return }
  try { if (navigator.share) await shareOut(s); else { await navigator.clipboard.writeText(s.url); toast('Link copied') } } catch {}
})
function vcard(c) {
  const e = s => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1')
  const parts = c.n.trim().split(/\s+/), last = parts.length > 1 ? parts.pop() : '', first = parts.join(' ')
  return ['BEGIN:VCARD', 'VERSION:3.0', `FN:${e(c.n)}`, `N:${e(last)};${e(first)};;;`, c.o && `ORG:${e(c.o)}`, c.t && `TITLE:${e(c.t)}`,
    c.p && `TEL;TYPE=CELL:${e(c.p)}`, c.e && `EMAIL:${e(c.e)}`, c.w && `URL:${e(href(c.w))}`, c.a && `ADR:;;;${e(c.a)};;;`,
    ...(c.l || []).filter(x => x.u).map(x => `URL:${e(href(x.u))}`), 'END:VCARD'].filter(Boolean).join('\r\n')
}
function downloadVcf(c) {
  leaving(); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([vcard(c)], { type: 'text/vcard' }))
  a.download = (c.n || 'contact').replace(/[^\w -]/g, '') + '.vcf'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

/* ---------- scan ---------- */
let camera = null, scanning = false
async function startScan() {
  open('#scanView'); $('#pasteLink').value = ''
  if (!('BarcodeDetector' in window) || !navigator.mediaDevices?.getUserMedia) {
    $('#scanMsg').textContent = 'Use your camera app to scan their code — it opens their card here. Or paste their link below.'; $('#video').classList.add('hidden'); return
  }
  $('#video').classList.remove('hidden')
  try {
    camera = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
    const v = $('#video'); v.srcObject = camera; await v.play()
    const det = new BarcodeDetector({ formats: ['qr_code'] }); scanning = true
    const tick = async () => {
      if (!scanning) return
      try { const [code] = await det.detect(v); if (code) { const c = parseLink(code.rawValue); if (c) { closeView($('#scanView')); showCard(c, handed(c, { received: true })); return } const a = addressOf(code.rawValue); if (a) { closeView($('#scanView')); keepAddress(a); return } $('#scanMsg').textContent = "That code isn't a card" } } catch {}
      requestAnimationFrame(tick)
    }
    tick()
  } catch { $('#scanMsg').textContent = 'Camera not available — paste their link below.' }
}
function stopScan() { scanning = false; camera?.getTracks().forEach(t => t.stop()); camera = null }
$('#scanBtn').addEventListener('click', startScan)
$('#pasteGo').addEventListener('click', () => { const c = parseLink($('#pasteLink').value); if (!c) { const a = addressOf($('#pasteLink').value); if (a) { closeView($('#scanView')); keepAddress(a) } else toast("That link isn't a card"); return } closeView($('#scanView')); showCard(c, handed(c, { received: true })) })
addEventListener('hashchange', () => { const c = parseLink(location.hash); if (c) { if (ed) leaveEdit(); showCard(c, handed(c, { received: true })) } }, sig)

/* ---------- Hyperdex ---------- */
// A card's own address, as scanned or pasted: a published door's root (https, or plain http on this machine).
const addressOf = text => {
  try {
    const raw = String(text || '').trim(), u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : 'https://' + raw)
    const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname)
    if (u.username || u.password || u.pathname !== '/' || (!local && !u.hostname.includes('.'))) return null
    return u.protocol === 'https:' || (u.protocol === 'http:' && local) ? u.origin + '/' : null
  } catch { return null }
}
const sha256 = async text => globalThis.crypto?.subtle ? [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map(b => b.toString(16).padStart(2, '0')).join('') : null   // no hashing off a secure page: nothing is taken on trust
async function versionAt(h) {   // the card at a head, its bytes kept by their signature
  const got = await readCard(h.head, h.host), v = got && { sig: h.head, data: got.dataSig, at: toDay(Date.now()), publishedAt: Number(h.publishedAt) || 0 }
  if (v) seenAtHead.add(v)   // read from its head just now
  return v
}
async function readCard(head, host) {   // the card at one head, checked and kept; null when it cannot be (too big, wrong bytes, storage full)
  const got = await reader()?.card?.(head, host)?.catch?.(() => null)
  if (!got || typeof got.text !== 'string' || got.text.length > 65536 || await sha256(got.text) !== got.dataSig) return null
  if (sigs[got.dataSig] !== got.text && !life.signal.aborted) { const next = { ...sigs, [got.dataSig]: got.text }; if (!store.set('bc.sigs', next)) return null; sigs = next }   // a page the hive took away writes nothing from its own old copy
  return got
}
const reading = new Set()
async function keepAddress(address, opts) {   // what became of it, as a sentence; '' where the card that opened says it
  if (reading.has(address)) return 'I am reading that card already.'
  reading.add(address)
  try { return await keepAddressNow(address, opts) } finally { reading.delete(address) }
}
async function keepAddressNow(address, { me = false, quiet = false } = {}) {   // me: this address is yours, kept and marked as you; quiet: the chat asked, and says how it went itself
  const say = text => { if (!quiet) toast(text); return text.endsWith('.') ? text : text + '.' }
  const have = hyperdex.find(x => x.address === address)
  if (have && me) { markMe(have); renderList(); return say('Your domain is first in your list') }   // held already: only marked
  if (have?.versions.length) { toast('Already in your Hyperdex'); showCard(have.card, handed(have.card)); return '' }
  if (have) return say('Already in your Hyperdex')
  if (hyperdex.length >= MAX_HELD) return say('Your Hyperdex is full here')
  const r = reader()
  if (!r?.head) {   // not in the hive: kept by its address, and your hive reads it
    if (me) return say("This site can't keep your domain")   // a mark that could not be read here, or kept past this visit
    const entry = { id: nextId('d', hyperdex), address, versions: [], met: '' }; entry.card = heldCard(entry)
    hyperdex.unshift(entry); saveDex(); renderList(); return say('Kept by its address. Your hive reads it.')
  }
  if (!keeps('bc.hyperdex')) return say("This page can't keep cards here")
  if (!globalThis.crypto?.subtle) return say('Cards can be checked only on a secure (https) page')
  if (!quiet) toast('Reading the card…')
  const h = await r.head(address).catch(() => ({ error: 'unreachable' }))
  if (life.signal.aborted) return ''   // the hive took the page away meanwhile: it keeps, says and shows nothing more
  if ('error' in h) return say(h.error === 'unreachable' ? "That address can't be reached right now" : "That address isn't a card")
  const v = await versionAt(h), card = v && cardOfSig(v.data)
  if (life.signal.aborted) return ''
  if (!card) return say("That address isn't a card")
  const now = hyperdex.find(x => x.address === address)
  if (now) { if (me) { markMe(now); renderList() } return say('Already in your Hyperdex') }   // kept meanwhile
  const entry = { id: nextId('d', hyperdex), met: '', address, pubkey: h.pubkey, lineage: h.lineage, versions: [v] }   // beside any copy of a card with the same name: a name proves nothing
  entry.card = heldCard(entry); hyperdex.unshift(entry); if (me) markMe(entry)
  saveDex(); renderList()
  const said = me ? 'Your domain is first in your list' : 'Added to your Hyperdex'
  if (ed || chatBusy()) return say(said)   // something else is open by now: it is said, and the card waits in the list
  toast(said); showCard(entry.card, handed(entry.card)); return ''   // over the card, whoever asked: the chat is gone from sight by then
}
// YOUR DOMAIN: the address you run, typed or pasted, kept like any held address and marked as you. Offered only where
// the mark lasts and the address can be read: this browser keeps the Hyperdex, and a reader is here.
const canMarkMe = () => keeps('bc.hyperdex') && !!reader()?.head
function addMe() {
  const v = prompt('Your domain: the address you run, such as yourname.com'); if (v == null || !v.trim()) return
  const a = addressOf(v); if (!a) { toast("That isn't a domain's address"); return }
  keepAddress(a, { me: true })
}
function keep(c) {   // a card received as a link is kept as that copy, whatever else is held under the same name
  const i = hyperdex.findIndex(r => !r.address && cardKey(r.card) === cardKey(c)); let entry
  if (i < 0 && hyperdex.length >= MAX_HELD) { toast('Your Hyperdex is full here'); return null }
  if (i >= 0) { entry = hyperdex[i]; entry.card = c }
  else { entry = { id: nextId('d', hyperdex), card: c, met: '' }; hyperdex.unshift(entry) }
  saveDex(); if (/#c(ard)?=/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search)
  renderList(); toast(i >= 0 ? 'Card updated' : 'Added to your Hyperdex')
  return entry
}
// THE LIST: you first, as your own domain's front door (wherever this page runs), then this device's own cards
// (the default first), then the site's card, then everyone held in the Hyperdex. Until you name your domain, a
// quiet row asks for it; until you have a card of your own, a row makes one. (Offerings follow people, later.)
// On your own domain the site and you are one row: the site's address is known when its card was read from it,
// and a site carrying exactly the card your domain carries is the same card. Either way only once your card has been
// read and checked: until then the site's own card keeps its row.
const siteIsMe = me => !!me && !!owner && !!meCard() && ((selfRead && selfAddress() === me.address) || JSON.stringify(me.card) === JSON.stringify(owner))
let rows = []
function rowsOf() {
  const out = [], seen = new Set(), add = (kind, id, c) => { if (!c?.n) return; const k = cardKey(c); if (seen.has(k)) return; seen.add(k); out.push({ kind, id, card: c }) }
  const me = meEntry(), def = store.get('bc.default', ''), first = cards.find(x => x.id === def)
  const meKey = me?.versions.length ? cardKey(me.card) : ''   // a kept copy of the card your row shows is that row (your cards made here still show)
  if (me) out.push({ kind: 'dex', id: me.id, card: me.card })   // its front door's card, or its address while unread
  for (const x of first ? [first, ...cards.filter(y => y !== first)] : cards) if (x.card?.n) { seen.add(cardKey(x.card)); out.push({ kind: 'mine', id: x.id, card: x.card }) }   // each card made here, whatever name it shares with another
  if (owner && !siteIsMe(me)) add('site', 'site', owner)
  for (const r of hyperdex) if (r !== me && (r.address || (r.card?.n && !seen.has(cardKey(r.card)) && cardKey(r.card) !== meKey))) out.push({ kind: 'dex', id: r.id, card: r.card })   // each held entry is its own row
  const d = ringOf('new'); if (d) out.splice(me ? 1 : 0, 0, { kind: 'draft', id: 'new', card: d.card })   // a new card being made, under you
  return out
}
const isWaiting = r => (r.kind === 'draft' || r.kind === 'mine') && !!ringOf(r.id)   // an edit not yet kept waits on this row
const rowKey = r => r.kind === 'dex' || r.kind === 'mine' ? r.kind + ':' + r.id : r.kind   // by its id: two cards made here may share a name
const heldOf = r => r.kind === 'dex' ? hyperdex.find(x => x.id === r.id) : null
const subOf = r => { const x = heldOf(r); if (x?.address && !x.versions.length) return 'Not read yet'; return r.card.t || r.card.o || (r.kind === 'draft' ? '' : r.card.e || r.card.p) || '' }   // the row's second line
// What had focus in the list, so a redraw can give it back (or, on a row just opened, its first option).
function listFocus() {
  const f = document.activeElement; if (!f || !$('#list').contains(f)) return null
  const st = f.closest('[data-setting]'); if (st) return { k: 'setting:' + st.dataset.setting, part: '' }
  const el = f.closest('[data-row]'), r = el && rows[+el.dataset.row]; if (!r) return null
  return { k: rowKey(r), part: f.dataset.opt ? `[data-opt="${f.dataset.opt}"]` : ['[data-call]', '[data-edit]', '[data-more]'].find(x => f.matches(x)) || '' }
}
function renderList() {
  if (life.signal.aborted) return
  const q = $('#search').value.trim().toLowerCase(), had = listFocus()
  rows = rowsOf()
  const metOf = r => r.kind === 'dex' ? hyperdex.find(x => x.id === r.id)?.met || '' : ''
  const hit = r => !q || [r.card.n, r.card.o, r.card.t, metOf(r)].join(' ').toLowerCase().includes(q)
  const more = `<button class="more" data-more aria-label="More">⋯</button>`
  const edit = `<button class="act" data-edit aria-label="Edit this card"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg></button>`
  const call = c => telOf(c.p) ? `<button class="call" data-call aria-label="Call ${esc(c.n)}">${ICON.phone}</button>` : '<span class="slot"></span>'
  const isOpen = k => openRow === k ? ' open' : ''
  const group = groupOn(), of = group && new Set(group.of)   // with a group active the list is its people, in the order a swipe goes; a search still finds everyone
  if (of && !q) { const at = [...of]; rows.sort((a, b) => at.indexOf(a.id) - at.indexOf(b.id)) }
  const shown = r => r.kind === 'draft' || isWaiting(r) || openRow === rowKey(r) || (hit(r) && (!of || q || of.has(r.id)))   // the row you are working on stays, whatever the search
  const you = r => heldOf(r)?.me ? '<em class="ed">You</em>' + (subOf(r) || offers.has(r.id) ? ' · ' : '') : ''
  $('#list').innerHTML = (managing ? SETTINGS.map(settingRow).join('') : '')
    + (of && !q ? `<button class="list-group" data-group>${esc(group.name)}<small>${countOf(peopleOf(group).length)}</small></button>` : '')
    + (!q && !of && !meEntry() && canMarkMe() ? `<div class="mini me-add" data-me-add role="button" tabindex="0"><span class="slot">${ICON.me}</span><div class="who"><b>Your domain</b><small>Add your own address, to be first here</small></div></div>` : '')
    + rows.map((r, i) => shown(r) ? `<div class="mini${isOpen(rowKey(r))}${isWaiting(r) ? ' waiting' : ''}" data-row="${i}" role="button" tabindex="0">${call(r.card)}<div class="who"><b>${esc(r.card.n || 'Your new card')}</b>
      <small>${you(r)}${isWaiting(r) ? '<em class="ed">Editing</em>' + (subOf(r) ? ' · ' : '') : offers.has(r.id) && r.kind === 'dex' ? '<em class="up">Update</em>' + (subOf(r) ? ' · ' : '') : ''}${esc(subOf(r))}</small></div>${r.kind === 'dex' ? more : r.kind === 'mine' ? edit : ''}${openRow === rowKey(r) ? rowOptions(r) : ''}</div>` : '').join('')
    + (of && !q ? `<button class="list-group quiet" data-everyone>Show everyone</button>` : '')
    + (!q && !of && !cards.some(x => x.card?.n) && !ringOf('new') ? `<div class="mini create" data-create role="button" tabindex="0"><b>+ Create your own card</b></div>` : '')
    + (q && !rows.some(shown) ? `<div class="empty">Nobody matches that.</div>` : '')
    + (!q && !of && HOWTO.sections.length ? `<div class="mini howto-row" data-howto-open role="button" tabindex="0"><span class="slot">${HOWTO_ICON.people}</span><div class="who"><b>How it works</b><small>The Hyperdex, for the first time</small></div></div>` : '')
  if (had) {
    const el = had.k.startsWith('setting:') ? $(`#list [data-setting="${had.k.slice(8)}"]`) : [...$('#list').querySelectorAll('[data-row]')].find(x => rowKey(rows[+x.dataset.row]) === had.k)
    ;(el && ((had.part && el.querySelector(had.part)) || (openRow === had.k && el.querySelector('.opts button')) || el))?.focus({ preventScroll: true })
  }
  const pending = hyperdex.filter(r => !r.met && !r.me && (!of || of.has(r.id))).length   // you never need a note on where you met
  $('#followBanner').classList.toggle('hidden', !pending)
  $('#followBanner').textContent = pending ? `${pending} ${pending === 1 ? 'card needs' : 'cards need'} a note on where you met.` : ''
}
$('#search').addEventListener('input', renderList)
// A ROW HELD (or its ⋯, or any row while managing) opens into a larger rectangle with its options: a call, its
// entrance flag, and what the page already does for that kind of row. A tap anywhere else, or on the row, closes it.
const svgIcon = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`
const ICON = {
  phone: svgIcon('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z"/>'),
  entrance: svgIcon('<path d="M7 5l12 7-12 7z"/>'),
  shake: svgIcon('<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M3 8v8M21 8v8"/>'),
  edit: svgIcon('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'),
  first: svgIcon('<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>'),
  details: svgIcon('<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>'),
  vcf: svgIcon('<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6"/>'),
  pass: svgIcon('<path d="M12 3v12M7 8l5-5 5 5M5 14v6h14v-6"/>'),
  upgrade: svgIcon('<path d="M12 19V5M5 12l7-7 7 7"/>'),
  skip: svgIcon('<path d="M5 5l9 7-9 7zM19 5v14"/>'),
  remove: svgIcon('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
  me: svgIcon('<path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-6h4v6"/>'),   // your own domain: home
}
let openRow = null, rowOpenedAt = 0   // the open row: a card's key, or 'setting:<key>'; and when a press last opened one
function rowOptions(r) {
  const c = r.card, o = []
  if (r.kind === 'draft') return `<div class="opts"><button data-opt="edit">${ICON.edit}<span>Continue editing</span></button></div>`
  if (isWaiting(r)) o.push(['edit', 'Continue editing', 'edit'])
  if (telOf(c.p)) o.push(['call', 'Call', 'phone'])
  o.push(['entrance', 'Entrance: ' + ENTRANCE_FOR[cardEntrance(c)], 'entrance'])
  if (r.kind === 'mine') o.push(...(isWaiting(r) ? [] : [['edit', 'Edit', 'edit']]), ['first', store.get('bc.default', '') === r.id ? 'First here' : 'Make first', 'first'])
  const held = heldOf(r)
  if (r.kind === 'dex' && offers.has(r.id)) o.unshift(['upgrade', offers.get(r.id).newPublisher ? 'Upgrade (new publisher)' : 'Upgrade', 'upgrade'], ['skip', 'Skip', 'skip'])
  if (r.kind === 'dex') o.push(['details', 'Details', 'details'], ...(held?.address && !held.versions.length ? [] : [['vcf', 'Save to contacts', 'vcf']]), ['pass', 'Pass it on', 'pass'],
    ...(held?.address && (held.me || canMarkMe()) ? [['me', held.me ? 'Not me' : 'This is me', 'me']] : []), ['remove', 'Remove', 'remove'])
  return `<div class="opts">${o.map(([k, label, icon]) => `<button data-opt="${k}">${ICON[icon]}<span>${esc(label)}</span></button>`).join('')}</div>`
}
function toggleRow(k) { openRow = openRow === k ? null : k; renderList(); if (openRow) { rowOpenedAt = performance.now(); $('#list .mini.open')?.scrollIntoView?.({ block: 'nearest' }) } }   // its options run down the row, one to a line: all of them in view
// Back to the card: the row grows into it, and an edit that was waiting carries on where it stopped.
function continueEdit(r) {
  if (morph) return
  const entry = r.kind === 'draft' ? null : cards.find(y => y.id === r.id) || null
  if (r.kind !== 'draft' && !entry) return
  const el = $(`#list [data-row="${rows.indexOf(r)}"]`), shownAs = ringOf(r.id)?.card || r.card
  openRow = null
  if (!el) { startEdit(entry).then(renderList); return }
  morphStart(shownAs, el); morphAt(1)
  animateMorph(1, 0, 380, async () => {
    await startEdit(entry); renderList()
    $('main').classList.remove('peek'); $('.dock').classList.remove('peek')
    const g = $('#ghost'); g.classList.add('fade'); setTimeout(() => { if (!life.signal.aborted) morphEnd() }, 300)
  })
}
// The editor's ⋯ → Card options: the card shrinks into its own row, open on its options; the edit waits in the ring.
function toCardOptions() {
  if (!ed) return
  const e = ed.entry, draft = clone(ed.card); saveRing()
  leaveEdit()
  openRow = e.isNew ? 'draft' : 'mine:' + e.id
  renderList()
  const r = rows.find(x => rowKey(x) === openRow), el = r && $(`#list [data-row="${rows.indexOf(r)}"]`)
  el?.scrollIntoView({ block: 'nearest' })   // where the card lands, in view; the rest of the list stays where you left it
  morphStart(draft, el); morphAt(0); animateMorph(0, 1, 460, () => landInList(e.card))
}
const callCard = c => { const t = telOf(c.p); if (t) openLink('tel:' + t) }
const passOn = async (c, url = cardLink(c)) => { try { if (navigator.share) await shareOut({ title: c.n, url }); else { await navigator.clipboard.writeText(url); toast('Link copied') } } catch {} }
async function rowOption(r, k) {
  const c = r.card
  if (k === 'call') callCard(c)
  else if (k === 'entrance') {   // default → every time → never → default
    const map = { ...(store.get('bc.entranceFor', {}) || {}) }, now = cardEntrance(c), next = now === '' ? 'always' : now === 'always' ? 'never' : ''
    if (next) map[cardKey(c)] = next; else delete map[cardKey(c)]
    store.set('bc.entranceFor', map); renderList()
    toast(entranceSaid(next ? `${c.n.split(' ')[0]}'s card: entrance ${ENTRANCE_FOR[next]}` : `${c.n.split(' ')[0]}'s card follows the default`))
  }
  else if (k === 'edit') continueEdit(r)
  else if (k === 'first') { store.set('bc.default', store.get('bc.default', '') === r.id ? '' : r.id); renderList() }
  else if (k === 'details') { openRow = null; renderList(); openContact(r.id) }
  else if (k === 'vcf') downloadVcf(c)
  else if (k === 'pass') await passOn(c, heldOf(r)?.address || cardLink(c))   // a held card is passed on by its address
  else if (k === 'me') {   // this address is you (the mark moves here), or not; the entry stays either way
    const x = heldOf(r); if (!x?.address) return
    const on = !x.me; markMe(on ? x : null); openRow = null; renderList()
    toast(on ? 'This is you now: first in your list' : 'Not you. It stays in your Hyperdex')
  }
  else if (k === 'remove') { openRow = null; removeHeld(r.id); toast('Removed') }
  else if (k === 'upgrade' || k === 'skip') {   // the newer head: made current, or kept as the next entry under the current one
    const x = heldOf(r), h = offers.get(r.id); if (!x || !h) return
    offers.delete(r.id); renderList()
    const v = await versionAt(h); if (!hyperdex.includes(x)) return
    if (!v) { offers.set(r.id, h); renderList(); toast("The newer card can't be read right now"); return }
    if (k === 'upgrade') { x.versions = [v, ...x.versions.filter(y => y.sig !== v.sig)]; Object.assign(x, { pubkey: h.pubkey, lineage: h.lineage }); x.card = heldCard(x) }
    else if (!x.versions.some(y => y.sig === v.sig)) x.versions.splice(1, 0, v)
    saveDex(); renderList(); toast(k === 'upgrade' ? 'Updated to the newer card' : "Skipped. It stays in the card's versions")
  }
}

/* ---------- MANAGE: the defaults, and changing any row ---------- */
// The defaults are what exists to set, nothing more: the card entrance and shake. They show full screen first;
// pulled up, they collapse into the list's first rows, and the list stays in manage mode (a tap opens any row
// to change it) until the manage icon is toggled off.
const SETTINGS = [
  { key: 'entrance', label: 'Card entrance', choices: () => Object.keys(ENTRANCE).map(k => [k, ENTRANCE[k][0]]), now: () => entranceSetting(),
    set: k => { store.set('bc.entrance', k); toast(entranceSaid(ENTRANCE[k][1])) } },
  { key: 'shake', label: 'Shake to show your card', choices: () => [['on', 'On'], ['off', 'Off']], now: () => shakeOn ? 'on' : 'off',
    set: async k => { if (k === 'on') await turnOnShake(); else if (shakeOn) { Gestures.get('shake').disarm?.(); shakeOn = false; store.set('bc.shake', false); toast('Shake is off') } } },
]
const settingLabel = st => st.choices().find(([k]) => k === st.now())?.[1] || ''
const settingRow = st => `<div class="mini setting" data-setting="${st.key}" role="button" tabindex="0" aria-label="${esc(st.label)}: ${esc(settingLabel(st))}"><span class="slot">${ICON[st.key]}</span><div class="who"><b>${esc(st.label)}</b></div><span class="val">${esc(settingLabel(st))}</span></div>`
let managing = false
function renderManageSheet() {
  const had = document.activeElement?.closest?.('#manageSheet [data-setting]')?.dataset.setting
  $('#manageSheet').innerHTML = `<h2>Defaults</h2>` + SETTINGS.map(settingRow).join('')
  if (had) $(`#manageSheet [data-setting="${had}"]`)?.focus({ preventScroll: true })
}
function setManaging(on) {
  managing = on; openRow = null
  $('#manageBtn').setAttribute('aria-pressed', String(on)); document.documentElement.classList.toggle('managing', on)
  if (on) { renderList(); scroller().scrollTop = 0; renderManageSheet(); open('#manageView') }
  else { closeView($('#manageView')); renderList() }
}
async function chooseSetting(key, choice) {
  const st = SETTINGS.find(x => x.key === key); if (!st?.choices().some(([k]) => k === choice)) return
  await st.set(choice); renderManageSheet(); renderList()
}
function cycleSetting(key) {   // the next state, at once
  const st = SETTINGS.find(x => x.key === key); if (!st) return
  const ks = st.choices().map(([k]) => k); return chooseSetting(key, ks[(ks.indexOf(st.now()) + 1) % ks.length])
}
$('#manageBtn').addEventListener('click', () => setManaging(!managing), sig)
$('#manageSheet').addEventListener('click', e => { const st = e.target.closest('[data-setting]'); if (st) cycleSetting(st.dataset.setting) }, sig)
$('#manageSheet').addEventListener('keydown', e => { if (e.key !== 'Enter' && e.key !== ' ') return; const st = e.target.closest('[data-setting]'); if (st) { e.preventDefault(); cycleSetting(st.dataset.setting) } }, sig)
// A FULL-SCREEN VIEW THAT PULLS UP INTO THE LIST, the way a card lands on its row: pulled up past halfway (or
// flicked, or its list icon) it shrinks onto its rows and closes; short of that it springs back. The defaults and the
// how-to are both one.
function pullAway({ view, parts, pull, listBtn, target, land }) {
  let mp = null
  const fromRect = () => { const r = view.getBoundingClientRect(); return { top: r.top, left: r.left, right: innerWidth - r.right, bottom: innerHeight - r.bottom } }
  const at = p => {   // 0 = full screen, 1 = on its rows
    const v = view.style, t = mp?.to || { x: 16, y: innerHeight * 0.2, w: innerWidth - 32, h: 140 }, f = mp?.from || { top: 0, left: 0, right: 0, bottom: 0 }, L = (u, w) => u + (w - u) * p
    v.top = L(f.top, t.y) + 'px'; v.left = L(f.left, t.x) + 'px'; v.right = L(f.right, innerWidth - t.x - t.w) + 'px'; v.bottom = L(f.bottom, innerHeight - t.y - t.h) + 'px'
    v.borderRadius = L(0, 3) + 'px'; v.border = p > 0 ? `1px solid rgba(255,255,255,${(0.07 * p).toFixed(3)})` : ''
    for (const el of parts) el.style.opacity = String(Math.max(0, 1 - p * 2.5))
    v.background = `rgba(7,8,10,${(0.97 * (1 - p) + 0.55 * p).toFixed(2)})`
  }
  const reset = () => { const v = view.style; for (const k of ['top', 'left', 'right', 'bottom', 'borderRadius', 'border', 'background']) v[k] = ''; for (const el of parts) el.style.opacity = ''; mp = null }
  const tween = (from, to, ms, done) => {
    const t0 = performance.now()
    const step = now => { if (life.signal.aborted) return; const t = Math.min(1, (now - t0) / ms); at(from + (to - from) * ease(t)); if (t < 1) requestAnimationFrame(step); else done?.() }
    requestAnimationFrame(step)
  }
  const landed = () => { closeView(view); land?.() }
  const toList = () => { if (mp) return; scroller().scrollTop = 0; mp = { to: target(), from: fromRect() }; tween(0, 1, 460, landed) }
  listBtn.addEventListener('click', toList, sig)
  pull.addEventListener('pointerdown', e => {
    if (mp || (e.pointerType === 'mouse' && e.button !== 0)) return
    try { pull.setPointerCapture(e.pointerId) } catch {}
    scroller().scrollTop = 0
    mp = { id: e.pointerId, y0: e.clientY, y: e.clientY, t: performance.now(), v: 0, p: 0, to: target(), from: fromRect() }
  }, sig)
  pull.addEventListener('pointermove', e => {
    if (!mp || e.pointerId !== mp.id) return
    const now = performance.now(); mp.v = (mp.y - e.clientY) / Math.max(1, now - mp.t); mp.y = e.clientY; mp.t = now
    mp.p = Math.max(0, Math.min(1, (mp.y0 - e.clientY) / (innerHeight * 0.5))); at(mp.p)
  }, sig)
  const end = e => {
    if (!mp || e.pointerId !== mp.id) return
    const { p, v } = mp; mp.id = null
    if (p > 0.5 || (v > 0.6 && p > 0.12)) tween(p, 1, 140 + 300 * (1 - p), landed)
    else tween(p, 0, 120 + 160 * p, reset)
  }
  pull.addEventListener('pointerup', end, sig); pull.addEventListener('pointercancel', end, sig)
  return { toList, reset, busy: () => !!mp }
}
const rowsRect = sel => { const els = [...document.querySelectorAll(sel)]; if (!els.length) return null; const a = els[0].getBoundingClientRect(), z = els.at(-1).getBoundingClientRect(); return { x: a.left, y: a.top, w: a.width, h: z.bottom - a.top } }
const flashRows = sel => { for (const el of document.querySelectorAll(sel)) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash') } }
const managePull = pullAway({ view: $('#manageView'), parts: [$('#manageSheet'), $('#manageListBtn'), $('#managePull')], pull: $('#managePull'), listBtn: $('#manageListBtn'),
  target: () => rowsRect('#list .mini.setting'), land: () => flashRows('#list .mini.setting') })

function onRow(e) {
  if (morph || pd || managePull.busy() || howtoPull.busy()) return   // a card, the defaults or the how-to are on their way: one thing at a time
  if (openRow && !e.target.closest('.mini.open')) { openRow = null; renderList(); return }   // a tap off the open row closes it, and does nothing else
  if (e.target.closest('[data-group]')) { toChat('group'); return }
  if (e.target.closest('[data-everyone]')) { setGroup(null); return }
  if (e.target.closest('[data-create]')) { startEdit(null); return }
  if (e.target.closest('[data-me-add]')) { addMe(); return }
  if (e.target.closest('[data-howto-open]')) { openHowto(); return }
  const st = e.target.closest('[data-setting]')
  if (st) { cycleSetting(st.dataset.setting); return }
  const el = e.target.closest('[data-row]'); if (!el) return
  const r = rows[+el.dataset.row]; if (!r) return
  const opt = e.target.closest('[data-opt]'); if (opt) { if (e.detail > 0 && performance.now() - rowOpenedAt < 350) return; rowOption(r, opt.dataset.opt); return }   // the second tap of a double tap was for the row as it stood, never for the option the list moved under the finger
  if (e.target.closest('[data-call]')) { callCard(r.card); return }
  if (e.target.closest('[data-more]')) { toggleRow(rowKey(r)); return }
  if (isWaiting(r) && !e.target.closest('[data-call]')) { continueEdit(r); return }
  if (heldOf(r)?.address && !heldOf(r).versions.length && !openRow) { toggleRow(rowKey(r)); toast('Not read yet. Your hive reads it.'); return }   // an edit waits here: back to it
  if (openRow) { openRow = null; renderList(); return }   // the open row closes first
  if (managing && !e.target.closest('[data-edit]')) { toggleRow(rowKey(r)); return }   // managing: a tap opens the row to change it
  if (e.target.closest('[data-edit]')) { continueEdit(r); return }   // grows from its row, and carries on any edit waiting there
  openFromRow(el, r)
}
$('#list').addEventListener('click', onRow)
$('#list').addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-row],[data-setting],[data-create],[data-me-add],[data-howto-open]')) { e.preventDefault(); onRow(e) }
  else if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) { const el = e.target.closest('[data-row]'), r = el && rows[+el.dataset.row]; if (r) { e.preventDefault(); toggleRow(rowKey(r)) } }
})
// HOLD: press and hold opens a row's options. Moving (a scroll) cancels it; the tap
// that ends a hold does nothing else, and the phone's own long-press menu stays away.
function holdable(el, match, onHold) {
  let h = null
  el.addEventListener('pointerdown', e => { if (h?.fired) h = null; const t = match(e); if (!t) return; clearTimeout(h?.id);   // a new press never inherits an old hold
    h = { x: e.clientX, y: e.clientY, fired: false }; h.id = setTimeout(() => { h.fired = true; navigator.vibrate?.(12); onHold(t) }, 480) }, sig)
  el.addEventListener('pointermove', e => { if (h && !h.fired && Math.hypot(e.clientX - h.x, e.clientY - h.y) > 8) { clearTimeout(h.id); h = null } }, sig)
  const end = () => { if (h && !h.fired) { clearTimeout(h.id); h = null } }
  el.addEventListener('pointerup', end, sig); el.addEventListener('pointercancel', end, sig)
  el.addEventListener('click', e => { if (h?.fired) { e.preventDefault(); e.stopImmediatePropagation(); h = null } }, { capture: true, signal: life.signal })
  el.addEventListener('contextmenu', e => { if (match(e)) e.preventDefault() }, sig)
}
holdable($('#list'), e => !e.target.closest('button,[data-create],[data-setting]') && e.target.closest('[data-row]'), el => { const r = rows[+el.dataset.row]; if (r) toggleRow(rowKey(r)) })
// a tap outside the list closes the open row too, and still does what it does (the list's own taps: onRow)
document.addEventListener('click', e => { if (openRow && !e.composedPath().includes($('#list'))) { openRow = null; renderList() } }, sig)   // the path as it was tapped: the list may have redrawn since
$('#editBtn').addEventListener('click', () => editMine())

/* ---------- IN-PLACE EDITING: the card is its own editor ---------- */
// Tap a line to select its block; tap it again to type. Drag a selected block to move it; A− and A+ size it; the
// align button cycles left, centre, right. A template's elements the card does not have yet are drawn faint where
// they go: tap one and type it.
// The bar switches the template, records the mark, makes the card the first one here, and holds the rest.
// Nothing is kept until Done. The ring keeps your last version and your edits under every template you try,
// saved as you go, so switching templates loses nothing and Back returns the card to how it was.
const TEXT_KEYS = ['n', 't', 'b', 'r', 'o', 'p', 'e', 'w', 'a', 'l']
const clone = o => JSON.parse(JSON.stringify(o ?? null))
let ed = null   // { entry, card, ring: { base, byTheme }, mark, sel, typing, menu }
const layOf = b => ({ dx: 0, dy: 0, s: 1, a: 'left', ...((ed?.card.y || {})[b] || {}) })
const alignIcon = a => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">${a === 'center' ? '<path d="M5 6h14M8 10h8M5 14h14M8 18h8"/>' : a === 'right' ? '<path d="M5 6h14M10 10h9M5 14h14M10 18h9"/>' : '<path d="M5 6h14M5 10h9M5 14h14M5 18h9"/>'}</svg>`
// The ring keeps a waiting edit per card, by its id ('new' for a card not yet kept), so starting another card's
// edit never discards one. (It once held a single edit as { id, ring, card, mark }: read as a ring of one.)
let ringMemory = null
const rings = () => { const v = embedded ? store.get('bc.ring', null) : ringMemory; if (!v || typeof v !== 'object' || Array.isArray(v)) return {}; return typeof v.id === 'string' && v.card ? { [v.id]: { ring: v.ring, card: v.card, mark: v.mark } } : v }
const ringOf = id => { const k = rings()[id]; return k && k.card && typeof k.card === 'object' && !Array.isArray(k.card) && k.ring && typeof k.ring === 'object' && k.ring.byTheme && typeof k.ring.byTheme === 'object' ? k : null }
const setRing = (id, v) => { const m = { ...rings() }; if (v) m[id] = v; else delete m[id]; const next = Object.keys(m).length ? m : null; if (embedded) store.set('bc.ring', next); else ringMemory = next }
function saveRing() { if (ed) setRing(ed.entry.id, { ring: ed.ring, card: ed.card, mark: ed.mark }) }
function editMine() { const x = cards.find(y => y.id === currentId && y.card?.n) || cards.find(y => y.card?.n); startEdit(x || null) }
async function startEdit(entry) {
  if (typeof window.startCardAnimation !== 'function') { toast('Editing needs the 3D card'); return }
  if (!entry) entry = { id: 'new', card: { v: 1 }, mark: null, isNew: true }
  const kept = ringOf(entry.id), resume = !!kept
  ed = { entry, card: resume ? kept.card : clone(entry.card), ring: resume ? kept.ring : { base: clone(entry.card), byTheme: {} },
    mark: resume ? cleanMark(kept.mark) ?? entry.mark : entry.mark, sel: null, typing: null, menu: false }
  if (resume) toast('Picked up where you left off')
  await showCard(ed.card, { settle: true })
  enterEditing()
}
function enterEditing() {
  if (!ed || !anim?.setEditing) return
  anim.setEditing(true); anim.setContent?.(editContent()); $('#cardView').classList.add('editing')
  const L = $('#editLayer'); L.classList.add('on'); L.removeAttribute('aria-hidden')
  layoutEditor()
  if (!ed.card.n) setTimeout(() => { if (ed && !ed.card.n && !ed.typing) editText('name', 0, false) }, 400)
}
function exitEditing(show) {
  if (anim?.setContent && show) anim.setContent(contentOf(show))   // the faint elements go; the card is drawn as it is
  anim?.setEditing?.(false); $('#cardView').classList.remove('editing')
  const L = $('#editLayer'); L.classList.remove('on'); L.setAttribute('aria-hidden', 'true'); L.innerHTML = ''
  ed = null
}
const toScreen = mm => { const r = cardRect(); return { x: r.x + mm.x * r.k, y: r.y + mm.y * r.k, w: mm.w * r.k, h: mm.h * r.k } }
const editContent = () => contentOf(ed.card, { ghosts: true })
function redraw() { if (!ed || !anim?.setContent) return; anim.setContent(editContent()); layoutEditor(); saveRing() }
function layoutEditor() {
  if (!ed || !anim?.blockRects) return
  const B = anim.blockRects(), L = $('#editLayer'), parts = [], tools = [], bar = [], corners = []
  for (const [block, b] of Object.entries(B)) { const R = b.lines.map(toScreen)
    R.forEach((r, i) => {   // padded to a finger's size, but each line's target ends halfway to its neighbour
      const pad = Math.max(0, (36 - r.h) / 2), gap = (a, z) => Math.max(0, (z.y - (a.y + a.h)) / 2)
      const up = i ? Math.min(pad, gap(R[i - 1], r)) : pad, down = i < R.length - 1 ? Math.min(pad, gap(r, R[i + 1])) : pad
      parts.push(`<div class="ln${ed.sel === block ? ' sel' : ''}${isGhost(block, i) ? ' ghost' : ''}" data-block="${block}" data-i="${i}" style="left:${r.x - 4}px;top:${r.y - up}px;width:${Math.max(44, r.w + 8)}px;height:${r.h + up + down}px"></div>`)
    }) }
  if (ed.sel && B[ed.sel]) {
    const r = toScreen(B[ed.sel]), L2 = layOf(ed.sel)
    parts.push(`<div class="blk" style="left:${r.x - 6}px;top:${r.y - 6}px;width:${r.w + 12}px;height:${r.h + 12}px"></div>`)
    tools.push(`<div class="tools">
      <button data-tool="smaller" aria-label="Smaller">A−</button><button data-tool="bigger" aria-label="Bigger">A+</button>
      <button data-tool="align" aria-label="Align: ${L2.a}">${alignIcon(L2.a)}</button><button data-tool="type" aria-label="Type">✎</button>${ed.line && ed.line.block === ed.sel && ed.sel !== 'name' ? '<button data-tool="remove" aria-label="Take this line off the card">✕</button>' : ''}</div>`)
  }
  const key = ed.card.h && THEMES[ed.card.h] ? ed.card.h : 'honeycomb-edge', first = store.get('bc.default', '') === ed.entry.id
  bar.push(`<div class="bar">
    <button data-tpl="-1" aria-label="Previous template">‹</button><button class="tpl" data-tpl="0">${esc(THEMES[key]?.label || key)}</button><button data-tpl="1" aria-label="Next template">›</button>
    <button data-bar="mark" aria-label="Its mark"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17c3-4 5 2 8-2s4-8 7-6-3 9 3 9"/></svg></button>
    <button data-bar="first" aria-pressed="${first}" aria-label="Open this site with this card">${first ? '★' : '☆'}</button>
    <button data-bar="menu" aria-label="More">⋯</button></div>`)
  corners.push(`<button class="corner left" data-bar="back">Back</button><button class="corner right done" data-bar="done">Done</button>`)
  if (ed.menu) bar.push(`<div class="menu">
    <button data-menu="options">Card options</button>
    ${!ed.card.p ? '<button data-menu="addphone">Add a phone number</button>' : ''}
    <button data-menu="addlink">Add a link</button>
    <button data-menu="address">Card address…</button>
    <button data-menu="export">Save my cards to a file</button>
    <button data-menu="import">Bring cards from a file</button>
    ${ed.entry.isNew ? '' : '<button data-menu="delete">Delete this card</button>'}</div>`)
  let box = L.querySelector('#edParts'); if (!box) { box = document.createElement('div'); box.id = 'edParts'; box.innerHTML = '<div></div><div></div><div></div><div></div>'; L.prepend(box) }
  ;[parts, tools, bar, corners].forEach((p, n) => { const el = box.children[n], h = p.join(''); if (el.h !== h) el.innerHTML = el.h = h })
}
const isGhost = (block, i) => { const G = editContent().ghost; return !!G && (block === 'name' ? G.name : (G[block] || []).includes(i)) }
function fieldAt(block, i) { const C = editContent(); return block === 'name' ? 'n' : (C.fields[block] || [])[i] || null }
const getField = k => k.startsWith('l') && k !== 'l' ? (ed.card.l || [])[+k.slice(1)]?.u || '' : ed.card[k] || ''
function setField(k, v) {
  if (k.startsWith('l') && k !== 'l') { const i = +k.slice(1); if (ed.card.l?.[i]) ed.card.l[i].u = v; return }   // a link keeps its place while it is typed
  if (v) ed.card[k] = v; else delete ed.card[k]
}
const tidyLinks = () => { if (!ed?.card.l) return; ed.card.l = ed.card.l.filter(x => x && x.u); if (!ed.card.l.length) delete ed.card.l }   // emptied links come off once nothing is typing
function editText(block, i, selectAll) {   // type straight onto the card: the line is redrawn as you type
  if (!ed || !anim?.blockRects) return
  const k = fieldAt(block, i); if (!k || !anim.blockRects()[block]?.lines[i]) return
  const L = $('#editLayer')
  L.querySelector('.inl')?.blur(); L.querySelector('.inl')?.remove()
  const input = document.createElement('input')
  input.className = 'inl'; input.value = getField(k); input.placeholder = PLACEHOLDER[k[0] === 'l' && k !== 'l' ? 'w' : k] || ''
  input.setAttribute('aria-label', 'Type the ' + (FIELDS.find(f => f[0] === k)?.[1] || 'link'))
  const vv = window.visualViewport, gutter = 12
  const place = () => {   // over its line where there is room, always inside what is visible above the keyboard, with padding
    const line = anim?.blockRects?.()[block]?.lines[i]; if (!line) return
    const r = toScreen(line), vw = document.documentElement.clientWidth, y0 = vv?.offsetTop || 0, vh = vv?.height || innerHeight
    const w = Math.min(vw - 2 * gutter, Math.max(220, r.w + 64)), h = Math.max(44, r.h + 14)
    const left = Math.min(Math.max(gutter, r.x - 8), vw - gutter - w), top = Math.min(Math.max(y0 + gutter + 44, r.y + r.h / 2 - h / 2), y0 + vh - gutter - h)
    input.style.cssText = `left:${left}px;top:${top}px;width:${w}px;height:${h}px;padding:0 12px;font-size:${Math.max(16, Math.min(28, r.h * 0.6))}px`
  }
  place()
  if (k === 'e') input.type = 'email'; else if (k === 'p') input.type = 'tel'; else if (k === 'w' || k.startsWith('l')) input.type = 'url'
  ed.typing = { k, block, i }; ed.sel = block; ed.line = { block, i }; ed.menu = false
  L.append(input); layoutEditor(); input.focus(); if (selectAll) input.select()
  vv?.addEventListener('resize', place); vv?.addEventListener('scroll', place)
  let pending = 0
  input.addEventListener('input', () => { setField(k, input.value.slice(0, 300)); cancelAnimationFrame(pending); pending = requestAnimationFrame(() => { if (!ed || !anim?.setContent) return; anim.setContent(editContent()); saveRing() }) })
  const finish = () => {
    vv?.removeEventListener('resize', place); vv?.removeEventListener('scroll', place)
    if (!ed || ed.typing?.k !== k) return; ed.typing = null
    const v = input.value.trim()
    if (!v || v === SEEDED[k.startsWith('l') && k !== 'l' ? 'l' : k]) { setField(k, ''); ed.line = null }   // emptied, or an added line left as its sample: not kept
    tidyLinks(); input.remove(); redraw() }
  input.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish() } })
  input.addEventListener('blur', finish)
}
async function switchTemplate(dir) {
  const keys = Object.keys(THEMES); if (!keys.length) return
  const cur = ed.card.h && THEMES[ed.card.h] ? ed.card.h : 'honeycomb-edge'
  const next = keys[(keys.indexOf(cur) + dir + keys.length) % keys.length]
  ed.ring.byTheme[cur] = clone(ed.card)   // this template's version, kept
  const words = {}; for (const k of TEXT_KEYS) if (ed.card[k] !== undefined) words[k] = clone(ed.card[k])
  const kept = ed.ring.byTheme[next]
  ed.card = { ...(kept ? clone(kept) : clone(ed.card)), ...words }   // your words follow you; place and size are each template's own
  for (const k of TEXT_KEYS) if (!(k in words)) delete ed.card[k]
  if (next === 'honeycomb-edge') delete ed.card.h; else ed.card.h = next
  $('#editLayer .inl')?.blur(); $('#editLayer .inl')?.remove(); ed.sel = null; ed.typing = null; saveRing()
  await showCard(ed.card, { settle: true }); enterEditing()
}
const FULL = `${MAX_CARDS} cards is the most kept here`
function keepMine(e, card) {   // one of your own cards, new or changed, however it was made: on the card, or in the chat
  if (!e.isNew && cardKey(e.card) !== cardKey(card)) {   // a card's own entrance flag follows it when its name or first contact changes
    const m = { ...(store.get('bc.entranceFor', {}) || {}) }, ok = cardKey(e.card); if (m[ok]) { m[cardKey(card)] = m[ok]; delete m[ok]; store.set('bc.entranceFor', m) }
  }
  if (e.isNew && cards.length >= MAX_CARDS) return false
  if (e.isNew) { e.id = nextId('c', cards); delete e.isNew; cards.push(e) }
  e.card = card; currentId = e.id; store.set('bc.current', currentId); saveCards()
  return true
}
function acceptEdit() {
  if (!ed.card.n) { toast('Add your name first'); editText('name', 0, false); return }
  const e = ed.entry, card = compact(ed.card), wasId = e.id
  if (!keepMine(e, card)) { toast(FULL); return }
  e.mark = ed.mark ?? e.mark ?? null; saveCards(); setRing(wasId, null)
  exitEditing(card); shown = card; shownId = e.id; openedHere(); drawPlate()
  if (lookKey(card) === animLook) animKey = sceneKey(card, cardFrame())   // the card on screen already is the accepted one
  else { animKey = ''; showCard(card, { settle: true }) }
  renderList(); toast('Saved')
}
const sameScene = e => !e.isNew && lookKey(ed.card) === lookKey(e.card) && lookKey(e.card) === animLook   // the scene on screen can show the stored card again
async function backOut() {
  const e = ed.entry, sameLook = sameScene(e); setRing(e.id, null); exitEditing(sameLook ? e.card : null)
  if (e.isNew) { animKey = ''; closeView($('#cardView')); renderList(); return }
  if (sameLook) { shown = e.card; shownId = e.id; drawPlate(); animKey = sceneKey(e.card, cardFrame()); return }   // same template: drawn back as it was
  animKey = ''; await showCard(e.card, { settle: true })
}
// The card view closed, or another card arrived, mid-edit: the stored card goes back on screen and the ring stays,
// so the next edit picks up where this one stopped.
function leaveEdit() {
  const e = ed.entry, same = sameScene(e)
  exitEditing(same ? e.card : null); shown = e.isNew ? null : e.card; shownId = e.isNew ? null : e.id
  animKey = same ? sceneKey(e.card, cardFrame()) : ''
}
async function onMenu(what) {
  ed.menu = false
  if (what === 'addphone' || what === 'addlink') {
    if (contentOf(ed.card).contact.length >= 3) { toast('A card shows three ways to reach you — take one off first'); layoutEditor(); return }
    if (what === 'addphone') ed.card.p = SEEDED.p; else { ed.card.l = ed.card.l || []; ed.card.l.push({ t: '', u: SEEDED.l }) }
    anim.setContent(editContent()); const C = editContent(), k = what === 'addphone' ? 'p' : 'l' + (ed.card.l.length - 1), i = C.fields.contact.indexOf(k)
    if (i < 0) { setField(k, ''); tidyLinks(); toast('A card shows three ways to reach you — take one off first'); redraw(); return }
    layoutEditor(); editText('contact', i, true); return
  }
  if (what === 'options') { setTimeout(toCardOptions); return }   // after this tap has finished: it would close the row it opens
  if (what === 'address') { const v = prompt('Card address — where this page is published', base || shareBase()); if (v != null) { base = v.trim(); if (embedded) store.set('bc.base', base) } }
  else if (what === 'export') exportCards()
  else if (what === 'import') bringCards()
  else if (what === 'delete') { if (!confirm(`Delete "${ed.entry.card.n || 'this card'}"?`)) { layoutEditor(); return }
    const id = ed.entry.id; setRing(id, null); exitEditing(null); cards = cards.filter(y => y.id !== id); saveGroups(without(groups, id)); currentId = cards[0]?.id || null; saveCards(); store.set('bc.current', currentId)
    if (store.get('bc.default', '') === id) store.set('bc.default', '')
    closeView($('#cardView')); renderList(); toast('Deleted'); return }
  layoutEditor()
}
// one pointer handler for the whole layer: tap selects, a second tap types, a drag moves the selected block
let edp = null
$('#editLayer').addEventListener('pointerdown', e => {
  if (!ed) return
  const t = e.target
  if (t.closest('.inl')) return
  if (t.closest('button')) return   // buttons answer on click
  $('#editLayer .inl')?.blur()
  const ln = t.closest('.ln')
  if (!ln) { if (ed.sel || ed.menu) { ed.sel = null; ed.menu = false; layoutEditor() } return }
  const block = ln.dataset.block, i = +ln.dataset.i
  if (ed.menu) { ed.menu = false; layoutEditor() }
  e.preventDefault()
  try { $('#editLayer').setPointerCapture(e.pointerId) } catch {}
  edp = { id: e.pointerId, x0: e.clientX, y0: e.clientY, block, i, was: ed.sel === block, moved: false, start: layOf(block), r0: toScreen(anim.blockRects()[block]) }
}, sig)
$('#editLayer').addEventListener('pointermove', e => {
  if (!edp || e.pointerId !== edp.id) return
  const dx = e.clientX - edp.x0, dy = e.clientY - edp.y0
  if (!edp.moved && Math.hypot(dx, dy) < 7) return
  if (!edp.moved) { edp.moved = true; ed.sel = edp.block; ed.typing && $('#editLayer .inl')?.blur() }
  // held inside the card's borders and above the bar, as far as the card draws it (so there is no dead zone to drag back through)
  const c = cardRect(), k = c.k, r0 = edp.r0, L = edp.start, y = ed.card.y = ed.card.y || {}
  const chrome = Math.min(innerHeight, ...[...$('#editLayer').querySelectorAll('.tools,.bar')].map(el => el.getBoundingClientRect().top))
  const hold = (v, lo, hi) => Math.max(Math.min(lo, 0), Math.min(Math.max(hi, 0), v)), cl = (v, m) => Math.max(-m, Math.min(m, v))
  const px = hold(dx, c.x + 6.5 * k - r0.x, c.x + c.w - 6.5 * k - (r0.x + r0.w)), py = hold(dy, c.y + 6.5 * k - r0.y, Math.min(c.y + c.h - 8.5 * k, chrome - 14) - (r0.y + r0.h))
  y[edp.block] = { ...L, dx: Math.round(cl(L.dx + px / k, 60) * 10) / 10, dy: Math.round(cl(L.dy + py / k, 90) * 10) / 10 }
  cancelAnimationFrame(edp.raf); edp.raf = requestAnimationFrame(() => { if (!ed || !anim?.setContent) return; anim.setContent(editContent()); layoutEditor() })
}, sig)
const edpEnd = e => {
  if (!edp || e.pointerId !== edp.id) return
  const p = edp; edp = null
  if (p.moved) { redraw(); return }
  if (p.was || isGhost(p.block, p.i)) { ed.line = { block: p.block, i: p.i }; editText(p.block, p.i, false) }   // tapped again, or a faint element: type
  else { ed.sel = p.block; ed.line = { block: p.block, i: p.i }; layoutEditor() }
}
$('#editLayer').addEventListener('pointerup', edpEnd, sig)
$('#editLayer').addEventListener('pointercancel', edpEnd, sig)
$('#editLayer').addEventListener('click', async e => {
  if (!ed) return
  const b = e.target.closest('button'); if (!b) return
  const d = b.dataset
  if (d.tool) {
    const L = layOf(ed.sel), y = ed.card.y = ed.card.y || {}
    if (d.tool === 'smaller' || d.tool === 'bigger') y[ed.sel] = { ...L, s: Math.round(Math.min(1.6, Math.max(0.6, L.s + (d.tool === 'bigger' ? 0.1 : -0.1))) * 10) / 10 }
    else if (d.tool === 'align') y[ed.sel] = { ...L, a: L.a === 'left' ? 'center' : L.a === 'center' ? 'right' : 'left' }
    else if (d.tool === 'type') { editText(ed.sel, ed.line?.block === ed.sel ? ed.line.i : 0); return }
    else if (d.tool === 'remove') { const k = ed.line && fieldAt(ed.line.block, ed.line.i); if (k && k !== 'n') setField(k, ''); tidyLinks(); ed.line = null; redraw(); return }
    redraw(); return
  }
  if (d.tpl !== undefined) { if (+d.tpl) await switchTemplate(+d.tpl); return }
  if (d.bar === 'mark') { const m = await Gestures.chooserOf('scribble').record({ title: ed.card.n || 'this card' }); if (m) { ed.mark = m; saveRing(); toast('Mark kept') } return }
  if (d.bar === 'first') { const on = store.get('bc.default', '') === ed.entry.id; if (ed.entry.isNew) { toast('Press Done first'); return } store.set('bc.default', on ? '' : ed.entry.id); layoutEditor(); renderList(); return }
  if (d.bar === 'menu') { ed.menu = !ed.menu; layoutEditor(); return }
  if (d.bar === 'back') { await backOut(); return }
  if (d.bar === 'done') { acceptEdit(); return }
  if (d.menu) { await onMenu(d.menu); return }
}, sig)
// Until you have a host of your own, your cards and Hyperdex live in this browser at this address: carry them
// to another address (or into your own hive) in a file, and bring them back the same way.
function exportCards() {
  const held = Object.fromEntries(hyperdex.filter(x => x.address).flatMap(x => x.versions.map(v => [v.data, sigs[v.data]])).filter(([, t]) => typeof t === 'string'))
  const data = { v: 1, from: location.origin + location.pathname, cards, hyperdex: hyperdex.map(({ card, ...x }) => x.address ? x : { ...x, card }), sigs: held, groups, default: store.get('bc.default', '') }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }))
  a.download = 'my-cards.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
function bringCards() { const f = document.createElement('input'); f.type = 'file'; f.accept = 'application/json,.json'; f.onchange = () => importCards(f.files?.[0]); f.click() }
async function importCards(f) {
  if (!f) return
  try {
    const d = JSON.parse(await f.text()), nc = [], nd = [], came = new Map()   // read the whole file first: nothing is kept from a file that fails
    // Every card made here has a row of its own, so two of the file's cards never fold into one. A card here stands for
    // one card of the file: the one that says the same first, else one with the same name and way to reach.
    const fileCards = (Array.isArray(d.cards) ? d.cards : []).filter(x => x?.card?.n), mineOf = new Map(), taken = new Set()
    const pair = same => { for (const x of fileCards) { if (mineOf.has(x)) continue; const y = cards.find(z => !taken.has(z.id) && same(z.card, x.card)); if (y) { mineOf.set(x, y); taken.add(y.id) } } }
    pair((a, b) => JSON.stringify(compact(a)) === JSON.stringify(compact(b)))
    const apart = (a, b) => { const x = compact(a), y = compact(b); return [...new Set([...Object.keys(x), ...Object.keys(y)])].filter(k => JSON.stringify(x[k]) !== JSON.stringify(y[k])).length }
    for (const z of cards) { if (taken.has(z.id)) continue
      const near = fileCards.filter(x => !mineOf.has(x) && cardKey(x.card) === cardKey(z.card)).sort((a, b) => apart(z.card, a.card) - apart(z.card, b.card))[0]
      if (near) { mineOf.set(near, z); taken.add(z.id) } }
    for (const x of fileCards) {
      let y = mineOf.get(x)
      if (!y) { y = { id: nextId('c', [...cards, ...nc]), card: compact(x.card), mark: cleanMark(x.mark) }; nc.push(y) }
      came.set(x.id, y.id)   // whom the file's groups mean, by the id they have here
    }
    const fileSigs = {}
    for (const [sig, text] of Object.entries(d.sigs && typeof d.sigs === 'object' ? d.sigs : {})) if (SIG64.test(sig) && typeof text === 'string' && text.length <= 65536 && await sha256(text) === sig) fileSigs[sig] = text
    const nh = []
    for (const r of Array.isArray(d.hyperdex) ? d.hyperdex : []) {
      const address = r && addressOf(r.address); if (!address) continue
      const carried = cleanVersions(r.versions).map(v => ({ ...v, unverified: true }))   // a file's word until your hive sees the head carry the card
      const have = [...hyperdex, ...nh].find(y => y.address === address)
      if (have) { came.set(r.id, have.id); for (const v of carried) if (!have.versions.some(y => y.sig === v.sig)) have.versions.push(v); continue }   // below what you hold, never ahead of it
      nh.push({ id: nextId('d', [...hyperdex, ...nh]), address, pubkey: String(r.pubkey || ''), lineage: String(r.lineage || ''), versions: carried, met: String(r.met || '').slice(0, 300) })
      came.set(r.id, nh.at(-1).id)
    }
    for (const r of Array.isArray(d.hyperdex) ? d.hyperdex : []) {
      if (r?.address || !r?.card?.n) continue
      let y = [...hyperdex, ...nd].find(z => cardKey(z.card) === cardKey(r.card))
      if (!y) { y = { id: nextId('d', [...hyperdex, ...nh, ...nd]), card: compact(r.card), met: String(r.met || '').slice(0, 300) }; nd.push(y) }
      came.set(r.id, y.id)
    }
    const nextSigs = { ...sigs, ...fileSigs }; if (store.set('bc.sigs', nextSigs)) sigs = nextSigs
    for (const x of nh) x.card = heldCard(x)
    nc.splice(MAX_CARDS - cards.length); nd.splice(Math.max(0, MAX_HELD - hyperdex.length)); nh.splice(Math.max(0, MAX_HELD - hyperdex.length - nd.length))   // what fits
    cards.push(...nc); hyperdex.push(...nd, ...nh)
    if (!meEntry()) { const a = addressOf((Array.isArray(d.hyperdex) ? d.hyperdex : []).find(r => r?.me === true)?.address), x = a && hyperdex.find(y => y.address === a); if (x) x.me = true }   // your domain comes with your cards, unless one here is you already
    saveCards(); saveDex()
    let brought = groups; const here = heldIds()
    for (const g of groupsRead(d.groups)) {   // a group of the same name is one group, with everyone from both
      const of = g.of.map(id => came.get(id)).filter(id => here.has(id)), have = groupNamed(brought, g.name)
      brought = have ? changed(brought, have.id, { of: [...new Set([...have.of, ...of])] }) : of.length ? withGroup(brought, g.name, of).groups : brought
    }
    saveGroups(groupsRead(brought)); renderList()
    const nk = nd.length + nh.length
    toast(`Brought ${nc.length} ${nc.length === 1 ? 'card' : 'cards'} and ${nk} ${nk === 1 ? 'contact' : 'contacts'}`)
  } catch { toast("That file isn't a cards file") }
}
/* ---------- card ⇄ list: pull the card down into its row; tap a row to grow it back ---------- */
const ease = t => 1 - Math.pow(1 - t, 3)
function cardRect() {   // where the card sits on screen at rest, from the card's own millimetres
  const host = $('#stageHost').getBoundingClientRect(), f = cardFrame(), area = stageArea()
  const w = anim?.cardMM?.w || 55, h = anim?.cardMM?.h || 90, k = Math.min((area.w - 2 * f.margin) / w, (area.h - 2 * f.margin) / h)
  return { x: host.left + (area.w - w * k) / 2, y: host.top + area.top + (area.h - h * k) / 2, w: w * k, h: h * k, k }
}
const rowEl = c => { const own = rows.findIndex(r => r.card === c), i = own < 0 ? rows.findIndex(r => cardKey(r.card) === cardKey(c)) : own; return (i >= 0 && $(`#list [data-row="${i}"]`)) || null }   // the card's own row, else the row of a card like it
const scroller = () => (embedded ? chromeEl : document.scrollingElement)
const fading = () => [$('#stageHost'), $('main'), $('#cardView'), $('.dock')]
let morph = null
function morphStart(c, target) {
  const g = $('#ghost'); g.classList.remove('hidden', 'fade')
  g.querySelector('b').textContent = c.n || ''; g.querySelector('small').textContent = c.t || c.o || c.e || ''
  const rowName = target?.querySelector('.who b'); g.querySelector('b').style.color = rowName ? getComputedStyle(rowName).color : ''   // the name travels in the colour its row writes it in
  const t = target?.getBoundingClientRect()
  const who = target?.querySelector('.who')?.getBoundingClientRect()
  morph = { from: cardRect(), to: t && t.height ? { x: t.left, y: t.top, w: t.width, h: t.height, pad: who ? who.left - t.left : 18, padTop: who ? who.top - t.top : null } : null }
  $('main').classList.add('peek'); $('.dock').classList.add('peek')
  for (const el of fading()) el.style.transition = 'none'
}
function morphAt(p) {   // 0 = the card at rest, 1 = its row in the list; follows the finger one to one
  if (!morph) return
  const a = morph.from, b = morph.to || { x: a.x + a.w * 0.1, y: innerHeight + 10, w: a.w * 0.8, h: 68 }, L = (u, v) => u + (v - u) * p
  const g = $('#ghost').style
  g.left = L(a.x, b.x) + 'px'; g.top = L(a.y, b.y) + 'px'; g.width = L(a.w, b.w) + 'px'; g.height = L(a.h, b.h) + 'px'
  g.borderRadius = L(a.k * 3.2, 3) + 'px'; g.paddingLeft = L(a.k * 6.5, b.pad ?? 18) + 'px'; g.paddingTop = L(a.k * 6.5, b.padTop ?? (b.h - 40) / 2) + 'px'
  g.setProperty('--name', L(a.k * 4.4, 17) + 'px'); g.setProperty('--title', L(a.k * 2.2, 13) + 'px')
  g.opacity = String(Math.min(1, p * 3))
  $('#stageHost').style.opacity = String(Math.max(0, 1 - p * 1.6))
  $('#cardView').style.opacity = String(Math.max(0, 1 - p * 2.5))
  $('main').style.opacity = String(p); $('.dock').style.opacity = String(p)
}
function morphEnd() {
  morph = null; $('#ghost').classList.add('hidden')
  for (const el of fading()) { el.style.opacity = ''; el.style.transition = '' }
  $('main').classList.remove('peek'); $('.dock').classList.remove('peek')
}
function animateMorph(from, to, ms, done) {
  const t0 = performance.now()
  const step = now => { if (life.signal.aborted) return; const t = Math.min(1, (now - t0) / ms); morphAt(from + (to - from) * ease(t)); if (t < 1) requestAnimationFrame(step); else done?.() }   // the part it does by itself eases in
  requestAnimationFrame(step)
}
function landInList(c) {
  closeView($('#cardView')); morphEnd(); firstHowto()
  const el = rowEl(c); if (el) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash') }
}
function toList() {   // the list icon: the same move, played for you
  if (!shown || morph) { closeView($('#cardView')); return }
  renderList(); rowEl(shown)?.scrollIntoView({ block: 'nearest' })   // the row it lands on, in view; your place kept
  const c = shown; morphStart(c, rowEl(c)); morphAt(0); animateMorph(0, 1, 460, () => landInList(c))
}
let pd = null, carried = null   // a drag given to the card: should the browser end it before the card has hold of it, the card is told
$('#pull').addEventListener('pointerdown', e => {
  carried = null
  if (!shown || morph || turning || (e.pointerType === 'mouse' && e.button !== 0)) return
  try { $('#pull').setPointerCapture(e.pointerId) } catch {}
  renderList(); rowEl(shown)?.scrollIntoView({ block: 'nearest' })
  morphStart(shown, rowEl(shown)); morphAt(0)
  pd = { id: e.pointerId, x0: e.clientX, y0: e.clientY, y: e.clientY, t: performance.now(), t0: performance.now(), v: 0, p: 0, c: shown }
})
$('#pull').addEventListener('pointermove', e => {
  if (!pd || e.pointerId !== pd.id) return
  if (!pd.up) {   // up from here is the list; any other way is the card's own slide, from the first pixel
    const dx = e.clientX - pd.x0, dy = e.clientY - pd.y0; if (Math.hypot(dx, dy) < 8) return
    const may = slides(true), canvas = stage?.renderer?.domElement
    if (canvas && may && (Math.abs(dx) > Math.abs(dy) ? may.across : dy > 0 && may.up)) {
      const from = pd; pd = null; carried = e.pointerId; morphEnd()
      try { $('#pull').releasePointerCapture(e.pointerId) } catch {}
      canvas.dispatchEvent(new PointerEvent('pointerdown', pointer(e, from.x0, from.y0)))
      canvas.dispatchEvent(new PointerEvent('pointermove', pointer(e))); return   // with how far it has come: a flick may have no other move, and would be a tap
    }
    pd.up = true
  }
  const now = performance.now(); pd.v = (pd.y - e.clientY) / Math.max(1, now - pd.t); pd.y = e.clientY; pd.t = now
  pd.p = Math.max(0, Math.min(1, (pd.y0 - e.clientY) / (innerHeight * 0.5))); morphAt(pd.p)
})
function pullEnd(e) {
  if (carried === e.pointerId) { carried = null; stage?.renderer?.domElement?.dispatchEvent(new PointerEvent(e.type, pointer(e))); return }
  if (!pd || e.pointerId !== pd.id) return
  const { p, v, c } = pd, tap = e.type === 'pointerup' && Math.hypot(e.clientX - pd.x0, e.clientY - pd.y0) < 8 && performance.now() - pd.t0 < 500; pd = null
  // The pull strip lies over the bottom of the card, where its QR and contact links are: a tap that never pulled
  // is the card's, so it passes through to the card (jwize, 2026-10-12: the QR tap did nothing on either side).
  if (tap) { morphEnd(); tapCard(e); return }
  // past halfway (or flicked upward) it carries on by itself down to its row; short of that it springs back
  if (p > 0.5 || (v > 0.6 && p > 0.12)) animateMorph(p, 1, 140 + 300 * (1 - p), () => landInList(c))
  else animateMorph(p, 0, 120 + 160 * p, morphEnd)
}
$('#pull').addEventListener('pointerup', pullEnd)
const pointer = (e, x = e.clientX, y = e.clientY) => ({ bubbles: true, composed: true, clientX: x, clientY: y, pointerId: e.pointerId, pointerType: e.pointerType, isPrimary: e.isPrimary, button: 0 })
function tapCard(e) {
  const canvas = stage?.renderer?.domElement; if (!canvas) return
  const o = pointer(e)
  canvas.dispatchEvent(new PointerEvent('pointerdown', o)); canvas.dispatchEvent(new PointerEvent('pointerup', o))
}
$('#pull').addEventListener('pointercancel', pullEnd)
function openFromRow(el, r) {   // a tap on a row: the card makes its entrance; only "never" grows it back from the row
  if (morph) return
  const c = r.card
  if (entrance(true, c)) { showCard(c); return }
  morphStart(c, el); morphAt(1)
  animateMorph(1, 0, 380, async () => {
    await showCard(c, { settle: true })
    $('main').classList.remove('peek'); $('.dock').classList.remove('peek')
    const g = $('#ghost'); g.classList.add('fade'); setTimeout(() => { if (!life.signal.aborted) morphEnd() }, 300)
  })
}

/* ---------- GROUPS: made and looked after in the chat; the card turns through them ---------- */
// One group may be active, or none, which is everyone. Across goes to the next person of the active group; up and down
// to the next group, and everyone is one of the places in that round. A group opens on whoever was open in it last,
// else on its first. With no groups there is nothing to turn to, and a drag turns the card over as it always did.
let groups = groupsRead(store.get('bc.groups', null)), activeId = groups.find(g => g.id === store.get('bc.group', ''))?.id ?? null
let everyoneAt = null   // who was open last with no group active, on this visit
const groupOn = () => groups.find(g => g.id === activeId) || null
const heldIds = () => new Set([...cards.filter(x => x.card?.n), ...hyperdex].map(x => x.id))
const openable = () => new Set([...cards.filter(x => x.card?.n), ...hyperdex.filter(x => !x.address || x.versions.length)].map(x => x.id))   // an address not read yet has no card to show
const peopleOf = g => inGroup(g, heldIds())
const countOf = n => `${n} ${n === 1 ? 'person' : 'people'}`
const cardOf = id => id === 'site' ? owner : (cards.find(x => x.id === id) || hyperdex.find(x => x.id === id))?.card || null
const idOf = c => { if (!c) return null; const x = cards.find(y => y.card === c) || hyperdex.find(y => y.card === c); return x ? x.id : c === owner ? 'site' : rows.find(r => r.kind !== 'draft' && cardKey(r.card) === cardKey(c))?.id ?? null }
function saveGroups(next) {
  groups = next; store.set('bc.groups', groups)
  const on = groupOn(); if (activeId && !(on && peopleOf(on).length)) { activeId = null; store.set('bc.group', '') }   // a group with nobody in it is nowhere to be
  drawPlate()
}
function setGroup(id) { activeId = groups.some(g => g.id === id) ? id : null; store.set('bc.group', activeId || ''); drawPlate(); renderList() }
function openedHere() {   // who a group opens on next
  if (!shownId) return
  const on = groupOn(); if (!on) { everyoneAt = shownId; return }
  if (on.at !== shownId && on.of.includes(shownId)) { groups = changed(groups, on.id, { at: shownId }); store.set('bc.groups', groups) }
}
// The active group on the card: its name, and a hexagon for each of its people with the one you are at lit. Everyone
// is the default and has nothing.
const HEX_MOST = 9
function drawPlate() {
  const on = groupOn(), b = $('#groupPlate'), of = on ? inGroup(on, openable()) : [], at = of.indexOf(shownId)
  b.classList.toggle('hidden', !on || !!received)
  if (!on) return
  b.setAttribute('aria-label', `${on.name}${at < 0 ? '' : `, ${at + 1} of ${of.length}`}. Change group`)
  b.innerHTML = `<b>${esc(on.name)}</b>` + (at < 0 || of.length < 2 ? '' : of.length > HEX_MOST ? `<small>${at + 1} of ${of.length}</small>` : `<span>${of.map((_, i) => `<i${i === at ? ' class="on"' : ''}></i>`).join('')}</span>`)
}
$('#groupPlate').addEventListener('click', () => toChat('group'))
let turning = false
const slides = (pulling = false) => {   // which ways the open card can be slid now; null: a drag is the card's own. The bottom strip asks with its own pull begun
  if (ed || received || turning || (morph && !pulling)) return null
  const held = openable(), on = groupOn(), up = turnGroup(groups, held, activeId, 1) !== undefined
  return up ? { up, across: !!on && !!turnPerson(on, held, shownId, 1) } : null
}
function onSlide(way, by) {   // by: 1 for the next, -1 for the one before; false when there is nowhere to go
  if (!slides()?.[way === 'x' ? 'across' : 'up']) return false
  const held = openable(), on = groupOn()
  if (way === 'x') { const id = on.of.includes(shownId) ? turnPerson(on, held, shownId, by) : opensOn(on, held); if (!id) return false; turnTo(id, way, by); return true }
  const next = turnGroup(groups, held, activeId, by), g = groups.find(x => x.id === next)
  const id = g ? opensOn(g, held) : held.has(everyoneAt) || (everyoneAt === 'site' && owner) ? everyoneAt : idOf(myCard()) ?? held.values().next().value
  turnTo(id, way, by, next); return true
}
async function turnTo(id, way, by, group) {
  turning = true
  const before = asked, still = reducedMotion(), { w, h } = stageArea(), far = way === 'x' ? { x: w * by, y: 0 } : { x: 0, y: h * by }
  const here = () => !life.signal.aborted && !$('#cardView').classList.contains('hidden')
  try {
    if (!still) await anim?.slideTo(-far.x, -far.y, 170)
    if (!here() || asked !== before) { anim?.slideTo(0, 0); return }   // closed on the way out, or another card came: a link, a shake
    if (group !== undefined) setGroup(group)
    const c = cardOf(id); if (!c) { anim?.slideTo(0, 0, 220); return }
    const opts = browsed(c, { under: true, from: still ? { x: 0, y: 0 } : far })
    await showCard(c, opts)
    if (here() && asked === before + 1 && opts.settle && !still) await anim?.slideTo(0, 0, 260)
    else anim?.slideTo(0, 0)
  } finally { turning = false }
}
document.addEventListener('keydown', e => {   // the same with the arrow keys
  const way = { ArrowRight: ['x', 1], ArrowLeft: ['x', -1], ArrowDown: ['y', 1], ArrowUp: ['y', -1] }[e.key]
  if (!way || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || chatOn() || !document.documentElement.classList.contains('card-up')) return
  if (!chromeEl.contains(e.target) && !e.target.contains(chromeEl)) return   // pressed in another part of the hive; with nothing focused it comes from the body
  if (e.composedPath()[0].closest?.('input,textarea,select,[contenteditable],[role="tablist"]')) return   // the arrow is that field's own, also inside a part that hides its insides
  if ([...document.querySelectorAll('.overlay:not(.hidden)')].some(o => o.id !== 'cardView')) return
  if (onSlide(...way)) e.preventDefault()
}, sig)
function removeHeld(id) {   // somebody's card leaves this device, and every group it is in
  hyperdex = hyperdex.filter(x => x.id !== id); offers.delete(id); saveDex(); saveGroups(without(groups, id))
  if (shownId === id && !ed) { if (!$('#cardView').classList.contains('hidden')) closeView($('#cardView')); shown = shownId = null }
  renderList()
}

/* ---------- CHAT / INFO: say what you want, or see your card ---------- */
const chatOn = () => document.documentElement.classList.contains('chat-on')
let chat = null
const chatBusy = () => chatOn() && (chat.asking || !!chat.box.value)   // in the middle of a question, or of a sentence
function tabsAt() {
  for (const [id, on] of [['#chatTab', chatOn()], ['#infoTab', !chatOn()]]) { $(id).setAttribute('aria-selected', String(on)); $(id).tabIndex = on ? 0 : -1 }
}
let chatFocused = false   // the last thing focused was in the chat: a line that was pressed is gone when the next lines come, and the focus with it
document.addEventListener('focusin', e => { chatFocused = !!e.target.closest?.('#chatView') }, sig)
function toChat(option) {
  if (ed || morph || pd || turning) return
  const had = ['#cardView', 'main', '.dock'].some(x => $(x).contains(document.activeElement))   // these go out of sight, and the keyboard's place goes into the chat
  if (openRow) { openRow = null; renderList() }
  chat ??= new CardChat($('#chatView'), 'card-chat', chatPage)
  $('#chatView').classList.remove('hidden'); document.documentElement.classList.add('chat-on'); tabsAt(); overKeys()
  chat.open(option)
  if (had) ($('#chatView .card-chat-lines button') || chat.box).focus({ preventScroll: true })
}
function leaveChat() {   // whether the keyboard's place was in it
  if (!chatOn()) return false
  const at = document.activeElement, had = $('#chatView').contains(at) || (chatFocused && (!at || at === document.body))
  $('#chatView').classList.add('hidden'); document.documentElement.classList.remove('chat-on'); tabsAt()
  if (had) $('#infoTab').focus({ preventScroll: true })
  return had
}
function toInfo() {   // your card: the one that is open, as it is now, else your own
  leaveChat(); resized()
  if (morph || pd || turning) return
  if (!$('#cardView').classList.contains('hidden')) { const now = !received && shownId && cardOf(shownId); if (now && now !== shown) showCard(now, browsed(now)); return }
  const c = myCard(); if (c?.n) showCard(c, browsed(c)); else listOn()
}
$('#chatTab').addEventListener('click', () => { if (!chatOn()) toChat() })
$('#infoTab').addEventListener('click', toInfo)
$('#tabs').addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); const to = document.activeElement === $('#chatTab') ? '#infoTab' : '#chatTab'; $(to).focus(); $(to).click() } })
// The phone's keyboard comes up over the page: the box stands on it, not under it.
const overKeys = () => { const vv = window.visualViewport; $('#chatView').style.bottom = vv && chatOn() ? Math.max(0, innerHeight - vv.height - vv.offsetTop) + 'px' : '' }
window.visualViewport?.addEventListener('resize', overKeys, sig); window.visualViewport?.addEventListener('scroll', overKeys, sig)
// WHAT THE CHAT DOES HERE: only what the page itself already does. The people it is given stay in it (card-chat.ts).
const DEFAULT_LOOK = 'honeycomb-edge'
let hear = store.get('bc.hear', true) !== false   // held here as well as kept: Stop holds for this visit even where it cannot be kept
const chatPage = {
  people: () => rowsOf().filter(r => r.kind !== 'draft').map(r => {
    const x = heldOf(r)
    return { id: r.id, name: r.card.n, company: r.card.o || '', title: r.card.t || '', met: x?.met || '', ...(x?.address ? { address: x.address } : {}), ...(x?.me === true ? { me: true } : {}) }
  }),
  card: cardOf,
  mine: () => cards.filter(x => x.card?.n).map(x => ({ id: x.id, card: x.card })),
  shares: () => !!myShare(),
  groups: () => groups,
  keepGroups: (next, active) => { saveGroups([...next]); if (active === undefined) renderList(); else setGroup(active) },   // active: the group to be in again, or null for everyone; the open card stays
  active: () => activeId,
  activate: id => {
    setGroup(id)
    const g = groupOn(), to = g ? opensOn(g, openable()) : everyoneAt, c = (to && cardOf(to)) || (g ? null : myCard())
    if (c?.n) { showCard(c, handed(c)); return }
    if (g) toast('Nobody in this group has been read yet')
    chatPage.list()
  },
  open: id => {
    const x = hyperdex.find(y => y.id === id), c = cardOf(id)
    if (x?.address && !x.versions.length) { toast('Not read yet. Your hive reads it.'); return }
    if (c) showCard(c, handed(c))
  },
  keep: text => {   // false where it is neither a link nor an address; else, in time, what became of it
    const c = parseLink(text); if (c) { showCard(c, handed(c, { received: true })); return Promise.resolve('') }
    const a = addressOf(text); return a ? keepAddress(a, { quiet: true }) : false
  },
  scan: startScan,
  dial: c => telOf(c.p),
  call: id => { const c = cardOf(id); if (c) callCard(c) },
  write: id => { const c = cardOf(id); if (c?.e) openLink('mailto:' + c.e) },
  contacts: id => { const c = cardOf(id); if (c) downloadVcf(c) },
  pass: id => { const c = cardOf(id); if (c) passOn(c, hyperdex.find(x => x.id === id)?.address || cardLink(c)) },
  met: (id, note) => { const x = hyperdex.find(y => y.id === id); if (x) { x.met = note.slice(0, 300); saveDex(); renderList() } },
  remove: removeHeld,
  updates: () => [...offers.keys()],
  update: id => { chatPage.list(true); setTimeout(() => { openRow = 'dex:' + id; renderList(); $('#list .mini.open')?.scrollIntoView({ block: 'nearest' }) }) },   // after this press has finished: it would close the row it opens
  code: () => { const s = myShare(); if (s) showCode(s.title, s.url) },
  share: () => $('#shareBtn').click(),
  keepMine: (id, said) => {
    const e = id ? cards.find(x => x.id === id) : { id: null, card: null, mark: null, isNew: true }, card = compact(said)
    if (!e || !card.n) return { why: 'A card needs a name.' }
    if (!keepMine(e, card)) return { why: FULL + '.' }
    renderList(); return { id: e.id }
  },
  waiting: id => !!ringOf(id),
  edit: id => { startEdit(cards.find(x => x.id === id) || null) },
  looks: () => Object.keys(THEMES).sort((a, b) => (b === DEFAULT_LOOK) - (a === DEFAULT_LOOK)).map(k => ({ name: k === DEFAULT_LOOK ? '' : k, label: THEMES[k].label || k })),
  get domain() { return canMarkMe() && !meEntry() ? text => { const a = addressOf(text); return a ? keepAddress(a, { me: true, quiet: true }) : false } : null },
  list: now => { leaveChat(); if ($('#cardView').classList.contains('hidden')) { listOn(); renderList() } else if (now) closeView($('#cardView')); else toList() },
  settings: () => SETTINGS.map(st => ({ key: st.key, label: st.label, value: settingLabel(st), choices: st.choices().map(([key, label]) => ({ key, label, on: key === st.now() })) })),
  setting: chooseSetting,
  save: exportCards,
  bring: bringCards,
  how: () => { chatPage.list(true); openHowto() },
  tell: text => toast(/\.\s/.test(text) ? text : text.replace(/\.$/, '')),   // one sentence: without its full stop, as the page's own toasts are
  keeps: () => !refused.size && keeps('bc.hyperdex') && keeps('bc.groups'),
  reader: () => interviewReader(window.ioc?.get?.('@diamondcoreprocessor.com/LlmRouter')),
  reads: () => hear,
  readers: on => { hear = on; store.set('bc.hear', on) },
}

function nudgeText(c) {
  const miss = missingOf(c).map(m => m.label), list = miss.length > 1 ? miss.slice(0, -1).join(', ') + ' and ' + miss.at(-1) : miss[0]
  return `Hi ${c.n.split(' ')[0]}, great to have your card! It's missing your ${list} — could you add ${miss.length > 1 ? 'them' : 'it'} and send me your new code? ${meEntry()?.address || shareBase()}`
}
function openContact(id) {
  const r = hyperdex.find(x => x.id === id); if (!r) return
  const c = r.card, miss = r.address && !r.versions.length ? [] : missingOf(c)
  const row = (k, v) => v ? `<dt>${k}</dt><dd>${v}</dd>` : ''
  const when = dayText
  const versions = !r.address ? '' : `<div class="versions"><label>Versions</label>${r.versions.length
    ? r.versions.map((v, i) => `<div class="ver"><span>${i ? '' : '<b>Current</b> · '}${esc(when(v.at))} · ${esc(v.sig.slice(0, 8))}</span>${i ? `<span><button class="btn small" data-ver="use" data-i="${i}">Use this</button> <button class="btn small quiet" data-ver="forget" data-i="${i}">Forget</button></span>` : ''}</div>`).join('')
    : '<div class="ver">Not read yet. Your hive reads it.</div>'}</div>`
  $('#contactSheet').innerHTML = `<div style="font-size:1.25rem;font-weight:600">${esc(c.n)}</div>
    <div style="color:var(--muted)">${esc([c.t, c.b, [c.r, c.o].filter(Boolean).join(', ')].filter(Boolean).join(' · '))}</div>
    <dl>${row('Phone', c.p && (telOf(c.p) ? `<a href="tel:${esc(telOf(c.p))}">${esc(c.p)}</a>` : esc(c.p)))}${row('Email', c.e && `<a href="mailto:${esc(c.e)}">${esc(c.e)}</a>`)}
      ${row('Web', c.w && linkOrText(c.w))}${row('Based', c.a && esc(c.a))}
      ${(c.l || []).filter(x => x.u).map(x => row(esc(x.t || 'Link'), linkOrText(x.u))).join('')}${r.address ? row('Address', linkOrText(r.address)) : ''}</dl>
    ${versions}
    <label for="metInput">Where did you meet?</label><input id="metInput" maxlength="300" value="${esc(r.met)}" placeholder="e.g. Coffee at the tech meetup, Oct 3">
    ${miss.length ? `<div class="banner" style="margin-top:12px">Their card is missing ${esc(miss.map(m => m.label).join(', '))}.
      <div class="row" style="margin-top:8px"><button class="btn small" id="nudgeBtn">Nudge ${esc(c.n.split(' ')[0])}</button></div></div>` : ''}
    <div class="row" style="margin-top:12px"><button class="btn small" id="cShow">Show card</button><button class="btn small" id="cVcf">Save to phone contacts</button>
      <button class="btn small" id="cFwd">Pass it on</button><button class="btn small quiet" id="cRm">Remove</button></div>`
  open('#contactView')
  const met = $('#metInput'); met.addEventListener('input', () => { r.met = met.value.slice(0, 300); saveDex(); renderList() })
  if (!r.met) setTimeout(() => met.focus(), 50)
  $('#cShow').onclick = () => { closeView($('#contactView')); showCard(c, browsed(c)) }
  $('#cVcf').onclick = () => downloadVcf(c)
  $('#contactSheet').querySelectorAll('[data-ver]').forEach(b => b.onclick = async () => {   // one version on at a time; forgetting keeps the bytes
    const i = +b.dataset.i, v = r.versions[i]; if (!v || !i) return
    if (b.dataset.ver === 'use') {   // an older version is checked against its head before it is shown as theirs
      const got = reader()?.card ? await readCard(v.sig, hostOf(r.address)) : null
      if (!got || got.dataSig !== v.data) { toast("That version can't be checked right now"); return }
      if (r.versions[i] !== v) return
      delete v.unverified; seenAtHead.add(v); r.versions = [v, ...r.versions.filter((_, j) => j !== i)]
    } else r.versions.splice(i, 1)
    r.card = heldCard(r); saveDex(); renderList(); openContact(id)
  })
  $('#cFwd').onclick = async () => { const url = r.address || cardLink(c); try { if (navigator.share) await shareOut({ title: c.n, url }); else { await navigator.clipboard.writeText(url); toast('Link copied') } } catch {} }
  $('#cRm').onclick = () => { closeView($('#contactView')); removeHeld(id); toast('Removed') }
  const nb = $('#nudgeBtn'); if (nb) nb.onclick = async () => {
    const text = nudgeText(c)
    try {
      if (navigator.share) await shareOut({ text })
      else if (c.e) location.href = `mailto:${encodeURIComponent(c.e)}?subject=${encodeURIComponent('Your business card')}&body=${encodeURIComponent(text)}`
      else { await navigator.clipboard.writeText(text); toast('Message copied') }
    } catch {}
  }
}

// One look per load at where each held address stands now, in the hive only, like the update scout: nothing held
// takes the head; a head you hold (current or listed) says nothing; a newer one is offered on its row.
const offers = new Map()   // entry id → the newer head on offer
// What is kept is only this browser's word, so each load the current version is held against its head again: a
// version its head does not carry is dropped, and one that cannot be checked right now is kept but decides nothing.
async function checkOne(x) {
  const h = await reader()?.head?.(x.address)?.catch?.(() => null)
  if (!h || 'error' in h || !hyperdex.includes(x)) return
  let changed = false, confirmed = false
  for (const v of [...x.versions]) {   // the current version, and any version from a file, against the head it names
    if (v !== x.versions[0] && !v.unverified) continue
    const got = await readCard(v.sig, h.host)
    if (got && got.dataSig === v.data) { seenAtHead.add(v); if (v.unverified) { delete v.unverified; changed = true } if (v === x.versions[0]) confirmed = true }
    else if (got || v.unverified) { x.versions = x.versions.filter(y => y !== v); changed = true }   // its head carries another card
  }
  if (!hyperdex.includes(x)) return
  if (changed) { x.card = heldCard(x); saveDex(); renderList() }
  else if (confirmed && x.me) renderList()   // your card, checked: it may now stand for you
  if (!x.versions.length) { const v = await versionAt(h); if (v && hyperdex.includes(x)) { Object.assign(x, { pubkey: h.pubkey, lineage: h.lineage, versions: [v] }); x.card = heldCard(x); saveDex(); renderList() } return }
  if (x.versions[0].sig === h.head && confirmed && x.versions[0].publishedAt !== h.publishedAt) { x.versions[0].publishedAt = Number(h.publishedAt) || 0; saveDex() }   // its signed time, as the index says it
  if (x.versions.some(v => v.sig === h.head && !v.unverified)) { offers.delete(x.id); return }
  if (confirmed && h.publishedAt && h.publishedAt <= (x.versions[0].publishedAt || 0)) return   // older than the one you hold: a rollback is not an update
  offers.set(x.id, { ...h, newPublisher: !!x.pubkey && x.pubkey !== h.pubkey }); renderList()
}
const looks = new WeakMap()   // one look per load at each held address
const look = x => { if (!looks.has(x)) looks.set(x, checkOne(x).catch(() => {})); return looks.get(x) }
function checkHeld() {
  if (!reader()?.head) return
  const queue = hyperdex.filter(x => x.address).sort((a, b) => !!b.me - !!a.me), next = async () => { for (let x; !life.signal.aborted && (x = queue.shift());) await look(x) }   // you first
  return Promise.all([next(), next(), next()])
}
// What opens waits a moment for your domain's card to be held against its address (your look comes first, not after
// the others); if it does not answer in time, what is checked already opens.
const youReady = () => ownerReady.then(() => {
  const x = meEntry()
  return x && !meCard() && reader()?.head ? Promise.race([look(x), new Promise(r => setTimeout(r, 2500))]) : null
})

/* ---------- THE HOW-TO ---------- */
const HOWTO = {"headline": "On your phone, Hypercomb connects you with people and what they make", "intro": "This is your Hyperdex: you, then the people you keep. Tap a topic, read, close, and tap the next. Below: your list, three ways to set up, staying safe.", "sections": [{"id": "your-people", "icon": "people", "title": "Your people, you first", "body": "You are at the top: your own web address (your domain), or a card you make here. On someone else's site you still come first; their card is further down. Then come the people whose cards you keep. Tap a person to open their card. Pull up from the bottom of a card to come back to the list. The search stays at the top."}, {"id": "make-your-card", "icon": "card", "title": "Make your own card", "body": "Tap Create your own card, at the end of your list. There is no form: you edit right on the card. Tap a line to pick it, tap again to type. Done keeps your card. Back drops the edit and leaves the card exactly as it was."}, {"id": "swap-cards", "icon": "qr", "title": "Swap cards with a scan", "body": "Show your code from the bottom bar and let someone scan it. To keep their card, scan their code, or paste their link on the scan screen. Two scans, and you each keep the other. Keeping and scanning work at hypercomb.io, and at a person's own address once they turn them on."}, {"id": "hold-a-row", "icon": "hold", "title": "Hold a row for more", "body": "Hold a row, or tap its ⋯, to open its options, such as call (if there is a number), details, pass it on, or remove. Tap anywhere else to close it. The manage toggle, bottom right, holds your few settings; one tap changes each."}, {"id": "when-a-card-changes", "icon": "update", "title": "When a card changes", "body": "At hypercomb.io, a published card you keep stays the version you took. When its owner publishes a newer one, you see Update. Choose Upgrade to take it, or Skip to keep yours; the newer one waits until you want it. Nothing changes without you."}, {"id": "on-a-friends-site", "icon": "globe", "title": "On a friend's site", "body": "This is a site someone else runs, such as the address a friend's card link opens. There is nothing to install: open it, look, and pass it on. Its owner decides whether it keeps things: once they turn that on for a version they checked, your card and the people you keep stay at that address on this device.", "pros": ["Nothing to install or set up", "Opens straight from a link or code", "Keeps your card and your people there, once its owner turns that on"], "cons": ["Until its owner turns keeping on, each visit starts fresh", "What you keep stays at that one address on this device", "Whoever runs the site decides what it serves"]}, {"id": "at-hypercomb-io", "icon": "home", "title": "At hypercomb.io", "body": "At hypercomb.io you get a hive: your own Hypercomb, kept in this browser. It is where creations are made. Your card and the people you keep stay here, and the published cards you keep are checked for newer versions.", "pros": ["Keeps your card and your people on this device", "Scan codes and paste links to keep cards", "Checks the published cards you keep for newer versions", "Nothing changes until you choose"], "cons": ["Lives in one browser on one device", "Save your cards to a file to carry them elsewhere", "Publishing your own card needs the next setup"]}, {"id": "at-your-own-address", "icon": "gear", "title": "At your own address", "body": "The best choice. Your domain is your own web address. Your host is a computer that serves your pages, and you run it. With both, your card lives at your address, and you can publish it for others to keep.", "pros": ["Your address, your versions, your schedule", "Nobody else's update reaches you", "People who keep your card are offered each new version", "More than one host you run spreads the risk"], "cons": ["Needs a domain and a host you run", "Setup today usually needs someone technical to help", "Keeping your host running is up to you"]}, {"id": "staying-safe", "icon": "shield", "title": "Staying safe", "body": "A site you don't run, even a friend's, can change what it serves, and no tap makes it trusted. Text on a card never runs; code needs the community's check to do more than show. Save your cards to a file. Your own host is good; several are better."}], "closing": "Close this when you're ready. Your list is waiting, with you at the top: make your card, then keep the people you meet."}   // the words: drafted three ways, judged for accuracy and for a first-time reader (2026-10-07)
const HOWTO_ICON = {
  people: svgIcon('<circle cx="9" cy="8" r="3.2"/><path d="M3 20c.8-3.3 3.3-5 6-5s5.2 1.7 6 5"/><circle cx="17" cy="9" r="2.6"/><path d="M16 14.6c2.6.2 4.4 1.9 5 5.4"/>'),
  card: svgIcon('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 10h6M7 14h9"/>'),
  qr: svgIcon('<rect x="4" y="4" width="6" height="6"/><rect x="14" y="4" width="6" height="6"/><rect x="4" y="14" width="6" height="6"/><path d="M14 14h2v2h-2zM18 18h2v2h-2zM14 18h2"/>'),
  scan: svgIcon('<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M4 12h16"/>'),
  update: svgIcon('<path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v5h-5"/>'),
  hold: svgIcon('<path d="M9 11V5a1.5 1.5 0 0 1 3 0v6M12 10V4a1.5 1.5 0 0 1 3 0v7M15 10.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7L3.5 15a1.5 1.5 0 0 1 2.5-1.7L9 16"/>'),
  home: svgIcon('<path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-6h4v6"/>'),
  globe: svgIcon('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.6 5.4 3.6 8.5s-1.1 5.9-3.6 8.5c-2.5-2.6-3.6-5.4-3.6-8.5S9.5 6.1 12 3.5z"/>'),
  shield: svgIcon('<path d="M12 3l7 3v5c0 4.6-3 8.3-7 10-4-1.7-7-5.4-7-10V6z"/><path d="M9 12l2 2 4-4"/>'),
  file: svgIcon('<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5"/>'),
  gear: svgIcon('<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>'),
}
const isSetup = sec => Array.isArray(sec.pros) || Array.isArray(sec.cons)
function renderHowto() {
  const first = HOWTO.sections.findIndex(isSetup)
  $('#howtoSheet').innerHTML = `<h1 class="howto-head">${esc(HOWTO.headline)}</h1><p class="howto-intro">${esc(HOWTO.intro)}</p>
    <div class="howto-menu">${HOWTO.sections.map((sec, i) => (i === first ? '<div class="setups">Ways to set up</div>' : '') +
      `<button data-howto="${esc(sec.id)}">${HOWTO_ICON[sec.icon] || HOWTO_ICON.card}<span>${esc(sec.title)}</span></button>`).join('')}</div>
    <p class="howto-end">${esc(HOWTO.closing)}</p>`
}
function openHowtoSection(id) {   // one section at a time: read it, close it, tap the next
  const sec = HOWTO.sections.find(x => x.id === id); if (!sec) return
  const list = (cls, title, items) => Array.isArray(items) && items.length ? `<div class="${cls}"><h3>${title}</h3><ul>${items.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''
  $('#howtoPopBody').innerHTML = `<div class="pop-title" id="howtoPopTitle">${HOWTO_ICON[sec.icon] || HOWTO_ICON.card}<span>${esc(sec.title)}</span></div><p class="pop-body">${esc(sec.body)}</p>
    ${isSetup(sec) ? `<div class="pc">${list('pros', 'Pros', sec.pros)}${list('cons', 'Cons', sec.cons)}</div>` : ''}`
  open('#howtoPop'); $('#howtoPop .x')?.focus({ preventScroll: true })
}
function openHowto() { renderHowto(); scroller().scrollTop = 0; open('#howtoView'); $('#howtoView').scrollTop = 0 }
$('#howtoSheet').addEventListener('click', e => { const b = e.target.closest('[data-howto]'); if (b) openHowtoSection(b.dataset.howto) }, sig)
const howtoPull = pullAway({ view: $('#howtoView'), parts: [$('#howtoSheet'), $('#howtoListBtn'), $('#howtoPull')], pull: $('#howtoPull'), listBtn: $('#howtoListBtn'),
  target: () => rowsRect('#list .mini:not(.setting)'), land: () => flashRows('#list .mini.howto-row') })
// The first time you reach the Hyperdex — only where the page can remember that it showed it once: a browser's own
// storage, or a door that keeps this one mark (its visitor shell lets `bc.howto` through, true or false only).
function keeps(key) { try { const ls = window.localStorage; return ls instanceof Storage || !!ls?.keeps?.(key) } catch { return false } }   // a function: the store asks it from the page's first write
function firstHowto() { if (!HOWTO.sections.length || !keeps('bc.howto') || store.get('bc.howto', false)) return; store.set('bc.howto', true); openHowto() }

/* ---------- boot ---------- */
renderList()
// Start once every script on the page has run: after parsing when standalone, at once when the hive mounts it.
const whenReady = fn => document.readyState === 'loading' ? addEventListener('DOMContentLoaded', fn, { once: true, signal: life.signal }) : setTimeout(fn, 0)
whenReady(() => launch())
whenReady(() => ownerReady.then(() => setTimeout(() => { if (!life.signal.aborted) checkHeld() }, 3000)))
// When the hive removes the page, let go of everything it held.
const root = $('#cardView')
const gone = new MutationObserver(() => {
  if (root.isConnected) return
  gone.disconnect(); life.abort(); padDone?.(null); stopScan(); clearTimeout(resizeTimer)
  document.documentElement.classList.remove('card-open', 'card-up', 'card-away', 'chat-on', 'dex-on', 'managing', 'pad-open', 'scene-live')
  dropStage(stage); stage = null; anim = null
})
gone.observe(document.body, { childList: true, subtree: true })
window.businessCard = { present, showCard: c => showCard(c), closeView, get anim() { return anim } }   // a handle for testing
})()
