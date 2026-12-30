import type { CommunityPatch, Contribution, PatchExchange, Publisher } from '../hive/patch-pool.js'
import { TOOLS, groupOf } from '../rooms/brushes.js'
import type { Stamp } from '../rooms/stamp-format.js'

const element = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string) => {
  const node = document.createElement(tag)
  if (text) node.textContent = text
  return node
}
const button = (text: string, run: () => void) => {
  const b = element('button', text)
  b.className = 'sol-btn'
  b.onclick = run
  return b
}

export function thumbnail(stamp: Stamp): HTMLCanvasElement {
  const canvas = element('canvas')
  canvas.width = 144; canvas.height = 96
  canvas.setAttribute('aria-hidden', 'true')
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  const unit = Math.min(60, 136 / stamp.width, 88 / stamp.height)
  ctx.translate((144 - stamp.width * unit) / 2, (96 - stamp.height * unit) / 2)
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.font = Math.floor(unit * 0.65) + 'px sans-serif'
  for (const cell of stamp.cells) {
    const x = cell.col * unit, y = cell.row * unit
    const group = groupOf(cell.tool)
    ctx.fillStyle = group === 'Stone' ? '#7d728a' : group === 'Creatures' ? '#bb5667'
      : group === 'Relics' ? '#337f79' : group === 'Puzzles' ? '#785ebb' : '#b17a32'
    ctx.fillRect(x, y, unit - 1, unit - 1)
    if (unit >= 12) {
      ctx.fillStyle = '#fff'
      ctx.fillText(TOOLS.find(t => t.tool === cell.tool)!.glyph, x + unit / 2, y + unit / 2)
    }
    if (cell.depth) { ctx.strokeStyle = '#ffe092'; ctx.strokeRect(x + 1, y + 1, unit - 3, unit - 3) }
  }
  return canvas
}

export function mountPatchGallery(dialog: HTMLElement, exchange: PatchExchange, actions: {
  close(): void
  place(stamp: Stamp): void
  share(owner: Publisher): void
  withdraw(row: Contribution): void
  stop(): void
  live: boolean
}): () => void {
  const panel = element('div')
  panel.className = 'sol-patch-panel'
  const header = element('div')
  header.className = 'sol-actions'
  const status = element('span')
  status.setAttribute('role', 'status')
  const host = element('p')
  const list = element('div')
  list.className = 'sol-patch-list'
  const network = element('p')
  const share = button('Share area', async () => {
    share.disabled = true
    const publisher = await exchange.owner(true)
    if (closed) return
    share.disabled = false
    if (!publisher) { status.textContent = 'Set a home domain in Hosts and sign in to publish.'; return }
    actions.share(publisher)
  })
  const retry = button('Retry', () => void exchange.flush())
  const refresh = button('Refresh', () => void load())
  const close = button('Done', actions.close)
  header.append(element('strong', 'Community patches'), close, refresh, share)
  if (actions.live) header.append(button('Stop updating', actions.stop))
  header.append(retry)
  panel.append(header, host, status, network, list)
  dialog.appendChild(panel)
  let closed = false, busy = false
  let owner: Publisher | null = null
  let offers: CommunityPatch[] = []
  const render = () => {
    if (closed) return
    const mine = owner ? exchange.mine(owner) : []
    share.disabled = !exchange.ready || actions.live
    host.textContent = !exchange.ready ? 'Waiting for the hive store. You can still browse.'
      : actions.live ? 'Your outlined area updates automatically. Stop updating to keep its last published version.'
      : owner ? 'Share a rectangle on ' + owner.host + '. Other cells and your room name stay private.'
      : 'Browse followed hosts. Publishing needs a home domain and a signing identity.'
    retry.hidden = !mine.some(row => row.pending)
    status.textContent = exchange.status
    const shown = new Set(mine.flatMap(row => row.prior))
    const scroll = list.scrollTop
    list.replaceChildren()
    function entry(stamp: Stamp | null, source: string, local?: Contribution) {
      const card = element('article')
      if (stamp) {
        card.append(thumbnail(stamp))
        const labels = new Set(stamp.cells.map(c => TOOLS.find(t => t.tool === c.tool)!.label.split(/ [·(]/)[0]))
        const name = [...labels].slice(0, 3).join(' · ') + (labels.size > 3 ? ' …' : '')
        card.append(element('strong', name), element('small', stamp.width + ' × ' + stamp.height + ' · ' + source))
        card.append(button('Place', () => actions.place(stamp)))
        if (local) card.append(button('Withdraw', () => actions.withdraw(local)))
      } else card.append(element('small', 'Withdrawal queued'))
      list.appendChild(card)
    }
    for (const row of mine) entry(row.stamp, row.pending ? 'Yours · queued' : 'Yours', row)
    for (const offer of offers) if (!shown.has(offer.sig)) entry(offer.stamp, offer.host + ' · ' + offer.pubkey.slice(0, 8))
    list.scrollTop = scroll
  }
  const load = async () => {
    if (busy || closed) return
    busy = true
    refresh.disabled = true
    if (!offers.length) network.textContent = 'Reading followed hosts…'
    try {
      owner = await exchange.owner()
      render()
      offers = await exchange.browse()
      network.textContent = offers.length ? 'From your hive shelf · Select Place, then tap the canvas.'
        : 'No patches received from followed hosts. Check your shelf or refresh when online.'
      render()
    } catch { network.textContent = 'Could not refresh the community. Try again when online.' }
    finally { busy = false; refresh.disabled = false }
  }
  exchange.addEventListener('change', render)
  render()
  void load()
  const timer = window.setInterval(() => {
    if (!document.hidden && !list.contains(document.activeElement)) void load()
  }, 30000)
  close.focus()
  return () => {
    closed = true
    window.clearInterval(timer)
    exchange.removeEventListener('change', render)
  }
}
