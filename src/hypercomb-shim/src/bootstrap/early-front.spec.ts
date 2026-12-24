// The front page index.html draws before the shell (early-front.ts): only
// where the shell would draw it too, so nothing is ever covered by it.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { INSTALLED_KEY } from '@hypercomb/runtime/installed-package'
import { ROOT_ASK_KEY } from '@hypercomb/runtime/root-ask'
import { EARLY_FRONT_ID } from './early-front'

const html = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'index.html'), 'utf8')
const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(found => found[1]).find(text => text.includes('hypercomb:front'))!

const run = (address: string | null, at: Partial<Location> = {}): HTMLElement | null => {
  document.head.innerHTML = address === null ? '' : `<meta name="hypercomb:front" content="${address}">`
  document.body.innerHTML = '<div id="hc-splash"></div>'
  new Function('location', script)({ pathname: '/', search: '', hash: '', ...at })
  return document.getElementById(EARLY_FRONT_ID)
}

afterEach(() => { localStorage.clear(); sessionStorage.clear(); document.head.innerHTML = ''; document.body.innerHTML = '' })

describe('the front page drawn before the shell', () => {
  it('is on the screen at once, the splash gone, on the bare address', () => {
    expect(run('https://hypercomb.com/reach/')?.getAttribute('src')).toBe('https://hypercomb.com/reach/')
    expect(document.getElementById('hc-splash')).toBeNull()
  })

  it('stands above the host page that opens behind it', () => {
    const panel = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'host-panel.ts'), 'utf8')
    const card = Number(/\.card \{[^}]*z-index: (\d+)/.exec(panel)![1])
    expect(Number(run('https://hypercomb.com/reach/')!.style.zIndex)).toBeGreaterThan(card)
  })

  it('is not drawn where the shell would show something else', () => {
    expect(run(null)).toBeNull()
    expect(document.getElementById('hc-splash')).not.toBeNull()
    expect(run('javascript:alert(1)')).toBeNull()
    expect(run('https://hypercomb.com/reach/', { search: '?root' })).toBeNull()
    expect(run('https://hypercomb.com/reach/', { pathname: '/hosts' })).toBeNull()
    expect(run('https://hypercomb.com/reach/', { hash: '#invite' })).toBeNull()
    sessionStorage.setItem(ROOT_ASK_KEY, '1')
    expect(run('https://hypercomb.com/reach/')).toBeNull()
    sessionStorage.clear()
    localStorage.setItem(INSTALLED_KEY, 'a'.repeat(64))
    expect(run('https://hypercomb.com/reach/')).toBeNull()
  })
})
