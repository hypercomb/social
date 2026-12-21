// @vitest-environment node
//
// scripts/journal-harness/no-float.spec.ts
//
// The fixture that reports the float colour buffer as missing: what a context
// answers after its prototype is patched, on a stand-in shaped like one.

import { describe, expect, it } from 'vitest'
import { FLOAT_COLOUR_BUFFER, hideExtensions, type GlLike } from './no-float.js'

/** A prototype and a context made from it, as a browser has them. */
function fakeGl(supported: string[] | null = ['EXT_color_buffer_float', 'OES_texture_float_linear', 'EXT_color_buffer_half_float']) {
  const asked: string[] = []
  const prototype: GlLike & { tag?: string } = {
    getExtension(this: { tag?: string }, name: string): unknown {
      asked.push(name)
      return { name, from: this.tag }
    },
    getSupportedExtensions(): string[] | null {
      return supported ? [...supported] : null
    },
  }
  const context = Object.create(prototype) as GlLike & { tag?: string }
  context.tag = 'this context'
  return { prototype, context, asked }
}

describe('a device with no float colour buffer', () => {
  it('hides the one extension @pixi/3d asks the context for', () => {
    expect(FLOAT_COLOUR_BUFFER).toEqual(['EXT_color_buffer_float'])
  })

  it('answers null for the hidden extension and leaves it off the list', () => {
    const { prototype, context } = fakeGl()
    hideExtensions(prototype, FLOAT_COLOUR_BUFFER)
    expect(context.getExtension('EXT_color_buffer_float')).toBeNull()
    expect(context.getSupportedExtensions()).toEqual(['OES_texture_float_linear', 'EXT_color_buffer_half_float'])
  })

  it('never asks the device for what it hides', () => {
    const { prototype, context, asked } = fakeGl()
    hideExtensions(prototype, FLOAT_COLOUR_BUFFER)
    context.getExtension('EXT_color_buffer_float')
    expect(asked).toEqual([])
  })

  it('changes nothing else: every other extension is the device\'s own answer, on the same context', () => {
    const { prototype, context, asked } = fakeGl()
    hideExtensions(prototype, FLOAT_COLOUR_BUFFER)
    expect(context.getExtension('OES_texture_float_linear')).toEqual({ name: 'OES_texture_float_linear', from: 'this context' })
    expect(context.getExtension('EXT_color_buffer_half_float')).toEqual({ name: 'EXT_color_buffer_half_float', from: 'this context' })
    expect(asked).toEqual(['OES_texture_float_linear', 'EXT_color_buffer_half_float'])
  })

  it('covers contexts made before and after the patch alike', () => {
    const { prototype, context } = fakeGl()
    hideExtensions(prototype, FLOAT_COLOUR_BUFFER)
    const later = Object.create(prototype) as GlLike
    expect(context.getExtension('EXT_color_buffer_float')).toBeNull()
    expect(later.getExtension('EXT_color_buffer_float')).toBeNull()
  })

  it('wraps once however often it is called, and adds to what is hidden', () => {
    const { prototype, context } = fakeGl()
    hideExtensions(prototype, FLOAT_COLOUR_BUFFER)
    const wrapped = prototype.getExtension
    hideExtensions(prototype, ['EXT_color_buffer_half_float'])
    expect(prototype.getExtension).toBe(wrapped)
    expect(context.getExtension('EXT_color_buffer_half_float')).toBeNull()
    expect(context.getExtension('EXT_color_buffer_float')).toBeNull()
    expect(context.getSupportedExtensions()).toEqual(['OES_texture_float_linear'])
  })

  it('passes on a lost context\'s null list', () => {
    const { prototype, context } = fakeGl(null)
    hideExtensions(prototype, FLOAT_COLOUR_BUFFER)
    expect(context.getSupportedExtensions()).toBeNull()
  })

  it('leaves no mark a page could trip over when it lists the prototype', () => {
    const { prototype } = fakeGl()
    hideExtensions(prototype, FLOAT_COLOUR_BUFFER)
    expect(Object.keys(prototype).sort()).toEqual(['getExtension', 'getSupportedExtensions'])
  })
})
