// games/solomon/hive/creations-store.ts
//
// Custom levels are the participant's own record, NOT layer state (a level in
// the layer would skew the lineage signature across peers). They live in the
// `solomon:levels` document pool — the saved creations and the designer's
// draft as two documents (preferences/participant-document.ts). The old
// localStorage keys are read once as a fallback and never written again.

import { ParticipantDocument } from '../../../preferences/participant-document.js'
import {
  CREATION_ID, applyCreationEdit, creationRowId, readableCreation, type Creation, type CreationEdit,
} from '../rooms/creations.js'
import { cloneLevel, sanitizeLevel, type LevelDef } from '../rooms/room-format.js'

const LEGACY_KEY = 'hc:solomon-levels'
const LEGACY_DRAFT_KEY = 'hc:solomon-designer:draft'
export const SOLOMON_LEVELS_MEANING = 'solomon:levels'

let creationsDocument: ParticipantDocument<unknown[]> | null = null
const creationsDoc = (): ParticipantDocument<unknown[]> => creationsDocument ??= new ParticipantDocument<unknown[]>({
  meaning: SOLOMON_LEVELS_MEANING,
  subKey: 'creations',
  legacyKey: LEGACY_KEY,
  empty: [],
  parse: raw => Array.isArray(raw) ? raw : null,
})

let draftDocument: ParticipantDocument<unknown> | null = null
const draftDoc = (): ParticipantDocument<unknown> => draftDocument ??= new ParticipantDocument<unknown>({
  meaning: SOLOMON_LEVELS_MEANING,
  subKey: 'draft',
  keep: 'current',   // the designer's autosave, not a save
  legacyKey: LEGACY_DRAFT_KEY,
  empty: null,
  parse: raw => raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : null,
})

export function newCreationId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join('')
}

/** Edits made before the record was read from its pool. They wait, so an
 *  early save can never write a shorter list over the stored one. */
let waiting: CreationEdit[] = []

/** The rows as they stand, with any waiting edits applied. */
function creationRows(): unknown[] {
  return waiting.reduce<unknown[]>(applyCreationEdit, [...creationsDoc().value])
}

/** Writes the edits once the record has been read from its pool. */
function editCreations(edit: CreationEdit): void {
  const doc = creationsDoc()
  waiting.push(edit)
  if (waiting.length > 1) return
  const land = (): void => {
    const edits = waiting
    waiting = []
    doc.write(edits.reduce<unknown[]>(applyCreationEdit, [...doc.value]))
  }
  if (doc.hydrated) land()
  else doc.addEventListener('hydrated', land, { once: true })
}

/** Every saved level this version can read in full, in the order filed. Rows
 *  are stored as a LevelDef carrying `id` + `savedAt`, so the key stays
 *  readable as a plain level list. A row it cannot read is kept, never shown. */
export function loadCreations(): Creation[] {
  const creations: Creation[] = []
  for (const row of creationRows()) {
    const level = readableCreation(row)
    if (!level) continue
    const r = row as Record<string, unknown>
    let id = creationRowId(row)
    // A level saved before creations had identities gets one now, written back
    // once (as the same row plus its id) so the same id comes back every read.
    if (!id) { id = newCreationId(); editCreations({ kind: 'mint', bytes: JSON.stringify(row), id }) }
    const savedAt = typeof r['savedAt'] === 'number' && Number.isFinite(r['savedAt']) ? r['savedAt'] : 0
    creations.push({ id, savedAt, level })
  }
  return creations
}

export function loadCustomLevels(): LevelDef[] {
  return loadCreations().map(c => c.level)
}

/** File a level: over the creation `id` names, or as a new creation when `id`
 *  is null (or names nothing saved). */
export function saveCreation(level: LevelDef, id: string | null): Creation {
  loadCreations()
  const creation: Creation = {
    id: id && CREATION_ID.test(id) ? id : newCreationId(),
    savedAt: Date.now(),
    level: cloneLevel(level),
  }
  editCreations({ kind: 'put', id: creation.id, row: { ...creation.level, id: creation.id, savedAt: creation.savedAt } })
  return creation
}

/** Forget saved levels — only for ids the delete area destroyed. A local forget:
 *  an exported copy is untouched. Returns how many went. */
export function forgetCreations(ids: ReadonlySet<string>): number {
  const gone = creationRows().filter(row => ids.has(creationRowId(row))).length
  if (gone > 0) editCreations({ kind: 'forget', ids: new Set(ids) })
  return gone
}

/** The designer's canvas between visits: what is on it, the creation it is filed
 *  as (null = not saved yet), and the tool in hand. Written as it changes, read
 *  when the designer opens — the designer is sticky across closes and reloads. */
export interface DesignerDraft { level: LevelDef; editingId: string | null; tool: string }

export function loadDesignerDraft(): DesignerDraft | null {
  try {
    const raw = draftDoc().value as Record<string, unknown> | null
    const level = raw ? sanitizeLevel(raw['level']) : null
    if (!raw || !level) return null
    const id = raw['editingId']
    return { level, editingId: typeof id === 'string' && CREATION_ID.test(id) ? id : null, tool: String(raw['tool'] ?? '') }
  } catch { return null }
}

export function saveDesignerDraft(draft: DesignerDraft): void {
  draftDoc().write(draft)
}
