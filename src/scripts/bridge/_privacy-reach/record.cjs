// Record the presentation playing itself (`#play`) as a 1080p MP4.
//
//   NODE_PATH=<checkout>/src/node_modules node scripts/bridge/_privacy-reach/record.cjs
//
// Needs Playwright (Chrome channel) and ffmpeg on PATH. Writes to
// <repo>/.tmp/privacy-reach/ (ignored): presentation.html, the raw .webm,
// and privacy-and-freedom-of-reach.mp4.

const fs = require('fs')
const path = require('path')
const { execFileSync } = require('child_process')
const { chromium } = require('playwright')
const { build } = require('./build.cjs')

const OUT = path.join(__dirname, '..', '..', '..', '..', '.tmp', 'privacy-reach')

;(async () => {
  fs.mkdirSync(OUT, { recursive: true })
  const page = path.join(OUT, 'presentation.html')
  fs.writeFileSync(page, build())

  const browser = await chromium.launch({ channel: 'chrome' })
  const size = { width: 1920, height: 1080 }
  const ctx = await browser.newContext({ viewport: size, recordVideo: { dir: OUT, size } })
  const tab = await ctx.newPage()
  await tab.goto('file:///' + page.replace(/\\/g, '/'))
  // Let the recorder settle on the opening frame before the story starts.
  await tab.waitForTimeout(2500)
  await tab.evaluate(() => { location.hash = '#play' })
  await tab.waitForSelector('html[data-played]', { timeout: 120_000 })
  const raw = await tab.video().path()
  await ctx.close()
  await browser.close()

  const mp4 = path.join(OUT, 'privacy-and-freedom-of-reach.mp4')
  // Drop the first second (blank page before the first paint).
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', '1', '-i', raw,
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', '30',
    '-movflags', '+faststart', mp4])
  console.log(mp4)
})().catch((e) => { console.error(e); process.exit(1) })
