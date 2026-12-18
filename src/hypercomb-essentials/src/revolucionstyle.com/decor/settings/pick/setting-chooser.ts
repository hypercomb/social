// revolucionstyle.com/decor/settings/pick/setting-chooser.ts
//
// THE ROOMS, DEALT AS CARDS. The chooser is the journal's picker panel
// (kit/picker-panel/): the wooden drawer drawn out beside the room card, the
// question on its back, and every room the scene can stand the journal in
// dealt into it as a paper card. Each card carries a window onto its room:
// the same picture the room card carries in the room (setting-picture.ts),
// its lamp, its desk and the sheet on it, painted in that room's own look, so
// a room is shown one way wherever it is shown. The room the journal stands
// in comes up chosen, with its tick. Choosing one is one decision (`one`),
// and no words can be typed as a room (`typed` false): a room is one the
// registry has.
//
// The drawer is the panel's own in every other way: it lifts and tilts
// toward the hand, deals with reduced motion as a fade, takes the arrows,
// Home, End and letters (to search), and a press outside it is "that will
// do". Escape is the scene's, which closes it (scene/seams/setting.ts).
//
// THE PICTURE is painted as numbers and laid on the card as an image where
// the page can turn numbers into one (a canvas); where it cannot, the window
// is drawn by the sheet from the same colours (`roomColours`): the ground
// pooled and fallen to its corners, the desk band and the sheet on it.
//
// EVERY COLOUR IS A LOOK'S. A card's window reads each of its room's colours
// from a custom property set on that card from the room's look; this file
// writes no colour. The rest of the card is the panel's.

import { openPickerPanel, placePickerPanel, type PickerPanel } from '../../kit/picker-panel/picker-panel.js'
import { RADIUS, SPACE, rem, type Look } from '../../look/journal-look.js'
import { ROOM_PICTURE, paintRoomWindow, roomColours, type RoomColours } from './setting-picture.js'
import { SETTING_KEYS, settingWord } from './setting-word.js'

/** A room, as the chooser deals it. */
export interface SettingRoomCard {
  /** Its word. */
  readonly name: string
  /** What it is called, in the participant's language. */
  readonly label: string
  /** Its look, which its card's window is painted in. */
  readonly look: Look
}

export interface SettingChooserAsk {
  /** The surface it comes up on. */
  readonly host: HTMLElement
  /** The rooms, in the order the registry holds them. */
  readonly rooms: readonly SettingRoomCard[]
  /** The room the journal stands in now. */
  readonly current: string
  /** Where the room card stands on the surface, so the drawer comes out of it. */
  readonly at?: { readonly x: number; readonly y: number; readonly width?: number } | null
  /** A room was chosen. */
  chose(room: string): void
  /** A press outside the drawer: "that will do". */
  away(): void
}

/** The chooser's class, on the panel; `-room` on each room's card. */
export const SETTING_CHOOSER_CLASS = 'hc-journal-setting-pick'

/** The colours of its room a card's window is drawn in where no picture can be laid. */
export const ROOM_CARD_COLOURS = ['lit', 'ground', 'far', 'corner', 'lamp', 'shade', 'desk', 'deskEdge', 'sheet', 'sheetShadow'] as const satisfies readonly (keyof RoomColours)[]

/** The custom property one of a room's colours is set on its card under. */
export const roomCardProperty = (colour: keyof RoomColours): string => `--hc-room-${colour.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)}`

/** The custom property the room's picture is laid on its card under. */
export const ROOM_PICTURE_PROPERTY = '--hc-room-picture'

/** How finely a card's picture is painted: twice the window's size on the page. */
export const ROOM_WINDOW_PIXELS = Object.freeze({ width: 240, height: 140 })

/** Up to this many rooms, every one is in sight at once: the blank card that
 *  searches them is put away (a letter typed still searches). */
export const SETTING_ROOMS_IN_SIGHT = 6

const room = (colour: keyof RoomColours): string => `var(${roomCardProperty(colour)})`
const pct = (part: number): string => `${Math.round(part * 1000) / 10}%`

/** One layer of a card's window: what is drawn, where, and how large. */
interface WindowLayer { readonly image: string; readonly at: string; readonly size: string }

/** The window on each room's card: above its name, the width of the card. The
 *  picture where one was laid; under it, the same picture drawn by the sheet. */
