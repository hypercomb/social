// scripts/journal-post-harness/stills.ts
//
// BUILDER STILLS OF THE PHONE POST PAGE at 375x812 (W1-09). The page is DOM,
// not a stage, so these are page screenshots, a builder's stills and not
// judged ones. It bundles the page, starts the stub host on the seat's own
// port (127.0.0.1:4274), opens it in a fresh Playwright Chromium (no profile,
// no storage, every request off loopback refused and reported), and walks
// the page the way a phone would:
//
//   01-empty       the page as the code opens it: an empty surface, the rail
//   02-parts       the name, the cigar, the moment (a room tag chosen, one answer written), a few lines and ratings, filled
//   02b-moment-tags  the moment part close: a room tag chosen and set, the room's others ready, words written
//   03-near-cap   the lines grown until the page says the post is nearly full
//   04-over-cap    grown past the room: said, and Post cannot be pressed
//   05-posted      posted: where it went, and the press is now "Post the change"
//   06-room        the room read back: tonight's posts, newest first, yours marked
//   07-same-and-choices  the same cigar as the one typed, and the choices used tonight
//
// Writes the stills and `stills.json` (what each shows, the stub's log, any
// page error, any refused request) under `<repo>/.tmp/W1-09/stills/`.
//
// Run from src/:  npx tsx scripts/journal-post-harness/stills.ts

import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium, type Page } from 'playwright'
import { OUT, PORT } from './paths.js'
import { startStub } from './stub-host.js'

const DIR = resolve(OUT, 'stills')

