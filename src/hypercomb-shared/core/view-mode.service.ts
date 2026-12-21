// hypercomb-shared/core/view-mode.service.ts
//
// MOVED to the runtime package (hypercomb-runtime/src/view-mode.ts) on 2026-12-09 so the
// framework-free host has it too (the cigar journal build's W1-18; plan
// decision D-10). This file is the door the shell and its specs still knock
// on: importing it registers the one service under '@hypercomb.social/ViewMode',
// as it always did, and `isTransientMode` is the same function.

export * from '@hypercomb/runtime/view-mode'
