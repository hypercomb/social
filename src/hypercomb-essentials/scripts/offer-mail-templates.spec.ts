// The example mail templates, and offering them from a host
// (documentation/mail-templates.md, "Example templates").
//
// Each example must read under the strict reader, take a real fill, and render;
// offering them must leave a host folder a hive reads exactly as published-pools
// does: a list at the pool's address whose members are bytes that hash to their
// names and that the template reader takes back. The host's list only grows.
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { parseTemplate, renderTemplate, validateFill, type MailFill } from '../src/mail/template.js'
import { MAIL_TEMPLATE_MEANING } from '../src/mail/template-pool.js'
import { membersOf } from '../src/sharing/published-pools.js'
import { exampleTemplates, offerTemplates } from './offer-mail-templates.js'
import { poolAddress } from './pool-address.js'

/** A fill a sender might really type, for each example by its file. */
const FILLS: Readonly<Record<string, MailFill>> = {
  'invitation.json': {
    guest: 'Leanne', event: 'the winter potluck', when: '2026-12-19T18:30:00-05:00', where: 'The cafe on Elm Street',
    note: 'Bring a dish if you like. <b>No pressure.</b>', link: 'https://example.org/rsvp', host: 'jwize',
  },
  'meetup.json': {
    group: 'Hive builders', when: '2027-01-08', where: 'The library, room 2',
    agenda: ['Show what we made', 'Pick the next build'], link: 'https://example.org/meetup', host: 'jwize',
  },
  'recipe.json': {
    friend: 'Leanne', dish: 'Lentil soup', serves: 4, note: 'Better the next day.',
    ingredients: ['1 cup red lentils', '1 onion', '4 cups stock'], steps: ['Soften the onion', 'Add lentils and stock', 'Simmer 20 minutes'],
    from: 'jwize',
  },
  'meeting-request.json': {
    recipient: 'Maria', topic: 'the proofs for the spring catalogue',
    reason: 'Your photographs carry most of the catalogue, so I would like your view on the layout before anything goes to print.',
    duration: '30 minutes', agenda: ['Walk through the first proofs', 'Agree on the photo credits', 'Confirm the print date'],
    times: ['Tuesday, December 8, 10:00 AM EST', 'Wednesday, December 9, 2:00 PM EST', 'Thursday, December 10, 11:30 AM EST'],
    place: 'Northwind Studio, 41 Harbour Street, Portland, or by video call', call: 'https://example.org/call/northwind-proofs',
    reply: 'https://example.org/book/daniel-okafor', sender: 'Daniel Okafor', sender_title: 'Creative director, Northwind Studio',
  },
  'meeting-follow-up.json': {
    recipient: 'Maria', meeting: 'the website redesign kickoff', held: '2027-01-12',
    summary: 'We walked through the current site and the results of the customer survey. Most visitors come to book a table.',
    decisions: ['The new home page puts online booking first.', 'We keep the current logo and colors.'],
    actions: ['Maria Chen: send the menu and the photo files by Friday, January 15.', 'Daniel Okafor: share the first page layouts by Friday, January 22.'],
    notes: 'https://example.org/notes/harbor-lane-kickoff', next_meeting: 'Our next meeting is on Tuesday, January 26, at 10:00 Eastern Time.',
    sender: 'Daniel Okafor', sender_title: 'Project lead, Northwind Studio',
  },
  'status-update.json': {
    recipient: 'Daniel', project: 'Project Atlas', as_of: '2026-12-03', status: 'On track',
    done: ['Finished the new homepage design', 'Fixed the checkout errors reported last week'],
    next: ['Build the account pages', 'Prepare the launch checklist'],
    risks: ['The final homepage copy is still with your team'],
    ask: 'Could you confirm the final homepage copy by December 10?', report: 'https://example.org/atlas/status/2026-12-03',
    sender: 'Maria Chen', sender_title: 'Project lead, Northwind Studio',
  },
  'introduction.json': {
    first_person: 'Maria', about_first: 'Maria Chen leads product design at Northwind Studio.',
    second_person: 'James', about_second: 'James Okafor runs operations for Harbor & Pine, a group of four restaurants.',
    reason: "James is working through the same questions Maria's team has spent two years answering.",
    next_step: 'James, would you send Maria two or three times next week for a 30-minute call?',
    sender: 'Daniel Reyes', sender_title: 'Partner, Fernhill Advisory',
  },
  'thank-you.json': {
    recipient: 'Maria', thanks_for: 'leading the redesign of our booking site this autumn',
    difference: 'Because of your work, we launched two weeks early, and online bookings rose by a third in the first month.',
    look_ahead: 'I look forward to starting the second phase with you in March.',
    sender: 'Daniel Okafor', sender_title: 'Head of Operations, Northwind Studio',
  },
}

