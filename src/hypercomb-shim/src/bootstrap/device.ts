// hypercomb-shim/src/bootstrap/device.ts
//
// WHICH DEVICE THIS IS, asked one way. The front page asks it to decide what a
// tap may do (showcase.ts), and the host's default package asks it to decide
// which entrance a first visit takes (default-entry.ts).

/** A phone, as the hive's phone gateway asks it (hypercomb-web index.html): a coarse pointer on a small screen. */
export const onPhone = (): boolean => {
  try { return matchMedia('(pointer: coarse)').matches && matchMedia('(max-width: 599px), (max-height: 449px)').matches } catch { return false }
}
