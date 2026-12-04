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
import { outlineTemplate, parseTemplate, templateBytes, type MailTemplate, type MailTemplateDocument } from '../src/mail/template.js'
import { auditBytes, auditTemplate, MAIL_TEMPLATE_MEANING, MAX_KEPT_TEMPLATES, type TemplateAuditReport } from '../src/mail/template-pool.js'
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
  /** The template reader's audit of these bytes, kept on the host by its own signature. */
  readonly report: TemplateAuditReport
  readonly reportSig: string
  readonly reportBytes: Uint8Array
}

// ── SECURED BEFORE IT IS OFFERED ────────────────────────────────────────────
//
// The strict reader makes a template safe to SHOW: no script runs, every value
// is escaped by its type, nothing is fetched. It cannot say a letter is HONEST,
// so the audit reads what each template can send a reader to, and a template a
// host offers must pass this gate first:
//   · no script (none runs in this release, and an offered one would wait for a
//     gate that does not exist);
//   · no link whose words name another place: the classic phishing shape, and
//     a promise a url hole can never keep;
//   · no pictures of its own: a host that offers a template does not offer its
//     pictures, so a reader would see words where the picture was;
//   · every literal link is https or mailto, never plain http.
// A link the SENDER picks (a url hole) is allowed: a meeting link or a
// document is the point of a professional letter. The audit says so, the
// report is on the host beside the template, and a safety claim names it.

/** Why a template may not be offered, in words; empty when it passes. */
export function offerRefusals(template: MailTemplate, report: TemplateAuditReport): string[] {
  const out: string[] = []
  for (const finding of report.findings) {
    if (finding.kind === 'declares-script') out.push('it declares a script')
    if (finding.kind === 'link-words-name-another-place') out.push(`the link "${finding.subject}" names a place and goes to ${finding.target}`)
    if (finding.kind === 'names-resource') out.push(`it names a picture of its own (${finding.subject.slice(0, 12)}…), which no host offers with it`)
  }
  for (const link of outlineTemplate(template)?.links ?? []) {
    if (link.href && 'url' in link.href && !/^(https:|mailto:)/i.test(link.href.url)) out.push(`the link "${link.text.trim()}" is not https or mailto: ${link.href.url}`)
  }
  return out
}

/**
 * Every example, in file order, as the bytes a host will serve. Each one is
 * written by `templateBytes`, read back by the strict reader, audited, and held
 * to `offerRefusals`; one that fails throws with its file and every reason, and
 * nothing is offered.
 */
export async function exampleTemplates(dir: string = EXAMPLES_DIR): Promise<ExampleTemplate[]> {
  const files = readdirSync(dir).filter(file => file.toLowerCase().endsWith('.json')).sort()
  const out: ExampleTemplate[] = []
  for (const file of files) {
    const doc = JSON.parse(readFileSync(join(dir, file), 'utf8')) as MailTemplateDocument
    const bytes = templateBytes(doc)
    const read = await parseTemplate(bytes)
    if (!read.ok) throw new Error(`${file}: the template reader refuses it: ${read.reason}`)
    const report = auditTemplate(read.template)
    if (!report) throw new Error(`${file}: the template could not be audited`)
    const refused = offerRefusals(read.template, report)
    if (refused.length) throw new Error(`${file}: not offered, because ${refused.join('; ')}`)
    const reportBytes = auditBytes(report)
    out.push({ file, name: read.template.name, sig: read.sig, bytes, report, reportSig: sha256(reportBytes), reportBytes })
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

  // The template and its audit report, each at its own signature. A file already
  // there is left as it is, once it is proven to be the same bytes.
  for (const example of examples) {
    for (const [sig, bytes] of [[example.sig, example.bytes], [example.reportSig, example.reportBytes]] as const) {
      const path = join(content, sig)
      if (existsSync(path)) {
        if (sha256(readFileSync(path)) !== sig) throw new Error(`${path} holds bytes that are not ${sig}`)
        continue
      }
      writeFileAtomic(path, new TextDecoder().decode(bytes))
      if (sha256(readFileSync(path)) !== sig) throw new Error(`${path} was written but does not hash to its name`)
    }
  }
  if (added.length) writeFileAtomic(indexPath, JSON.stringify({ meaning: MAIL_TEMPLATE_MEANING, members }))
  return { address, members, added, already }
}

/** What a report found, in one line for the console. */
const auditLine = (report: TemplateAuditReport): string => {
  const sender = report.findings.filter(f => f.kind === 'sender-chooses-link').map(f => f.subject)
  return [
    report.hosts.length ? `links to ${report.hosts.join(', ')}` : 'no fixed links',
    sender.length ? `the sender picks ${sender.join(', ')}` : 'the sender picks no link',
  ].join('; ')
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
  for (const t of result.added) console.log(`  added  ${t.sig}  ${t.name} (${t.file})\n         audit ${t.reportSig}  ${auditLine(t.report)}`)
  for (const t of result.already) console.log(`  listed ${t.sig}  ${t.name} (${t.file})\n         audit ${t.reportSig}  ${auditLine(t.report)}`)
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
