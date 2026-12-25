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

  it('paints a kind that is no finer near once, at the size it names, and wears that at both', () => {
    const leaf = Object.assign(kind('leaf', true), { sized: (): PictureSize => 'small' }), ash = kind('ash'), pictures = new Pictures([leaf, ash])
    pictures.whole()
    pictures.size = 'fine'; run(pictures)
    expect(leaf.log).toEqual(['paint leaf a small', 'wear leaf a small'])
    expect(ash.log).toEqual(['paint ash a small', 'wear ash a small', 'paint ash a fine', 'wear ash a fine'])
    // Told something else while near, it is painted again at that one size, and the old one let go.
    leaf.of = 'b'; run(pictures)
    expect(leaf.log.slice(2)).toEqual(['paint leaf b small', 'wear leaf b small', 'gone leaf a small'])
    pictures.size = 'small'; run(pictures); pictures.spare()
    expect(leaf.log.length).toBe(5)
  })

  it('lets go the other size of a kind that has become one size only', () => {
    let one = false
    const leaf = Object.assign(kind('leaf'), { sized: (size: PictureSize): PictureSize => (one ? 'small' : size) }), pictures = new Pictures([leaf])
    pictures.whole(); pictures.size = 'fine'; run(pictures)
    expect(leaf.log).toEqual(['paint leaf a small', 'wear leaf a small', 'paint leaf a fine', 'wear leaf a fine'])
    // It becomes another thing, held at one size: the fine one it wore goes when the new one is on.
    one = true; leaf.of = 'b'; run(pictures)
    expect(leaf.log.slice(4)).toEqual(['paint leaf b small', 'wear leaf b small', 'gone leaf a small', 'gone leaf a fine'])
  })

  it('counts what every picture kept takes, the worn and the others, each once', () => {
    const sized = (name: string, bytes: Record<PictureSize, number>) => {
      const one = kind(name)
      return { ...one, * paint(size: PictureSize): Spread<Picture> { const made = yield* one.paint(size); return { ...made, bytes: bytes[size] } } }
    }
    const leaf = sized('leaf', { small: 100, fine: 1000 }), ash = sized('ash', { small: 10, fine: 50 }), bare = kind('bare')
    const pictures = new Pictures([leaf, ash, bare])
    expect(pictures.bytes).toBe(0)
    pictures.whole()
    expect(pictures.bytes).toBe(110)
    pictures.size = 'fine'; run(pictures)
    expect(pictures.bytes).toBe(1160)
    pictures.size = 'small'; run(pictures); pictures.spare()
    expect(pictures.bytes).toBe(110)
    pictures.release()
    expect(pictures.bytes).toBe(0)
  })
})

describe('a kind that cannot be painted yet', () => {
  it('is passed over until it says it can be: what it wears stays, and it is asked at every step, with the size owed', () => {
    const leaf = kind('leaf'), pictures = new Pictures([leaf])
    pictures.whole()
    let ready = false
    const asked: PictureSize[] = []
    Object.assign(leaf, { ready: (size: PictureSize) => { asked.push(size); return ready } })
    leaf.log.length = 0
    leaf.of = 'b'
    for (let i = 0; i < 6; i++) pictures.step(0)
    expect(leaf.log).toEqual([])
    expect(asked).toEqual(['small', 'small', 'small', 'small', 'small', 'small'])
    expect(pictures.owes(leaf)).toBe(true)
    ready = true
    run(pictures)
    expect(leaf.log).toEqual(['paint leaf b small', 'wear leaf b small', 'gone leaf a small'])
    expect(pictures.owes(leaf)).toBe(false)
    // Nothing owed, nothing asked.
    const before = asked.length
    run(pictures)
    expect(asked).toHaveLength(before)
  })

  it('does not hold the others up: the next kind is painted meanwhile', () => {
    const leaf = kind('leaf'), ash = kind('ash'), pictures = new Pictures([leaf, ash])
    Object.assign(leaf, { ready: () => false })
    run(pictures)
    expect(leaf.log).toEqual([])
    expect(ash.log).toEqual(['paint ash a small', 'wear ash a small'])
    expect(pictures.owes(leaf)).toBe(true)
    expect(pictures.owes(ash)).toBe(false)
  })

  it('owes nothing of a kind it does not know', () => {
    const leaf = kind('leaf'), other = kind('other'), pictures = new Pictures([leaf])
    expect(pictures.owes(other)).toBe(false)
    expect(pictures.owes(leaf)).toBe(true)
  })
})

describe('a picture left half painted', () => {
  /** A kind whose painter makes something early, and writes down whether it was let go. */
  function early() {
    const log: string[] = []
    const one = {
      of: 'a', log,
      key: () => one.of,
      * paint(size: PictureSize): Spread<Picture> {
        const of = one.of
        let kept = false
        try {
          yield
          log.push(`made early ${of} ${size}`)
          yield
          yield
          kept = true
          return { release: () => { log.push(`gone ${of} ${size}`) } }
        } finally {
          if (!kept) log.push(`let go early ${of} ${size}`)
        }
      },
      wear: () => {},
    }
    return one satisfies PictureKind & Record<string, unknown>
  }

  it('is told so when it is told something else meanwhile: what it had made already is let go', () => {
    const leaf = early(), pictures = new Pictures([leaf])
    pictures.step(0); pictures.step(0)
    expect(leaf.log).toEqual(['made early a small'])
    leaf.of = 'b'
    run(pictures)
    expect(leaf.log).toEqual(['made early a small', 'let go early a small', 'made early b small'])
  })

  it('is told so when everything is released, and one that finished is not', () => {
    const leaf = early(), pictures = new Pictures([leaf])
    pictures.step(0); pictures.step(0)
    pictures.release()
    expect(leaf.log).toEqual(['made early a small', 'let go early a small'])
    const whole = early(), others = new Pictures([whole])
    run(others)
    others.release()
    expect(whole.log).toEqual(['made early a small', 'gone a small'])
  })
})