const deps = { trust: () => 'held' as const, locale: 'en', timeZone: 'UTC' }

describe('the example mail templates', () => {
  it('there are eight, and each reads under the strict reader', async () => {
    const examples = await exampleTemplates()
    expect(examples.map(t => t.file)).toEqual([
      'introduction.json', 'invitation.json', 'meeting-follow-up.json', 'meeting-request.json',
      'meetup.json', 'recipe.json', 'status-update.json', 'thank-you.json',
    ])
    expect(examples.map(t => t.name)).toEqual([
      'An introduction', 'An invitation', 'A follow-up after a meeting', 'A meeting request',
      'A meetup notice', 'A recipe to share', 'A project status update', 'A thank-you note',
    ])
    for (const t of examples) {
      const read = await parseTemplate(t.bytes, t.sig)
      expect(read.ok, `${t.file}: ${read.ok ? '' : read.reason}`).toBe(true)
    }
  })

  it('each takes a real fill and renders a subject, text and html, with the fill escaped', async () => {
    for (const t of await exampleTemplates()) {
      const read = await parseTemplate(t.bytes, t.sig)
      if (!read.ok) throw new Error(read.reason)
      const fill = FILLS[t.file]
      expect(fill, `a fill for ${t.file}`).toBeDefined()
      const checked = validateFill(read.template, fill)
      expect(checked.ok, `${t.file}: ${checked.ok ? '' : checked.problems.join(', ')}`).toBe(true)
      const out = renderTemplate(read.template, fill, deps)
      if (!out.ok) throw new Error(`${t.file}: ${out.problems.join(', ')}`)
      expect(out.subject).not.toMatch(/\{\{|\}\}/)
      expect(out.text).not.toMatch(/\{\{|\}\}/)
      expect(out.html).not.toMatch(/\{\{|\}\}|<b>|<script/i)
      expect(out.blocked).toEqual([])
    }
  })

  it('a fill that leaves a required hole empty is refused, and an empty link renders as words', async () => {
    const invitation = (await exampleTemplates()).find(t => t.file === 'invitation.json')
    const read = await parseTemplate(invitation!.bytes, invitation!.sig)
    if (!read.ok) throw new Error(read.reason)
    const { guest: _guest, ...missing } = FILLS['invitation.json'] as Record<string, unknown>
    expect(validateFill(read.template, missing).ok).toBe(false)
    const { link: _link, ...noLink } = FILLS['invitation.json'] as Record<string, unknown>
    const out = renderTemplate(read.template, noLink, deps)
    if (!out.ok) throw new Error(out.problems.join(', '))
    expect(out.html).toContain('Reply to say yes')
    expect(out.html).not.toContain('href=')
  })

  it('the professional five link to no fixed place, and render with only their required holes', async () => {
    const professional = ['meeting-request.json', 'meeting-follow-up.json', 'status-update.json', 'introduction.json', 'thank-you.json']
    const examples = (await exampleTemplates()).filter(t => professional.includes(t.file))
    expect(examples).toHaveLength(5)
    for (const t of examples) {
      // Every link one of them carries is a hole the sender fills, and the audit says which.
      expect(t.report.hosts, t.file).toEqual([])
      expect(t.report.findings.every(f => f.kind === 'sender-chooses-link'), t.file).toBe(true)

      const read = await parseTemplate(t.bytes, t.sig)
      if (!read.ok) throw new Error(read.reason)
      const required = Object.fromEntries(Object.entries(FILLS[t.file]!).filter(([hole]) => read.template.holes[hole]?.required))
      const out = renderTemplate(read.template, required, deps)
      if (!out.ok) throw new Error(`${t.file}: ${out.problems.join(', ')}`)
      expect(out.text, t.file).not.toMatch(/\{\{|\}\}|https?:/)
      expect(out.html, t.file).not.toMatch(/\{\{|\}\}|href=|<ul><\/ul>/)
    }
  })
})

