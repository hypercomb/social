// commands/in-words.ts
//
// One line of text for a participant, in their language where there is one
// and in English where there is not — WITH ITS PLACEHOLDERS FILLED either
// way.
//
// ── Why this exists ───────────────────────────────────────────────────
//
// Every queen that speaks carried its own copy of
//
//     i18n?.t(key, params) ?? fallback
//
// and that `?? fallback` is a hole: `i18n.t` interpolates `{token}`, the
// bare fallback does not. So a hive whose i18n provider is not registered
// yet — early boot, or a shell that never registers one — showed the
// template verbatim: `{count} snapshots`, `{names}`, `{cell}`. The words
// a message exists to say are exactly the ones that went missing.
//
// Found 2026-12-08 while making `/snapshot list` and `/restore` name the
// snapshots they list: the spec asserted the names were in the message,
// and the fallback path handed back `Your snapshots, newest first:
// {names}`. A message that cannot say a name is no better than the "see
// the activity log" it replaced.
//
// The interpolation deliberately matches the i18n service's own
// (`hypercomb-runtime/src/i18n.service.ts`): `{token}` → `params[token]`,
// an absent token left alone so a stray brace is never eaten. Essentials
// may not import from runtime (modules → core only), so the rule lives
// here rather than being shared — kept to one implementation on this side
// of the boundary instead of one per queen.

import type { I18nProvider } from '@hypercomb/core'

/**
 * `{token}` → `params[token]`, BY THE SAME RULE AS THE CATALOG.
 *
 * Character for character the i18n service's own `#interpolate`: a token
 * whose value is `undefined` (or absent) is left as written, and anything
 * else goes through `String`. That equality is the whole point — if the
 * fallback filled differently from a translation, a hive with a provider
 * and a hive without would say different things, which is the bug this
 * module exists to close rather than move.
 */
export function fill(template: string, params?: Record<string, unknown>): string {
  if (!params) return template
  return template.replace(/\{(\w+)\}/g, (_whole, token: string) => {
    const value = params[token]
    return value !== undefined ? String(value) : `{${token}}`
  })
}

/**
 * The participant's wording for `key`, or `fallback` where no catalog has
 * it — either way with `params` filled in.
 *
 * NOT named `said`: that is already a local in half a dozen files here —
 * `save.queen.ts` binds it to a regex match — and an import that shadows
 * or is shadowed by one is a collision waiting for the next adopter.
 *
 * `fallback` is the English the code was written with, so it is also the
 * one place a reader can see what the message says without opening a
 * catalog. Keep it a real sentence, not a key echoed back.
 */
export function inWords(
  i18n: I18nProvider | undefined,
  key: string,
  fallback: string,
  params?: Record<string, unknown>,
): string {
  const told = i18n?.t(key, params as never)
  return typeof told === 'string' && told && told !== key ? told : fill(fallback, params)
}
