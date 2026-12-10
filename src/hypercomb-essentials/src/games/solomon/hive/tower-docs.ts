// games/solomon/hive/tower-docs.ts
//
// The Tower's records, each a participant document: the climb in progress
// (one per save slot), the best climb, and the keepsakes kept across climbs.
// Nothing is written before a document has been read from its pool.

/** The climb in progress, one document per save slot (`slot-<n>`). */
export const RUN_MEANING = 'solomon:run'
/** The best climb, merged by the higher score. */
export const BEST_MEANING = 'solomon:best'
/** Keepsake pieces, whole sets and the looks they unlocked, merged by union. */
export const KEEPSAKES_MEANING = 'solomon:keepsakes'
