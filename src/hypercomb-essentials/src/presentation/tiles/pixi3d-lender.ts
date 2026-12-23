// presentation/tiles/pixi3d-lender.ts
//
// THE HIVE LENDS ITS 3D.
//
// A 3D thing the hive stores as a resource — the cigar lounge
// (scripts/lounge3d/bundle-lounge.ts) — would otherwise carry its own Pixi and
// `@pixi/3d`: over a megabyte the page already has. It asks for the hive's
// instead, the same two modules the lift view draws with (lift-view.drone.ts),
// loaded the same lazy way: nothing is fetched until something asks.
//
// Through IoC, not the import map, because the dev shell has no runtime import
// map (its Pixi is bundled). A borrower that finds no lender may still try the
// page's import map itself — a host's page with no hive behind it.
//
// A dependency, so it registers nothing itself: the site view (always awake,
// the frame that runs a page's own scripts) registers the one lender. Not the
// lift view — the other holder of these modules — which sleeps until `/lift`.
// Being awake costs this file; the modules load only on `lend()`.
//
// The modules come as they are. Whether this Pixi needs the no-eval bridge is
// for the borrower to ask of it (pixi3d-no-eval.ts, `bridgeNoEvalPixi`).
//
// THE EXTENDED LIBRARY (`@pixi/3d/extras`: toon and portal materials, particle
// systems, post effects, cameras) is lent apart, by `lendExtras()`, because it
// is large and most borrowers never want it. It is its own lazy atom in the
// package (scripts/build-module.ts, VENDOR ATOMS), and every reach it makes
// into the 3D library goes to the one `@pixi/3d` this lender lends, so a toon
// material IS a material of the lent library and a particle system IS one of
// its particle containers. Where it is not (a page whose extras carry a 3D
// library of their own), it is not lent at all: two copies of the same classes
// disagree about `instanceof` in ways that fail late and quietly. A frame lends
// it to its artifacts through `DecorContext.extras`, which an artifact draws
// without until it arrives (revolucionstyle.com/decor/kit/decor.ts).

export const PIXI3D_LENDER_KEY = '@diamondcoreprocessor.com/Pixi3DLender'

type Pixi3D = typeof import('@pixi/3d')
export type Pixi3DExtras = typeof import('@pixi/3d/extras')

export interface LentPixi3D {
  readonly pixi: typeof import('pixi.js')
  readonly p3d: Pixi3D
}

type AnyClass = abstract new (...args: never[]) => unknown

/** The classes a module exports. */
const classesOf = (module: object): AnyClass[] =>
  Object.values(module).filter((value): value is AnyClass => typeof value === 'function' && typeof value.prototype === 'object')

/**
 * Whether the extras build on THIS 3D library: some class they export extends
 * a class the library exports, by identity. Names are no help (a minified
 * atom renames every class), and the extras extend the library's materials,
 * particle containers and post effects, so extras that carry a copy of the
 * library extend nothing it exports.
 */
export function sharesLentCore(p3d: object, extras: object): boolean {
  const core = new Set<unknown>(classesOf(p3d))
  return classesOf(extras).some(extra => {
    for (let base = Object.getPrototypeOf(extra); typeof base === 'function'; base = Object.getPrototypeOf(base)) {
      if (core.has(base)) return true
    }
    return false
  })
}

export class Pixi3DLender {
  lend(): Promise<LentPixi3D> {
    return Promise.all([import('pixi.js'), import('@pixi/3d')]).then(([pixi, p3d]) => ({ pixi, p3d }))
  }

  /** The extended library, on the 3D library `lend()` lends. Undefined where
   *  this page cannot load it (an older package has no such atom) or where
   *  what it loads does not build on the lent library; the borrower then
   *  draws without it. Never rejects. */
  lendExtras(): Promise<Pixi3DExtras | undefined> {
    return Promise.all([import('@pixi/3d'), import('@pixi/3d/extras')]).then(
      ([p3d, extras]) => {
        if (sharesLentCore(p3d, extras)) return extras
        console.warn('[pixi3d-lender] @pixi/3d/extras carries a 3D library of its own, not the lent one; it is not lent')
        return undefined
      },
      (error: unknown) => {
        console.warn('[pixi3d-lender] @pixi/3d/extras could not be loaded; borrowers draw without it:', error)
        return undefined
      },
    )
  }
}