function roomSheet(): string {
  const C = `.${SETTING_CHOOSER_CLASS}-room`
  const p = ROOM_PICTURE
  const sheetW = p.sheet.right - p.sheet.left, sheetH = p.sheet.bottom - p.sheet.top
  const solid = (colour: keyof RoomColours): string => `linear-gradient(${room(colour)},${room(colour)})`
  // A layer w wide whose left edge is at x lies at x / (1 - w) of the window.
  const lying = (x: number, y: number): string => `${pct(x / (1 - sheetW))} ${pct(y / (1 - sheetH))}`
  const layers: readonly WindowLayer[] = [
    { image: `var(${ROOM_PICTURE_PROPERTY},none)`, at: '0 0', size: 'cover' },
    // The sheet on the desk, and its shadow fallen to the lower right.
    { image: solid('sheet'), at: lying(p.sheet.left, p.sheet.top), size: `${pct(sheetW)} ${pct(sheetH)}` },
    { image: solid('sheetShadow'), at: lying(p.sheet.left + p.sheet.fall, p.sheet.top + p.sheet.fall), size: `${pct(sheetW)} ${pct(sheetH)}` },
    // The desk across the foot, its top edge a band deeper.
    { image: `linear-gradient(${room('deskEdge')} 0 ${pct(p.desk.edge / (1 - p.desk.top))},${room('desk')} 0)`, at: '0 100%', size: `100% ${pct(1 - p.desk.top)}` },
    // The ground, lit where its light pools and fallen toward its corners.
    { image: `radial-gradient(ellipse 62% 78% at ${pct(p.pool.x)} ${pct(p.pool.y)},${room('lit')} 0%,${room('ground')} 55%,${room('far')} 80%,${room('corner')} 100%)`, at: '0 0', size: '100% 100%' },
  ]
  return [
    // The rooms lie as an even pair (or row): each card shares the row alike,
    // so a long name (the Italian desk's) wraps under its window instead of
    // pushing its neighbour off the row.
    `${C}{flex:1 1 0;flex-flow:row wrap;min-width:${rem(SPACE.xxl * 3)};max-width:min(100%,${rem(SPACE.xxl * 4.4)})}`,
    `.${SETTING_CHOOSER_CLASS}[data-in-sight] .hc-journal-picker-write{display:none}`,
    `${C}::after{content:"";order:-1;flex-basis:100%;box-sizing:border-box;height:${rem(SPACE.xxl * 1.75)};`
      + `margin-block-end:${rem(SPACE.sm)};border-radius:${RADIUS.control};border:${rem(SPACE.hair)} solid ${room('deskEdge')};`
      + `background-color:${room('ground')};background-repeat:no-repeat;`
      + `background-image:${layers.map(layer => layer.image).join(',')};`
      + `background-position:${layers.map(layer => layer.at).join(',')};`
      + `background-size:${layers.map(layer => layer.size).join(',')}}`,
  ].join('\n')
}

/** Give the surface the chooser's sheet, once. */
function sheetOnce(host: HTMLElement): void {
  if (host.querySelector('style[data-journal-sheet="setting-pick"]')) return
  const style = document.createElement('style')
  style.dataset['journalSheet'] = 'setting-pick'
  style.textContent = roomSheet()
  host.appendChild(style)
}

/** The room's picture as an image the page can lay on a card, where it can
 *  turn numbers into one; null where it cannot. */
export function roomPictureUrl(look: Look): string | null {
  if (typeof document === 'undefined') return null
  const { width, height } = ROOM_WINDOW_PIXELS
  try {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    const image = ctx.createImageData(width, height)
    image.data.set(paintRoomWindow(width, height, look))
    ctx.putImageData(image, 0, 0)
    return canvas.toDataURL('image/png')
  } catch {
    return null
  }
}

/** Open the chooser on its host, placed beside the room card. */
export function openSettingChooser(ask: SettingChooserAsk): PickerPanel {
  sheetOnce(ask.host)
  const byName = new Map(ask.rooms.map(one => [one.name, one]))
  const panel = openPickerPanel({
    host: ask.host,
    title: settingWord(SETTING_KEYS.title),
    label: settingWord(SETTING_KEYS.ask),
    items: ask.rooms.map(one => ({ label: one.label, id: one.name })),
    chosen: byName.has(ask.current) ? [ask.current] : [],
    one: true,
    typed: false,
    name: SETTING_CHOOSER_CLASS,
    chose: item => { if (item.id && byName.has(item.id)) ask.chose(item.id) },
    away: () => ask.away(),
  })
  // Each card is dealt in the order the rooms were given: paint its window.
  const cards = [...panel.element.querySelectorAll<HTMLButtonElement>('.hc-journal-picker-option')]
  const byLabel = new Map(ask.rooms.map(one => [one.label, one]))
  for (const card of cards) {
    const one = byLabel.get(card.childNodes[0]?.textContent ?? '')
    if (!one) continue
    card.classList.add(`${SETTING_CHOOSER_CLASS}-room`)
    card.dataset['room'] = one.name
    const colours = roomColours(one.look)
    for (const colour of ROOM_CARD_COLOURS) card.style.setProperty(roomCardProperty(colour), colours[colour])
    const url = roomPictureUrl(one.look)
    if (url) card.style.setProperty(ROOM_PICTURE_PROPERTY, `url("${url}")`)
  }
  // A few rooms, one of them chosen, are all in sight: nothing to search for.
  // The chosen card has the focus, so putting the blank card away takes none.
  if (ask.rooms.length <= SETTING_ROOMS_IN_SIGHT && byName.has(ask.current)) panel.element.dataset['inSight'] = ''
  placePickerPanel(panel.element, ask.host, { at: ask.at ?? null })
  return panel
}
