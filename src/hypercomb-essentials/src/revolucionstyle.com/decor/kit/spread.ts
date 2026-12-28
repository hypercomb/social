// revolucionstyle.com/decor/kit/spread.ts
//
// WORK SPREAD OVER FRAMES. A picture painted dot by dot takes many frames'
// time on a phone. Written as a generator that stops after every row or so,
// the same work is done whole where nobody waits on it (`whole`), and a few
// milliseconds a frame where somebody is looking (`spend`).
//
// Pure: it knows no picture and keeps nothing.

/** Work that can be put down after any of its steps, and what it makes. */
export type Spread<T = void> = Generator<void, T, void>

/** All of it, now. */
export function whole<T>(work: Spread<T>): T {
  for (;;) {
    const step = work.next()
    if (step.done) return step.value
  }
}

/** Some of it: `ms` milliseconds' worth, and never less than one step. What it made, once it is done. */
export function spend<T>(work: Spread<T>, ms: number, now: () => number = () => performance.now()): { readonly made: T } | null {
  const until = now() + ms
  do {
    const step = work.next()
    if (step.done) return { made: step.value }
  } while (now() < until)
  return null
}
