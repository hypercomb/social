// revolucionstyle.com/decor/scene/reach/reach-calm.ts
//
// LESS MOTION, ASKED FOR. The participant's own setting (the system's
// "reduce motion", which the browser reports as `prefers-reduced-motion`) is
// read in ONE place for the scene, here, and is what the scene handle calls
// `calm` (kit/scene.ts `DecorScene.calm`): every change a cross-fade at the
// state time, the smoke held still, the camera cut, an object appearing
// where it was put (look/journal-look.ts `motionFor`).
//
// The page's own parts honour it in their style sheets (reach-sheet.ts). The
// 3D pass can honour it only where the stage lends it, and THE STAGE OF
// 2026-12-09 CANNOT BE TOLD: `DecorStage` has no `calm`, and nothing lends
// `DecorScene.calm` to an artifact ("calm: nobody yet", kit/scene.ts), so the
// cigar's smoke and sway keep moving under reduced motion. That is V11's
// reduced-motion line, UNMET until the stage grows a settable `calm` (asked
// for in the package's integrator notes). `calmStage` answers whether the
// stage was told, and the reach says so on its layer (`data-calm`), so the
// gap cannot pass quietly.

/** The query the browser answers. */
export const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

type MediaList = { readonly matches: boolean; addEventListener?(type: 'change', listener: () => void): void; removeEventListener?(type: 'change', listener: () => void): void }

const media = (): MediaList | null => {
  try { return typeof matchMedia === 'function' ? matchMedia(REDUCED_MOTION) as MediaList : null } catch { return null }
}

/** Whether less motion is asked for now. False where the browser cannot say. */
export function reachCalm(): boolean {
  return !!media()?.matches
}

/** Be told whenever the answer changes. Answers the way to stop being told. */
export function watchReachCalm(listener: (calm: boolean) => void): () => void {
  const list = media()
  if (!list?.addEventListener) return () => undefined
  const heard = (): void => listener(!!list.matches)
  list.addEventListener('change', heard)
  return () => list.removeEventListener?.('change', heard)
}

/** A stage that can be told to be calm: one that declares `calm` as a
 *  setter or a plain writable field. */
export interface CalmStage { calm?: boolean }

/** Whether `calm` can be set on this stage: a setter, or a writable field
 *  that is not a method, found on the stage or up its prototypes. A getter
 *  alone (`readonly calm`) or a `calm(on)` method is not something to set. */
export function canCalm(stage: unknown): stage is CalmStage {
  if (typeof stage !== 'object' || stage === null) return false
  for (let at: object | null = stage; at && at !== Object.prototype; at = Object.getPrototypeOf(at) as object | null) {
    const said = Object.getOwnPropertyDescriptor(at, 'calm')
    if (!said) continue
    if ('value' in said) return !!said.writable && typeof said.value !== 'function'
    return typeof said.set === 'function'
  }
  return false
}

/** Tell a stage whether to be calm, where it can be told. Answers whether it
 *  was told: false is the stage of today, which keeps moving. */
export function calmStage(stage: unknown, calm: boolean): boolean {
  if (!canCalm(stage)) return false
  try {
    stage.calm = calm
    return true
  } catch {
    return false
  }
}
