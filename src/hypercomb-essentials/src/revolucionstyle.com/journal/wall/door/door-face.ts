// revolucionstyle.com/journal/wall/door/door-face.ts
//
// THE WALL ON A PUBLISHED DOOR (W2-22). Puts the door's wall up over the page,
// reads the door's own zone (door-face-read.ts), draws it (door-face-view.ts)
// and fetches each card's still by its signature as it is wanted, showing it
// in place when it arrives. Read only: no shelf is asked for, no count is told
// to a shelf, nothing is hidden, nothing is kept.
//
//   - A still is wanted when its print comes near the window (the view watches
//     each print), and no more than HOST_CONCURRENCY covers are asked at once,
//     as the wall's own reader asks hosts (../wall-read.ts, mapBounded). A door
//     with hundreds of entries asks for the few on show, a few at a time. The
//     queue is the wall's own (../wall-covers.ts): the wall and the door show
//     their stills the same way.
//   - A cover that got no answer is asked again on "Try again"; one whose
//     bytes were served and were not its picture is not.
//   - With no zone to read (anywhere that is not a published door) there is
//     nothing to show: it does not go up unless it can be left, and then it
//     says the wall could not be read, never that it is empty.
//
//   - On a door whose face the wall IS, there is nothing behind it to go back
//     to (recipe/recipe-catalogue-view.drone.ts: "the face holds"), so it has
//     no Close and Escape does not take it down. Where it is opened over
//     something (a hive, a spec), `leavable` gives it both.
//   - A zone that did not answer is named, with "Try again". The invitation to
//     be the first is shown only when the zone answered and offers nothing.
//   - A language chosen while it is up draws it again in that language; the
//     pictures already read stay.
//   - Every object URL it made is let go when it comes down.
//
// Who opens it is the journal's: the wall's bee, on a shell that only reads,
// or the door's landing. Nothing here registers.

import { EffectBus } from '@hypercomb/core'
import { journalWord } from '../../words/journal-words.js'
import { WallCovers } from '../wall-covers.js'
import type { WallCard, WallGroup } from '../wall-read.js'
import { journalDoorZone, readJournalDoor, type JournalDoorIo, type JournalDoorRead } from './door-face-read.js'
import { journalDoorWall, type JournalDoorViewHandle } from './door-face-view.js'

/** Who holds the keys while the door's wall is up. */
export const JOURNAL_DOOR_OWNER = 'journal-door'
export const JOURNAL_DOOR_HOST_ID = 'hc-journal-door-host'

// Placed as the other pages over the hive are: inside the shell's insets.
const HOST_STYLE =
  'position:fixed;' +
  'top:max(var(--hc-inset-top,0px),var(--hc-safe-top,0px));' +
  'left:var(--hc-controls-left,var(--hc-inset-left,0px));' +
  'right:max(var(--hc-inset-right,0px),var(--hc-controls-right,0px));' +
  'bottom:calc(max(var(--hc-controls-bottom,0px),var(--hc-safe-bottom,0px)) + var(--hc-mobile-row-lift,0px));' +
  'z-index:60001;overflow:hidden;'

// Put inside a view that has its own frame (D-47): it fills the room it is given.
const WITHIN_STYLE = 'position:absolute;inset:0;overflow:hidden;'

/** What the door's wall does its work with. Every part optional. */
export interface JournalDoorDeps {
  /** The zone read; the door the page was served from when left out. */
  zone?(): string
  /** How the zone is read and a cover is fetched (door-face-read.ts). */
  io?: JournalDoorIo
  /** The whole read, in place of `readJournalDoor`. */
  read?(zone: string): Promise<JournalDoorRead>
  /** True when it is opened over something it can return to: then it has Close, and Escape. */
  leavable?: boolean
  /** Open an entry where it can be read (the read-only scene), from a print's back. */
  open?(card: WallCard): void
  /** Can this card's entry be opened here (the door's landing knows which a tile here holds): where it answers false, the card offers no way in. Left out, every card offers one where `open` is given. */
  openable?(card: WallCard): boolean
  /** The empty wall's one press: begin an entry. */
  write?(): void
  /** Put inside another view (the journal's community tab at phone width): it fills its parent, covers nothing, takes no focus and holds no keys. */
  readonly within?: boolean
  /** Where it is put. */
  parent?(): HTMLElement
  say?(key: string, params?: Record<string, string | number>): string
}

export class JournalDoorFace {
  readonly #deps: JournalDoorDeps
  #host: HTMLElement | null = null
  #view: JournalDoorViewHandle | null = null
  #covers: WallCovers | null = null
  #offs: (() => void)[] = []
  #back: HTMLElement | null = null
  #zone = ''
  #groups: readonly WallGroup[] = []
  #unreached: readonly string[] = []
  #failed = false
  #loading = false
  #read = 0

