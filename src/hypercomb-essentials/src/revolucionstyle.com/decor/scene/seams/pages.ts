// revolucionstyle.com/decor/scene/seams/pages.ts
//
// SEAM: the journal as pages (D-47): the page, the icons, the list, and
// the community with its chat, over the room (scene/pages/journal-pages.ts).
// The scene lays them wherever the room itself is up, on a surface of any size
// (D-49, jwize 2026-12-23: "New pages everywhere"), and takes them away deeper
// than the room. The desk under them stands whole: `wanted` alone decides
// whether it is seen, and the desk's own specs answer it no.
//
// EVERYONE'S ENTRIES are the wall's own (journal/wall/): on a published door
// the door's wall, reading only its zone; anywhere else the hive's wall, with
// the stamp that posts the entry in its head. Each is put INSIDE the view, so
// neither covers the tabs nor holds the keys.

import { journalDoorRefuses } from '../../../journal/door/door-reads.js'
import { journalDoorStanding } from '../../../journal/door/door-standing.js'
import { journalWord } from '../../../journal/words/journal-words.js'
import { JournalPages, type PagesRoom } from '../pages/journal-pages.js'
import { pagesReader } from '../pages/pages-hear.js'
import { sceneService } from '../scene-host.js'

export type ScenePagesView = Pick<JournalPages, 'changed' | 'back' | 'edit' | 'rest' | 'drop'>
export type { PagesChoice as ScenePagesChoice, PagesThing as ScenePagesThing } from '../pages/journal-pages.js'
/** What the scene hands the views; the seam answers the rest itself. */
export type ScenePagesRoom = Omit<PagesRoom, 'writes' | 'everyone' | 'hear' | 'place'> & { readonly at: readonly string[] }

export interface ScenePages {
  /** Whether a surface this size shows the pages rather than the room. */
  wanted(host: HTMLElement): boolean
  open(room: ScenePagesRoom): ScenePagesView
  /** A thing's word in the hive's language, else as its artifact wrote it. */
  said(key: string | undefined, written: string): string
}

async function everyone(parent: HTMLElement, at: readonly string[]): Promise<() => void> {
  if (journalDoorStanding(at).door) {
    const [{ JournalDoorFace }, { journalDoorFaceDeps }] = await Promise.all([
      import('../../../journal/wall/door/door-face.js'), import('../../../journal/door/door-landing.js'),
    ])
    const face = new JournalDoorFace({ ...journalDoorFaceDeps(at), leavable: false, within: true, parent: () => parent })
    face.open()
    return () => face.close()
  }
  const { JournalWallMount } = await import('../../../journal/wall/wall-mount.js')
  const wall = new JournalWallMount({ within: true, parent: () => parent })
  wall.open(at)
  return () => wall.close()
}

export const scenePages: ScenePages = {
  wanted: host => host.clientWidth > 0 && host.clientHeight > 0,

  open: room => {
    const reader = pagesReader()
    return new JournalPages({
      ...room,
      place: room.at.join('/'),
      writes: !journalDoorRefuses('write'),
      everyone: parent => everyone(parent, room.at),
      hear: async typed => {
        const read = await reader
        const locale = sceneService<{ locale?: string }>('@hypercomb.social/I18n')?.locale || 'en'
        return read ? read(typed, room.words(), room.things(), locale) : null
      },
    })
  },

  said: (key, written) => {
    if (!key) return written
    const word = journalWord(key)
    return word && word !== key ? word : written
  },
}
