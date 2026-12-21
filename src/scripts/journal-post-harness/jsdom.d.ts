// scripts/journal-post-harness/jsdom.d.ts
//
// The little of jsdom the integration spec uses. The package ships no types
// and none are installed; vitest's own jsdom environment uses the same copy.

declare module 'jsdom' {
  export class JSDOM {
    constructor(html?: string, options?: { pretendToBeVisual?: boolean; url?: string })
    readonly window: Window & typeof globalThis
  }
}