  constructor(deps: JournalDoorDeps = {}) { this.#deps = deps }

  get isOpen(): boolean { return this.#host !== null }

  /** What the wall holds now, by cigar. For a spec and a still. */
  get groups(): readonly WallGroup[] { return this.#groups }

  #say(key: string, params?: Record<string, string | number>): string {
    return (this.#deps.say ?? journalWord)(key, params)
  }

  /** How many covers are being asked for now. For a spec. */
  get asking(): number { return this.#covers?.asking ?? 0 }

  /** Put the door's wall up, or bring it forward when it is up. Not on a page with no zone, unless it can be left. */
  open(): void {
    if (this.#host) { this.#view?.element.focus(); return }
    let zone = ''
    try { zone = (this.#deps.zone ?? journalDoorZone)() } catch { zone = '' }
    // No door to read and nothing to go back to: putting it up would hold the keys behind a wall that says nothing true.
    if (!zone && this.#deps.leavable !== true) return
    this.#back = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const host = document.createElement('div')
    host.id = JOURNAL_DOOR_HOST_ID
    host.setAttribute('style', this.#deps.within ? WITHIN_STYLE : HOST_STYLE)
    host.setAttribute('data-consumes-wheel', '')
    this.#host = host
    this.#covers = new WallCovers(this.#deps.io ?? {}, () => this.#view)
    this.#zone = zone
    this.#build()
    ;(this.#deps.parent?.() ?? document.body).appendChild(host)
    if (!this.#deps.within) {
      this.#view?.element.focus()
      EffectBus.emitTransient('keymap:hold', { reason: JOURNAL_DOOR_OWNER })
    }
    this.#offs.push(EffectBus.on('locale:changed', () => { if (this.#host) { this.#build(); this.#paint() } }))
    void this.#readAll()
  }

  /** Take it down, give the keys back, and let every picture go. */
  close(): void {
    const host = this.#host
    if (!host) return
    this.#host = null
    this.#read++
    for (const off of this.#offs.splice(0)) { try { off() } catch { /* already gone */ } }
    this.#view?.dispose()
    this.#view = null
    host.remove()
    this.#covers?.dispose()
    this.#covers = null
    this.#groups = []
    this.#unreached = []
    this.#failed = false
    this.#loading = false
    if (!this.#deps.within) EffectBus.emitTransient('keymap:release', { reason: JOURNAL_DOOR_OWNER })
    const back = this.#back
    this.#back = null
    if (back?.isConnected) back.focus()
  }

  /** Read the zone again, and ask again for every cover that got no answer: the slip's "Try again". */
  retry(): void {
    if (!this.#host) return
    this.#covers?.forgetMisses()
    void this.#readAll()
  }

  #build(): void {
    const host = this.#host
    if (!host) return
    this.#view?.dispose()
    const view = journalDoorWall({
      retry: () => this.retry(),
      ...(this.#deps.leavable ? { close: () => this.close() } : {}),
      ...(this.#deps.open ? { open: (card: WallCard) => this.#deps.open?.(card) } : {}),
      ...(this.#deps.openable ? { openable: (card: WallCard) => this.#deps.openable?.(card) !== false } : {}),
      ...(this.#deps.write ? { write: () => this.#deps.write?.() } : {}),
      want: (card: WallCard) => this.#covers?.want(card),
    }, (key, params) => this.#say(key, params))
    this.#view = view
    host.replaceChildren(view.element)
  }

  #paint(): void {
    this.#view?.update({
      groups: this.#groups,
      zone: this.#zone,
      loading: this.#loading,
      unreached: this.#loading ? [] : this.#unreached,
      failed: !this.#loading && this.#failed,
      ...(this.#covers ? { pictures: this.#covers.pictures } : {}),
    })
  }

  async #readAll(): Promise<void> {
    const ticket = ++this.#read
    this.#loading = true
    this.#paint()
    if (!this.#zone) {
      // Nothing was asked, so nothing can be said to be empty.
      this.#groups = []
      this.#unreached = []
      this.#failed = true
      this.#loading = false
      this.#paint()
      return
    }
    const read = await (this.#deps.read ?? ((zone: string) => readJournalDoor(zone, this.#deps.io ?? {})))(this.#zone)
      .catch((): JournalDoorRead => ({ groups: [], zone: this.#zone, failed: true }))
    if (ticket !== this.#read || !this.#host) return
    this.#groups = read.groups
    this.#unreached = read.unreached ?? []
    this.#failed = read.failed === true
    this.#loading = false
    this.#paint()
  }
}