const main = async (): Promise<void> => {
  mkdirSync(DIR, { recursive: true })
  const stub = await startStub(PORT)
  const browser = await chromium.launch({ headless: true })
  const errors: string[] = []
  const refused: string[] = []
  const shots: { file: string; shows: string; said: Record<string, string> }[] = []
  try {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
    await context.route('**/*', route => {
      const url = route.request().url()
      if (url.startsWith(`${stub.origin}/`) || url.startsWith('data:') || url.startsWith('blob:')) return route.continue()
      refused.push(url)
      return route.abort()
    })
    const page = await context.newPage()
    page.on('pageerror', error => errors.push(String(error)))
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })

    const text = (selector: string): Promise<string> => page.locator(selector).first().textContent().then(value => value ?? '', () => '')
    const shot = async (name: string, shows: string, fullPage = false): Promise<void> => {
      await page.waitForTimeout(250)
      const file = resolve(DIR, `${name}.png`)
      await page.screenshot({ path: file, fullPage })
      shots.push({ file: `stills/${name}.png`, shows, said: { state: await text('.hc-jpost-state'), measure: await text('.hc-jpost-measure'), said: await text('.hc-jpost-said') } })
    }
    const putOn = async (key: string): Promise<void> => {
      await page.locator(`.hc-parts-offer[data-part="${key}"]`).click()
      await page.locator('.hc-parts-add').click()
    }
    const fill = (selector: string, value: string): Promise<void> => page.locator(selector).first().fill(value)

    await page.goto(`${stub.origin}/`)
    await page.locator('.hc-jpost-state', { hasText: 'This one is open' }).waitFor({ timeout: 15_000 })
    await shot('01-empty', 'the page as the code opens it: the room\'s title and state, an empty surface, the parts on a rail, the room read back below')

    for (const key of ['name', 'cigar', 'aspect:moment', 'lines', 'ratings']) await putOn(key)
    await fill('[data-part="name"] input', 'Ana')
    await fill('input[data-cigar="brand"]', 'Padrón')
    await fill('input[data-cigar="line"]', '1964 Anniversary')
    await fill('input[data-cigar="vitola"]', 'Torpedo')
    // The moment is answered by handling: the room's Evening tag is pressed and flies onto the part,
    // and one more answer is written behind "Write your own".
    await page.locator('.hc-jpost-part[data-part="aspect:moment"] .hc-jpost-used button', { hasText: 'Evening' }).click()
    await page.locator('.hc-jpost-part[data-part="aspect:moment"] .hc-jpost-write').click()
    await fill('input[data-aspect="moment"]', 'Rooftop')
    await fill('textarea', 'Cedar first, then cocoa.\nAn even burn and a long finish.')
    await page.locator('[data-rating="draw"][data-mark="4"]').click()
    await page.locator('[data-rating="overall"][data-mark="5"]').click()
    await page.locator('.hc-jpost-part[data-part="aspect:moment"]').evaluate(part => part.scrollIntoView({ block: 'center' }))
    await shot('02b-moment-tags', 'the moment answered by handling: the room\'s Evening tag set on the part in the chosen pairing, the room\'s other tags lying ready at their small angles, and Rooftop written behind Write your own')
    await page.locator('.hc-jpost-surface').scrollIntoViewIfNeeded()
    await shot('02-parts', 'five parts pulled onto the surface and filled: name, cigar, moment (the room\'s Evening tag set on the part, its other tags lying ready, Rooftop written behind Write your own), a few lines, ratings')

    const grow = async (until: (classes: string) => boolean, what: string): Promise<void> => {
      const sentence = 'Cedar first, then cocoa, an even burn and a long, slow finish. '
      for (let n = 10; n < 200; n += 2) {
        await fill('textarea', sentence.repeat(n))
        const classes = await page.locator('.hc-jpost-measure').getAttribute('class') ?? ''
        if (until(classes)) return
      }
      throw new Error(`journal-post-harness: the page never said ${what}`)
    }
    await grow(classes => classes.includes('is-near'), 'near')
    await page.locator('.hc-jpost-measure').scrollIntoViewIfNeeded()
    await shot('03-near-cap', 'the lines grown until the post is near the 4,096-byte member cap: the page says how much room is left')
    await grow(classes => classes.includes('is-over'), 'over')
    await page.locator('.hc-jpost-measure').scrollIntoViewIfNeeded()
    await shot('04-over-cap', 'grown past the cap: the page says so and the Post press cannot be pressed')

    await fill('textarea', 'Cedar first, then cocoa.\nAn even burn and a long finish.')
    await page.locator('.hc-jpost-actions button').first().click()
    await page.locator('.hc-jpost-said', { hasText: 'Posted to' }).waitFor({ timeout: 15_000 })
    await page.locator('.hc-jpost-card-yours').first().waitFor({ timeout: 15_000 })
    await page.locator('.hc-jpost-said').scrollIntoViewIfNeeded()
    await shot('05-posted', 'posted: the page says where it went (the host\'s PUT answered 201) and the press is now the change')
    // The page scrolls inside itself (it is fixed over the shell), so each part of the room is its own still.
    await page.locator('.hc-jpost-room').evaluate(room => room.scrollIntoView({ block: 'start' }))
    await shot('06-room', 'the room read back: tonight\'s posts, newest first, yours marked')
    await page.locator('.hc-jpost-section').last().evaluate(section => section.scrollIntoView({ block: 'end' }))
    await shot('07-same-and-choices', 'further down: the same cigar as the one typed (Ben\'s Padrón, found by its record) and the choices used tonight, with their counts')
    await context.close()
  } finally {
    await browser.close()
    await stub.stop()
    writeFileSync(resolve(DIR, 'stills.json'), JSON.stringify({ kind: 'builder stills (page screenshots, not judged stills)', viewport: '375x812 @2x', shots, errors, refused, host: stub.log }, null, 2))
  }
  if (errors.length || refused.length) throw new Error(`journal-post-harness: ${errors.length} page error(s), ${refused.length} refused request(s); see stills.json`)
  console.log(`journal-post-harness: ${shots.length} stills under ${DIR.split('\\').join('/')}`)
}

main().catch(error => { console.error(error); process.exitCode = 1 })
