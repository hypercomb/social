// revolucionstyle.com/decor/kit/parts/torn-edge.ts
//
// HOW A SHEET IS TORN DOWN ITS SIDE. One recipe: the scroll in the room cuts
// its sheet by it, and the journal's page wears the same edge
// (scene/pages/pages-paper.ts). Pure: a list of how far in the tear stands,
// in the sheet's own pixels, at even steps down the side.

export const TORN_STEPS = 46

/** How far in from the side the tear stands at each step, the first one step down. */
export function tornOffsets(random: () => number, steps = TORN_STEPS): number[] {
  const out: number[] = []
  let drift = 0
  for (let i = 1; i <= steps; i++) {
    drift = drift * 0.6 + (random() - 0.5) * 16
    const bite = random() < 0.12 ? random() * 16 : 0
    out.push(12 + drift + bite + Math.sin(i * 0.5) * 5)
  }
  return out
}

/** A tear that ends where it began, so lengths of it hang one under another with no step between. */
export function tornLoop(random: () => number, steps = TORN_STEPS): number[] {
  const out = tornOffsets(random, steps + 1)
  const step = out[steps]! - out[0]!
  return out.slice(0, steps).map((offset, i) => offset - (step * i) / steps)
}
