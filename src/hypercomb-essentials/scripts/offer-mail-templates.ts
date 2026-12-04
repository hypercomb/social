// hypercomb-essentials/scripts/offer-mail-templates.ts
//
// OFFER THE EXAMPLE MAIL TEMPLATES FROM A HOST (documentation/mail-templates.md,
// "Example templates").
//
//   npm run offer:mail-templates -- [--out <host content folder>] [--dry]
//
// A host offers a pool the way `scripts/publish-pool.cjs` describes: one file at
// the pool's own address listing the members, beside the members themselves.
//
//     <content>/<sign('mail:template')>   { "meaning": "mail:template", "members": [sig, …] }
//     <content>/<sig>                      each template, its canonical bytes
//
// A hive that follows the host asks that address once a session
// (`sharing/published-pools.ts`), verifies every member against its signature,
// and HOLDS what it finds as an offer in /offers. Nothing is kept until the
// participant presses a row there; then `mail.queen.ts` keeps the template by the
// host's own bytes, and the composer's "Use a template" lists it.
//
// What this script adds to publish-pool.cjs, and why it is its own:
//   · THE CANONICAL WRITER. A template's bytes are `templateBytes(doc)`, the one
//     writer "save as template" uses, so a template offered here and the same
//     template saved in a hive are one signature (I1). publish-pool.cjs
//     re-indents what it reads, which would make a second signature.
//   · THE STRICT READER FIRST. Every example is read back by `parseTemplate`
//     before a byte is written; a template the reader would refuse is never offered.
//   · ADDITIVE. A host's list only grows here (P1, "Publish only adds"): the
//     members already listed at the address stay, in their order, and ours join
//     after them. Nothing is removed; taking one off a host is a separate act.
//
// The host's content folder is the machine's, as copy-content.ts finds it:
// HYPERCOMB_RELAY_CONTENT_DIR, or the checkout's hypercomb-relay/content. A
// worktree has no content folder of its own, so it names the machine's with --out.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseTemplate, templateBytes, type MailTemplateDocument } from '../src/mail/template.js'
import { MAIL_TEMPLATE_MEANING, MAX_KEPT_TEMPLATES } from '../src/mail/template-pool.js'
import { poolAddress } from './pool-address.js'
import { writeFileAtomic } from './atomic-copy.js'

const ESSENTIALS = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/** Where the example templates live, one document per `.json` file. */
export const EXAMPLES_DIR = join(ESSENTIALS, 'src', 'mail', 'examples')

const SIG = /^[a-f0-9]{64}$/
const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex')

export interface ExampleTemplate {
  readonly file: string
  readonly name: string
  readonly sig: string
  readonly bytes: Uint8Array
}

/**
 * Every example, in file order, as the bytes a host will serve. Each one is
 * written by `templateBytes` and read back by the strict reader; one that does
 * not read throws with its file and the reader's reason, and nothing is offered.
 */
export async function exampleTemplates(dir: string = EXAMPLES_DIR): Promise<ExampleTemplate[]> {
  const files = readdirSync(dir).filter(file => file.toLowerCase().endsWith('.json')).sort()
  const out: ExampleTemplate[] = []
  for (const file of files) {
    const doc = JSON.parse(readFileSync(join(dir, file), 'utf8')) as MailTemplateDocument
    const bytes = templateBytes(doc)
    const read = await parseTemplate(bytes)
    if (!read.ok) throw new Error(`${file}: the template reader refuses it: ${read.reason}`)
    out.push({ file, name: read.template.name, sig: read.sig, bytes })
  }
  return out
}

/** The members a host already lists at the address, in order. Empty when there is no list. */
export function listedMembers(indexPath: string): string[] {
  if (!existsSync(indexPath)) return []
  if (statSync(indexPath).isDirectory()) {
    throw new Error(`${indexPath} is a directory; a published pool is one file at its address`)
  }
  const parsed = JSON.parse(readFileSync(indexPath, 'utf8')) as { meaning?: unknown; members?: unknown }
  if (parsed.meaning !== MAIL_TEMPLATE_MEANING || !Array.isArray(parsed.members)) {
    throw new Error(`${indexPath} is not a ${MAIL_TEMPLATE_MEANING} list; refusing to write over it`)
  }
  return parsed.members.map(String).filter(sig => SIG.test(sig))
}

