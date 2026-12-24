import { describe, expect, it } from 'vitest'
import type { Spread } from '../../kit/spread.js'
import { Pictures, type Picture, type PictureKind, type PictureSize } from './cigar-pictures.js'

/** A kind whose pictures take five steps each, writing down all that is asked of it. */
function kind(name: string, slow = false) {
  const log: string[] = []
  let left = 0
  const one = {
    of: 'a', log, get alive() { return left },
    slow: () => slow,
    key: () => one.of,
    * paint(size: PictureSize): Spread<Picture> {
      const what = `${name} ${one.of} ${size}`
      log.push(`paint ${what}`)
      for (let i = 0; i < 4; i++) yield
      left++
      return Object.assign({ release: () => { left--; log.push(`gone ${what}`) } }, { what })
    },
    wear: (picture: Picture) => { log.push(`wear ${(picture as { what?: string }).what}`) },
  }
  return one satisfies PictureKind & Record<string, unknown>
}
/** Step until nothing is owed. */
const run = (pictures: Pictures): void => { for (let i = 0; i < 60; i++) pictures.step(0) }

describe('the pictures it wears', () => {
  it('paints a little at a time and puts one on only when it is whole', () => {
    const leaf = kind('leaf'), pictures = new Pictures([leaf])
    for (let i = 0; i < 4; i++) pictures.step(0)
    expect(leaf.log).toEqual(['paint leaf a small'])
    pictures.step(0)
    expect(leaf.log).toEqual(['paint leaf a small', 'wear leaf a small'])
  })

  it('never finishes two in one frame, however much time there is', () => {
    const leaf = kind('leaf'), ash = kind('ash'), pictures = new Pictures([leaf, ash])
    pictures.step(1e6)
    expect([leaf.alive, ash.alive]).toEqual([1, 0])
    pictures.step(1e6)
    expect([leaf.alive, ash.alive]).toEqual([1, 1])
  })

  it('goes near and back with nothing painted again', () => {
    const leaf = kind('leaf'), pictures = new Pictures([leaf])
    pictures.whole()
    pictures.size = 'fine'; run(pictures)
    leaf.log.length = 0
    for (let i = 0; i < 3; i++) { pictures.size = 'small'; run(pictures); pictures.size = 'fine'; run(pictures) }
    expect(leaf.log.some(line => line.startsWith('paint') || line.startsWith('gone'))).toBe(false)
    expect(leaf.log.slice(0, 2)).toEqual(['wear leaf a small', 'wear leaf a fine'])
    pictures.size = 'small'; run(pictures); pictures.spare()
    expect(leaf.log.at(-1)).toBe('gone leaf a fine')
    expect(leaf.alive).toBe(1)
  })

  it('paints only the kind whose own words changed, and lets go what it no longer is', () => {
    const leaf = kind('leaf'), ash = kind('ash'), pictures = new Pictures([leaf, ash])
    pictures.whole(); pictures.size = 'fine'; run(pictures)
    leaf.log.length = ash.log.length = 0
    leaf.of = 'b'; run(pictures)
    expect(ash.log).toEqual([])
    expect(leaf.log).toEqual(['paint leaf b fine', 'wear leaf b fine', 'gone leaf a fine', 'gone leaf a small'])
  })

  it('drops one half painted when it is told something else meanwhile', () => {
    const leaf = kind('leaf'), pictures = new Pictures([leaf])
    pictures.whole()
    leaf.of = 'b'; pictures.step(0); pictures.step(0)
    leaf.of = 'c'; run(pictures)
    expect(leaf.log.filter(line => line.startsWith('wear'))).toEqual(['wear leaf a small', 'wear leaf c small'])
  })

  it('shows the small one first where the fine one is long in coming', () => {
    const leaf = kind('leaf', true), pictures = new Pictures([leaf])
    pictures.whole(); pictures.size = 'fine'; run(pictures)
    leaf.log.length = 0
    leaf.of = 'b'; run(pictures)
    expect(leaf.log.filter(line => line.startsWith('wear'))).toEqual(['wear leaf b small', 'wear leaf b fine'])
  })

  it('lets everything go', () => {
    const leaf = kind('leaf'), pictures = new Pictures([leaf])
    pictures.whole(); pictures.size = 'fine'; run(pictures)
    pictures.release()
    expect(leaf.alive).toBe(0)
  })
})
