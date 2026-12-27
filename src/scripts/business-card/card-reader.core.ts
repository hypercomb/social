// scripts/business-card/card-reader.core.ts
//
// THE PART OF CORE THE READER USES. build.mjs gives this to
// card-reader.entry.ts as its '@hypercomb/core'. The whole of core would bring
// what a hive needs and a card does not: the store of AI keys, the bridge's
// codes, and what listens for them, all started inside a page people are asked
// to review before they give it powers.
//
// Only names, each from core's own file, never a copy. A name the reader's
// modules import and this lacks stops the build, except one they also export
// again: esbuild takes that for a type and leaves it undefined without a word,
// so those are here too.

export { addressSegment } from '../../hypercomb-core/src/cell.js'
export { EffectBus } from '../../hypercomb-core/src/effect-bus.js'
export { get } from '../../hypercomb-core/src/ioc/ioc.js'
export { isReferentField } from '../../hypercomb-core/src/core/edge-registry.js'
export { firstKeyList, inviteLink, KEY_LIST_MEANING, keyListTemplate, nextKeyList, parseInvite, verifyKeyListChain } from '../../hypercomb-core/src/core/key-list.js'
export { isMetaEnvelope, metaPayloadOf } from '../../hypercomb-core/src/core/life-primitive.js'
export { canonicalizeLineageSegment, lineageKey, rawLineageKey } from '../../hypercomb-core/src/core/lineage-key.js'
export { nip98Authorization, nip98Template } from '../../hypercomb-core/src/core/nip98.js'
export { poolKindOfMeaning } from '../../hypercomb-core/src/core/pool-kinds.js'
export { registerPoolMeaning } from '../../hypercomb-core/src/core/pool-registry.js'
export { isSignature } from '../../hypercomb-core/src/core/signature-predicate.js'
export { SignatureService } from '../../hypercomb-core/src/core/signature.service.js'