export interface OfferResult {
  readonly address: string
  readonly members: readonly string[]
  readonly added: readonly ExampleTemplate[]
  readonly already: readonly ExampleTemplate[]
}

/**
 * Put the examples on a host: each template's bytes at `<content>/<sig>` (a file
 * already there is left as it is: same name, same bytes), then the list at the
 * pool's address with every member it held before and ours after them. With
 * `dry`, nothing is written and the result says what would be.
 */
export async function offerTemplates(content: string, options: { dry?: boolean; dir?: string } = {}): Promise<OfferResult> {
  if (!existsSync(content) || !statSync(content).isDirectory()) throw new Error(`no host content folder at ${content}`)
  const examples = await exampleTemplates(options.dir)
  const address = poolAddress(MAIL_TEMPLATE_MEANING)
  const indexPath = join(content, address)
  const before = listedMembers(indexPath)
  const members = [...before]
  const added: ExampleTemplate[] = []
  const already: ExampleTemplate[] = []
  for (const example of examples) {
    if (members.includes(example.sig)) { already.push(example); continue }
    members.push(example.sig)
    added.push(example)
  }
  if (members.length > MAX_KEPT_TEMPLATES) {
    throw new Error(`the list would hold ${members.length} templates; a host offers at most ${MAX_KEPT_TEMPLATES} per meaning`)
  }
  if (options.dry) return { address, members, added, already }

  for (const example of examples) {
    const path = join(content, example.sig)
    if (existsSync(path)) {
      if (sha256(readFileSync(path)) !== example.sig) throw new Error(`${path} holds bytes that are not ${example.sig}`)
      continue
    }
    writeFileAtomic(path, new TextDecoder().decode(example.bytes))
    if (sha256(readFileSync(path)) !== example.sig) throw new Error(`${path} was written but does not hash to its name`)
  }
  if (added.length) writeFileAtomic(indexPath, JSON.stringify({ meaning: MAIL_TEMPLATE_MEANING, members }))
  return { address, members, added, already }
}

/** The machine's host content folder, found the way copy-content.ts finds it. */
const defaultContent = (): string =>
  process.env['HYPERCOMB_RELAY_CONTENT_DIR'] || resolve(ESSENTIALS, '..', 'hypercomb-relay', 'content')

function arg(name: string): string | undefined {
  const at = process.argv.indexOf(`--${name}`)
  if (at >= 0) return process.argv[at + 1]
  const inline = process.argv.find(value => value.startsWith(`--${name}=`))
  return inline ? inline.slice(name.length + 3) : undefined
}

async function main(): Promise<void> {
  const content = resolve(arg('out') ?? defaultContent())
  const dry = process.argv.includes('--dry')
  const result = await offerTemplates(content, { dry })
  console.log(`\n  ${MAIL_TEMPLATE_MEANING} at ${content}`)
  console.log(`  list   ${result.address}`)
  for (const t of result.added) console.log(`  added  ${t.sig}  ${t.name} (${t.file})`)
  for (const t of result.already) console.log(`  listed ${t.sig}  ${t.name} (${t.file})`)
  console.log(`\n  ${dry ? '--dry: nothing written; it would list' : 'the host lists'} ${result.members.length} template(s)\n`)
}

/** Run only as a script — a spec imports the helpers above without writing. */
const invokedDirectly = (): boolean => {
  const entry = process.argv[1]
  if (!entry) return false
  const [a, b] = [resolve(entry), fileURLToPath(import.meta.url)]
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b
}
if (invokedDirectly()) {
  await main().catch(error => {
    console.error(`\n  ${error instanceof Error ? error.message : String(error)}\n`)
    process.exit(1)
  })
}
