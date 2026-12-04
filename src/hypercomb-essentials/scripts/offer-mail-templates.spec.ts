// The example mail templates, and offering them from a host
// (documentation/mail-templates.md, "Example templates").
//
// Each example must read under the strict reader, take a real fill, and render;
// offering them must leave a host folder a hive reads exactly as published-pools
// does: a list at the pool's address whose members are bytes that hash to their
// names and that the template reader takes back. The host's list only grows.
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
}

const deps = { trust: () => 'held' as const, locale: 'en', timeZone: 'UTC' }

describe('the example mail templates', () => {
  it('there are three, and each reads under the strict reader', async () => {
    const examples = await exampleTemplates()
    expect(examples.map(t => t.file)).toEqual(['invitation.json', 'meetup.json', 'recipe.json'])
    expect(examples.map(t => t.name)).toEqual(['An invitation', 'A meetup notice', 'A recipe to share'])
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
    const [invitation] = await exampleTemplates()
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
})

describe('offering them from a host', () => {
  let host: string
  beforeEach(() => { host = mkdtempSync(join(tmpdir(), 'offer-mail-templates-')) })
  afterEach(() => { rmSync(host, { recursive: true, force: true }) })

  const address = poolAddress(MAIL_TEMPLATE_MEANING)

  it('writes each template at its signature and the list at the pool address, as a hive reads them', async () => {
    const result = await offerTemplates(host)
    expect(result.address).toBe(address)
    expect(result.added).toHaveLength(3)

    // The probe's reading of the list (published-pools.ts membersOf).
    const listed = membersOf(JSON.parse(readFileSync(join(host, address), 'utf8')))
    expect(listed).toEqual(result.added.map(t => t.sig))
    // And of each member: bytes that hash to their name, which the template reader takes.
    for (const sig of listed) {
      const read = await parseTemplate(new Uint8Array(readFileSync(join(host, sig))), sig)
      expect(read.ok, sig).toBe(true)
    }
    expect(readdirSync(host).sort()).toEqual([address, ...listed].sort())
  })

  it('only adds: a list already there keeps its members first, and a second run changes nothing', async () => {
    const other = 'e'.repeat(64)
    writeFileSync(join(host, address), JSON.stringify({ meaning: MAIL_TEMPLATE_MEANING, members: [other] }))
    const first = await offerTemplates(host)
    expect(first.members[0]).toBe(other)
    expect(first.members).toHaveLength(4)
    const listBefore = readFileSync(join(host, address), 'utf8')
    const second = await offerTemplates(host)
    expect(second.added).toEqual([])
    expect(second.already).toHaveLength(3)
    expect(readFileSync(join(host, address), 'utf8')).toBe(listBefore)
  })

  it('--dry writes nothing', async () => {
    const result = await offerTemplates(host, { dry: true })
    expect(result.added).toHaveLength(3)
    expect(readdirSync(host)).toEqual([])
  })

  it('refuses to write over a directory, or over a list of another meaning', async () => {
    mkdirSync(join(host, address))
    await expect(offerTemplates(host)).rejects.toThrow(/directory/)
    rmSync(join(host, address), { recursive: true })
    writeFileSync(join(host, address), JSON.stringify({ meaning: 'llm:providers', members: [] }))
    await expect(offerTemplates(host)).rejects.toThrow(/not a mail:template list/)
  })
})
