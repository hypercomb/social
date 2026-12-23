import { describe, expect, it } from 'vitest'
import { Owned } from './dispose.js'

/** Something that writes down, in one shared list, how it was destroyed. */
const pretend = (name: string, log: string[], fails = false) => ({
  destroy(...args: unknown[]): void {
    log.push(`${name}(${args.map(arg => JSON.stringify(arg)).join(',')})`)
    if (fails) throw new Error(`${name} was already gone`)
  },
})

describe('Owned', () => {
  it('answers what it is given, so a thing is kept where it is made', () => {
    const owned = new Owned()
    const shape = pretend('shape', [])
    const picture = pretend('picture', [])
    expect(owned.thing(shape)).toBe(shape)
    expect(owned.texture(picture)).toBe(picture)
  })

  it('gives back the node and all on it, then the things, then the textures with their canvases', () => {
    const log: string[] = []
    const owned = new Owned()
    // Kept in the order an artifact makes them: a picture before its material.
    owned.texture(pretend('leaf', log))
    owned.thing(pretend('material', log))
    owned.thing(pretend('shape', log))
    owned.texture(pretend('band', log))

    owned.release(pretend('node', log))

    expect(log).toEqual([
      'node({"children":true})',
      'material()',
      'shape()',
      'leaf(true)',
      'band(true)',
    ])
  })

  it('does not let one thing already gone keep the rest', () => {
    const log: string[] = []
    const owned = new Owned()
    owned.thing(pretend('material', log, true))
    owned.thing(pretend('shape', log))
    owned.texture(pretend('leaf', log, true))
    owned.texture(pretend('band', log))

    expect(() => owned.release(pretend('node', log))).not.toThrow()

    expect(log).toEqual(['node({"children":true})', 'material()', 'shape()', 'leaf(true)', 'band(true)'])
  })

  it('releases what it holds when there is no node to take away', () => {
    const log: string[] = []
    const owned = new Owned()
    owned.thing(pretend('shape', log))
    owned.texture(pretend('leaf', log))
    owned.release()
    expect(log).toEqual(['shape()', 'leaf(true)'])
  })

  it('finds nothing left the second time', () => {
    const log: string[] = []
    const owned = new Owned()
    owned.thing(pretend('shape', log))
    owned.texture(pretend('leaf', log))
    owned.release()
    owned.release()
    expect(log).toEqual(['shape()', 'leaf(true)'])
  })

  it('holds what is made after a release, for the next one', () => {
    const log: string[] = []
    const owned = new Owned()
    owned.thing(pretend('first', log))
    owned.release()
    owned.thing(pretend('second', log))
    owned.release()
    expect(log).toEqual(['first()', 'second()'])
  })

  it('still releases everything when the node will not go, and says the node failed', () => {
    const log: string[] = []
    const owned = new Owned()
    owned.thing(pretend('shape', log))
    owned.texture(pretend('leaf', log))

    expect(() => owned.release(pretend('node', log, true))).toThrow('node was already gone')

    expect(log).toEqual(['node({"children":true})', 'shape()', 'leaf(true)'])
  })

  it('keeps each artifact its own', () => {
    const log: string[] = []
    const one = new Owned(), other = new Owned()
    one.thing(pretend('one', log))
    other.thing(pretend('other', log))
    one.release()
    expect(log).toEqual(['one()'])
  })
})