describe('offering them from a host', () => {
  let host: string
  beforeEach(() => { host = mkdtempSync(join(tmpdir(), 'offer-mail-templates-')) })
  afterEach(() => { rmSync(host, { recursive: true, force: true }) })

  const address = poolAddress(MAIL_TEMPLATE_MEANING)

  it('writes each template at its signature and the list at the pool address, as a hive reads them', async () => {
    const result = await offerTemplates(host)
    expect(result.address).toBe(address)
    expect(result.added).toHaveLength(8)

    // The probe's reading of the list (published-pools.ts membersOf).
    const listed = membersOf(JSON.parse(readFileSync(join(host, address), 'utf8')))
    expect(listed).toEqual(result.added.map(t => t.sig))
    // And of each member: bytes that hash to their name, which the template reader takes.
    for (const sig of listed) {
      const read = await parseTemplate(new Uint8Array(readFileSync(join(host, sig))), sig)
      expect(read.ok, sig).toBe(true)
    }
    // Nothing else: the list, each template, and each template's audit report.
    expect(readdirSync(host).sort()).toEqual([address, ...listed, ...result.added.map(t => t.reportSig)].sort())
  })

  it('only adds: a list already there keeps its members first, and a second run changes nothing', async () => {
    const other = 'e'.repeat(64)
    writeFileSync(join(host, address), JSON.stringify({ meaning: MAIL_TEMPLATE_MEANING, members: [other] }))
    const first = await offerTemplates(host)
    expect(first.members[0]).toBe(other)
    expect(first.members).toHaveLength(9)
    const listBefore = readFileSync(join(host, address), 'utf8')
    const second = await offerTemplates(host)
    expect(second.added).toEqual([])
    expect(second.already).toHaveLength(8)
    expect(readFileSync(join(host, address), 'utf8')).toBe(listBefore)
  })

  it('--dry writes nothing', async () => {
    const result = await offerTemplates(host, { dry: true })
    expect(result.added).toHaveLength(8)
    expect(readdirSync(host)).toEqual([])
  })

  it('puts each template\'s audit report on the host at its own signature, naming the template', async () => {
    const result = await offerTemplates(host)
    for (const t of result.added) {
      const bytes = readFileSync(join(host, t.reportSig))
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(t.reportSig)
      const report = JSON.parse(bytes.toString('utf8')) as { template: string; by: string; findings: unknown[] }
      expect(report.template).toBe(t.sig)
      expect(report.by).toBe('template-reader')
    }
    // The list names templates only: a report is beside its template, never a member.
    const listed = membersOf(JSON.parse(readFileSync(join(host, address), 'utf8')))
    expect(listed).toEqual(result.added.map(t => t.sig))
  })

  it('refuses to write over a directory, or over a list of another meaning', async () => {
    mkdirSync(join(host, address))
    await expect(offerTemplates(host)).rejects.toThrow(/directory/)
    rmSync(join(host, address), { recursive: true })
    writeFileSync(join(host, address), JSON.stringify({ meaning: 'llm:providers', members: [] }))
    await expect(offerTemplates(host)).rejects.toThrow(/not a mail:template list/)
  })
})

describe('the offer gate: what a host never offers', () => {
  let dir: string
  beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'offer-mail-gate-')) })
  afterEach(() => { rmSync(dir, { recursive: true, force: true }) })

  const base = { name: 'Gate test', holes: { link: { type: 'url' } }, text: 'Hello' }
  const write = (doc: Record<string, unknown>): void => writeFileSync(join(dir, 'gate.json'), JSON.stringify(doc))
  const refusedFor = async (doc: Record<string, unknown>): Promise<string> => {
    write(doc)
    try { await exampleTemplates(dir) } catch (error) { return error instanceof Error ? error.message : String(error) }
    throw new Error('expected the gate to refuse it')
  }

  it('a link whose words name a place and go somewhere else', async () => {
    expect(await refusedFor({ ...base, html: '<p><a href="https://evil.example/login">bank.example/login</a></p>' }))
      .toMatch(/names a place/)
  })

  it('link words naming a place while the sender picks where it goes', async () => {
    expect(await refusedFor({ ...base, html: '<p><a href="{{link}}">www.bank.example</a></p>' })).toMatch(/names a place/)
  })

  it('a plain http link', async () => {
    expect(await refusedFor({ ...base, html: '<p><a href="http://example.org/">Read it</a></p>' })).toMatch(/not https or mailto/)
  })

  it('a declared script, and a picture of its own', async () => {
    const sig = 'a'.repeat(64)
    expect(await refusedFor({ ...base, script: sig })).toMatch(/declares a script/)
    expect(await refusedFor({ ...base, text: 'Hello {{@logo}}', resources: { logo: sig } })).toMatch(/picture of its own/)
  })

  it('lets through a link the sender picks, and https and mailto links, with the audit saying so', async () => {
    write({ ...base, html: '<p><a href="{{link}}">Join the call</a> or <a href="mailto:office@example.org">write to us</a> or <a href="https://example.org/">read more</a></p>' })
    const [t] = await exampleTemplates(dir)
    expect(t!.report.hosts).toEqual(['example.org'])
    expect(t!.report.findings).toContainEqual({ kind: 'sender-chooses-link', subject: 'link' })
  })
})
