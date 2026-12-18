// games/bubble/parts/pack-kit.ts
//
// THE KIT: turns what packs author (TypeScript sources) into row texts,
// resolving the parts it places to signatures through the context and
// writing their place marks. No hash is ever written by hand. The overlay
// and the look hand it to suppliers in their context, so a pack never
// imports it.

import type { RoundDefinition } from '../rounds/round-format.js'
import { canonicalPartText, readPartText, type PartKind, type PartValue, type PlaceAt } from './parts-format.js'
import type { PackKit, SupplierContext } from './parts-key.js'

/** A part to write, and where in its world a mark puts it. */
interface Placed<K extends PartKind> {
  readonly kind: K
  readonly value: PartValue[K]
  readonly at: PlaceAt
}

/** A part's text as the composition will sign it: written, read back and
 *  written again, so a mark names the very row the catalog holds (an old
 *  spelling such as `special: spark` is signed as the word it became). A part
 *  the reader refuses keeps its first text; the composition refuses it. */
function signedText<K extends PartKind>(kind: K, value: PartValue[K]): string {
  const text = canonicalPartText(kind, value)
  const reading = readPartText(text)
  return reading.kind === null || reading.value === null ? text : canonicalPartText(reading.kind, reading.value)
}

/** Each part's row, then its mark in `world`, in the order given. */
async function placedTexts(world: string, parts: readonly Placed<PartKind>[], context: SupplierContext): Promise<string[]> {
  const texts = parts.map(part => signedText(part.kind, part.value))
  const sigs = await Promise.all(texts.map(text => context.sign(text)))
  return parts.flatMap((part, index) => [texts[index], canonicalPartText('place', { part: sigs[index], world, at: part.at })])
}

const round = (definition: RoundDefinition, at: PlaceAt): Placed<'round'> => ({ kind: 'round', value: definition, at })

export const packKit: PackKit = {
  async worldPackTexts(world, pack, context) {
    const parts: Placed<PartKind>[] = []
    // A new world brings its own row, and its order mark when it names one.
    if (pack.world && pack.order !== undefined) parts.push({ kind: 'world', value: pack.world, at: { kind: 'order', order: pack.order } })
    const slots = Object.keys(pack.fixed).map(Number).sort((a, b) => a - b)
    for (const slot of slots) parts.push(round(pack.fixed[slot], { kind: 'slot', slot }))
    for (const definition of pack.easy) parts.push(round(definition, { kind: 'tier', tier: 'easy' }))
    for (const definition of pack.hard) parts.push(round(definition, { kind: 'tier', tier: 'hard' }))
    for (const definition of pack.bonus) parts.push(round(definition, { kind: 'bonus' }))
    if (pack.gem) parts.push(round(pack.gem, { kind: 'gem' }))
    if (pack.ladder) parts.push({ kind: 'ladder', value: pack.ladder, at: { kind: 'ladder' } })
    const texts = await placedTexts(world, parts, context)
    // A world with no order mark is still a row the look can show.
    if (pack.world && pack.order === undefined) texts.unshift(canonicalPartText('world', pack.world))
    if (pack.offer) texts.push(canonicalPartText('offer', pack.offer))
    return texts
  },
  async bossPackTexts(rooms, context) {
    const texts: string[] = []
    for (const source of rooms) {
      texts.push(...await placedTexts(source.world, [{
        kind: 'boss', value: { class: source.class, health: source.health ?? null, room: source.room }, at: { kind: 'boss' },
      }], context))
    }
    return texts
  },
  async mazePackTexts(mazes, context) {
    const texts: string[] = []
    for (const source of mazes) texts.push(...await placedTexts(source.world, [{ kind: 'maze', value: source.maze, at: { kind: 'maze' } }], context))
    return texts
  },
  async keepsakePackTexts(sets, context) {
    const texts: string[] = []
    for (const source of sets) texts.push(...await placedTexts(source.world, [{ kind: 'keepsakes', value: source.set, at: { kind: 'keepsakes' } }], context))
    return texts
  },
  rowTexts(kind, rows) {
    return rows.map(row => canonicalPartText(kind, row))
  },
}
