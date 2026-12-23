// revolucionstyle.com/decor/kit/dispose.ts
//
// WHAT AN ARTIFACT MADE, AND GIVING IT BACK.
//
// An artifact owns everything from its own node inwards, and `dispose` is
// where it gives all of it back. Three kinds of thing are made, and each is
// released its own way:
//
//   the node      destroyed with every mesh that hangs from it
//   the things    shapes and materials, which a destroyed mesh leaves behind
//   the textures  each destroyed WITH the canvas it was painted on
//
// The order matters: the meshes go first, so nothing still drawn is holding a
// shape, a material or a picture when that is released.
//
// Nothing here needs a library. It asks only that a thing can be destroyed,
// so it holds whatever the lent library made.

/** A shape or a material: released by `destroy()`. */
export interface Destroyable {
  destroy(...args: never[]): void
}

/** A picture: released together with what it was painted on. */
export interface DestroyableTexture {
  destroy(destroySource?: boolean): void
}

/** The artifact's node: released with everything that hangs from it. */
export interface DestroyableNode {
  destroy(options?: { children?: boolean }): void
}

/** Everything one artifact made that it must give back. */
export class Owned {
  readonly #things: Destroyable[] = []
  readonly #textures: DestroyableTexture[] = []

  /** Remember a shape or a material. Answers it, so it is kept where it is
   *  made: `owned.thing(new p3d.Geometry3D(arrays))`. */
  thing<T extends Destroyable>(made: T): T {
    this.#things.push(made)
    return made
  }

  /** Remember a texture, to be released with its canvas. Answers it. */
  texture<T extends DestroyableTexture>(made: T): T {
    this.#textures.push(made)
    return made
  }

  /**
   * Give everything back: `node` and all that hangs from it, then the things,
   * then the textures.
   *
   * One thing already gone does not keep the rest. A node that will not go is
   * still an error, but only after everything else has been released. A
   * second call finds nothing left to release.
   */
  release(node?: DestroyableNode): void {
    try {
      node?.destroy({ children: true })
    } finally {
      for (const thing of this.#things.splice(0)) { try { thing.destroy() } catch { /* already gone */ } }
      for (const made of this.#textures.splice(0)) { try { made.destroy(true) } catch { /* already gone */ } }
    }
  }
}
