import { describe, expect, it } from 'vitest'
import { createRequire } from 'node:module'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { DUB_POOL, asDubRecord, asSoundbank, foldSentence, karaoke, putDub, readDub, readingSeconds, sentenceKey, soundIsStale, soundStateOf, soundbankOf, unvoiced, wordAt, type DubRecord, type DubStore } from './dub-bank'
import { sameWords, takeType } from './dub-recorder'
import { CLONE_MODEL, SPEECH_ENDPOINT, SPEECH_KEY_OWNER, asSayRules, speak, speechBody, spokenOf, wavBytes } from './dub-voice'

// A DUB IS A VOICE FOR A SENTENCE, RECORDED IN PLACE (jwize, 2026-11-11:
// "replace the sound bites per sentence ... click the text and get a prompt to
// record ... move the cursor with the text like karaoke style").

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..', '..', '..')
const PAGE = readFileSync(join(root, 'scripts', 'bridge', 'living-presentation', 'blocks', 'page.cjs'), 'utf8')
const DRONE = readFileSync(join(here, 'dub.drone.ts'), 'utf8')
const QUEEN = readFileSync(join(here, 'dub.queen.ts'), 'utf8')
const RECORDER = readFileSync(join(here, 'dub-recorder.ts'), 'utf8')
const VOICE = readFileSync(join(here, 'dub-voice.ts'), 'utf8')

const sig = (character: string): string => character.repeat(64)
const record = (extra: Partial<DubRecord> = {}): DubRecord =>
  ({ kind: 'presentation:dub', v: 1, say: sig('a'), text: 'Hello there.', voice: sig('b'), type: 'audio/webm', seconds: 2, at: 1, ...extra })

describe('the soundbank', () => {
  it('names a sentence by its words, spaces folded — the same name the page builder bakes', async () => {
    const say = '  Read across,  they make\n a sentence.  '
    expect(foldSentence(say)).toBe('Read across, they make a sentence.')
    const key = await sentenceKey(say)
    expect(key).toBe(createHash('sha256').update('Read across, they make a sentence.', 'utf8').digest('hex'))
    expect(await sentenceKey('Read across, they make a sentence.')).toBe(key)
    // Reworded is a new sentence: no stale voice over new words.
    expect(await sentenceKey('Read across, they make one sentence.')).not.toBe(key)
    // The page builder spells the same fold and hands the name to every step.
    expect(PAGE).toMatch(/const sentenceKey = \(say\) => require\('crypto'\)\.createHash\('sha256'\)\.update\(String\(say \?\? ''\)\.trim\(\)\.replace\(\/\\s\+\/g, ' '\), 'utf8'\)\.digest\('hex'\)/)
    expect(PAGE).toContain('key: sentenceKey(s.say)')
  })

  it('reads back only a record it wrote, and an empty voice means the original', () => {
    expect(asDubRecord(record())?.voice).toBe(sig('b'))
    expect(asDubRecord(record({ voice: '' }))?.voice).toBe('')
    expect(asDubRecord({ ...record(), kind: 'other' })).toBeNull()
    expect(asDubRecord({ ...record(), say: 'short' })).toBeNull()
    expect(asDubRecord({ ...record(), voice: 'not-a-signature' })).toBeNull()
    expect(asDubRecord(null)).toBeNull()
  })

  it('keeps one current record per sentence in the presentation:dubs pool, earlier takes as versions', async () => {
    const pool = {} as FileSystemDirectoryHandle
    const docs = new Map<string, ArrayBuffer>()
    const asked: Array<{ meaning?: string; subKey?: string; keep?: string }> = []
    const store: DubStore = {
      getPool: async meaning => { asked.push({ meaning }); return pool },
      putPoolDoc: async (_pool, bytes, subKey, options) => { asked.push({ subKey, keep: options?.keep }); docs.set(subKey ?? '', bytes); return sig('c') },
      getPoolDoc: async (_pool, subKey) => docs.get(subKey ?? '') ?? null,
    }
    expect(await readDub(store, sig('a'))).toBeNull()
    expect(await putDub(store, record())).toBe(true)
    expect(asked.some(ask => ask.meaning === DUB_POOL)).toBe(true)
    expect(asked.find(ask => ask.subKey)).toEqual({ subKey: sig('a'), keep: 'versions' })
    expect((await readDub(store, sig('a')))?.voice).toBe(sig('b'))
    // No store, nothing kept, and nothing thrown.
    expect(await putDub(undefined, record())).toBe(false)
    expect(DUB_POOL).toContain(':')
  })

  it('a bank is every sentence that has a take: the newest take wins, a take put down leaves it', () => {
    const bank = soundbankOf([
      record({ at: 1 }),
      record({ voice: sig('d'), at: 3 }),
      record({ say: sig('e'), voice: sig('f'), at: 2 }),
      record({ say: sig('e'), voice: '', at: 4 }),
    ], 'jwize', 9)
    expect(Object.keys(bank.voices)).toEqual([sig('a')])
    expect(bank.voices[sig('a')]!.voice).toBe(sig('d'))
    // What a host offers is read the same way, and an entry naming no take is dropped.
    const read = asSoundbank({ ...bank, voices: { ...bank.voices, [sig('1')]: { voice: 'nope', type: '', seconds: 0 }, junk: { voice: sig('2') } } })
    expect(Object.keys(read!.voices)).toEqual([sig('a')])
    expect(asSoundbank({ kind: 'presentation:soundbank', v: 2, voices: {} })).toBeNull()
  })

  it('edited words ride the same record: shown in place of the words the page was built with, with or without a take', () => {
    // jwize, 2026-11-11: "we should also be able to edit the text inline".
    expect(asDubRecord(record({ text: 'New words.', reworded: true }))?.reworded).toBe(true)
    // Reworded to nothing is not reworded.
    expect(asDubRecord(record({ text: '  ', reworded: true }))?.reworded).toBeUndefined()
    const bank = soundbankOf([
      record({ voice: '', text: 'Only the words changed.', reworded: true, at: 1 }),
      record({ say: sig('e'), text: 'Words and a take.', reworded: true, at: 2 }),
    ], 'jwize', 3)
    expect(bank.voices[sig('a')]).toEqual({ voice: '', type: 'audio/webm', seconds: 2, text: 'Only the words changed.' })
    expect(bank.voices[sig('e')]!.text).toBe('Words and a take.')
    const read = asSoundbank(bank)!
    expect(read.voices[sig('a')]!.text).toBe('Only the words changed.')
    // An entry is a take, new words, or both — never neither.
    expect(asSoundbank({ ...bank, voices: { [sig('1')]: { voice: '', type: '', seconds: 0 } } })!.voices).toEqual({})
    // The page shows the bank's words, and tells the hive both versions.
    expect(PAGE).toContain("typeof b.textOf === 'function' && b.textOf(s.key)) || s.say")
    expect(PAGE).toContain('detail: { key: s.key, say: sayOf(s), original: s.say,')
    expect(DRONE).toMatch(/const reworded = !!words && words !== foldSentence\(sentence\.say\)/)
    // New words, no take in hand: a take belongs to the words it was read from.
    expect(RECORDER).toMatch(/save\(\(\) => ask\.reword\(folded\), \(\) => \{\s+const way = held\s+held = null\s+text = folded\s+dropTake\(\)/)
  })
})

describe('the karaoke cursor', () => {
  it('walks every word in order, across exactly the take, longer words and stops taking longer', () => {
    const words = karaoke('Hypercomb is simple, organized and collaborative.', 6)
    expect(words.map(word => word.word)).toEqual(['Hypercomb', 'is', 'simple,', 'organized', 'and', 'collaborative.'])
    expect(words[0]!.from).toBe(0)
    expect(words[words.length - 1]!.to).toBeCloseTo(6, 6)
    for (let i = 1; i < words.length; i++) expect(words[i]!.from).toBeCloseTo(words[i - 1]!.to, 9)
    const length = (index: number): number => words[index]!.to - words[index]!.from
    expect(length(0)).toBeGreaterThan(length(1))   // Hypercomb > is
    expect(length(2)).toBeGreaterThan(length(4))   // "simple," holds a beat; "and" does not
    expect(karaoke('   ', 3)).toEqual([])
  })

  it('the cursor is on the word that is due, and rests on the last one after the end', () => {
    const words = karaoke('one two three', 3)
    expect(wordAt(words, 0)).toBe(0)
    expect(wordAt(words, words[0]!.to + 0.01)).toBe(1)
    expect(wordAt(words, 99)).toBe(2)
    expect(wordAt([], 1)).toBe(-1)
    // The guide pace before a take exists: the tour's reading speed, never rushed.
    expect(readingSeconds('one two')).toBe(1.6)
    expect(readingSeconds(Array(26).fill('word').join(' '))).toBeCloseTo(10, 6)
  })

  it('records into the first container the browser offers', () => {
    expect(takeType(type => type === 'audio/mp4')).toBe('audio/mp4')
    expect(takeType(() => true)).toBe('audio/webm;codecs=opus')
    expect(takeType(() => false)).toBe('')
  })
})

describe('point and click to dub', () => {
  it('the page asks the hive by the sentence, plays a take over the baked voice, and says when a sentence is pressed', () => {
    // The bank is found through IoC, never a new global, and a page alone has none.
    expect(PAGE).toContain("i.get('@diamondcoreprocessor.com/DubBank')")
    expect(DRONE).toContain("export const DUB_BANK_KEY = '@diamondcoreprocessor.com/DubBank'")
    // A take outranks the voice the page was built with, start to end.
    expect(PAGE).toContain("const keyOf = (s) => dubOf(s) ? 'dub:' + s.key : (s && s.voice ? s.voice : '')")
    expect(PAGE).toContain('const from = dub ? 0 : (s.from ?? 0)')
    expect(PAGE).toContain('if (!dub && s.to != null) {')
    // A press on a sentence in the words plays from there; with the audio
    // editor on it goes there, holds the scene, and hands the sentence to the hive.
    expect(PAGE).toMatch(/says\.forEach\(\(n, k\) => \{\s+n\.onclick = \(\) => \{\s+const b = bank\(\)\s+if \(!\(b && b\.canRecord\)\) \{ go\(k\); return \}\s+if \(playing\) play\(false\)\s+if \(k !== at\) go\(k\)\s+askEditor\(false\)/)
    expect(PAGE).toMatch(/const askEditor = \(follow\) => \{[\s\S]{0,120}new CustomEvent\('hc-sentence', \{ bubbles: true/)
    // The words list carries the marks and the edited words; the unseen line a
    // screen reader hears carries them too. Each row says in a word what plays
    // for it when the bank can say so; an older bank's rows keep the dot.
    expect(PAGE).toContain("const b = bank(), tags = !!(b && typeof b.stateOf === 'function')")
    expect(PAGE).toContain("if (saysBox) saysBox.classList.toggle('tagged', tags)")
    expect(PAGE).toContain("const stale = !!(st && st.stale && !(st.sound === 'page' && !steps[k].voice))")
    expect(PAGE).toContain("const word = !st ? '' : stale ? 'Needs a new voice' : (TAGS[st.sound] || '')")
    // The list lights the sentence the editor holds, as the editor says.
    expect(PAGE).toContain("el.addEventListener('hc-dub-open', (e) => {")
    expect(RECORDER).toContain("ask.above?.dispatchEvent(new CustomEvent('hc-dub-open', { bubbles: true, detail: { at } }))")
    expect(PAGE).toContain('if (words.textContent !== said) words.textContent = said')
    expect(PAGE).toContain('p.textContent = sayOf(s);')
    expect(DRONE).toContain("document.addEventListener('hc-sentence', this.#onSentence)")
    // The page lets go of takes it holds when the bank changes.
    expect(PAGE).toContain("addEventListener('hc-dubs-changed', dubsChanged)")
    expect(DRONE).toContain("new CustomEvent('hc-dubs-changed')")
  })

  it('the audio editor is off until the word turns it on, never kept on, never on a visitor page', () => {
    // jwize, 2026-11-11: "the audio editor is not for publish use and you have
    // to turn it off by default".
    expect(DRONE).toContain('  editing = false')
    expect(DRONE).toContain('if (!this.editing || visitor()) return false')
    expect(QUEEN).toContain("readonly command = 'dub'")
    expect(QUEEN).toContain("EffectBus.emit('dub:editing', word ? { on: word === 'on' } : { toggle: true })")
    // Session only: nothing about the switch is written anywhere.
    for (const source of [DRONE, QUEEN, RECORDER]) expect(source).not.toMatch(/localStorage|sessionStorage/)
    expect(DRONE).toContain('const next = on && !visitor()')
  })

  it('the editor sits above the viewer and never over it', () => {
    // jwize, 2026-11-11: "this is in the way of the presentation ... when a host
    // is editing it should be centered above the viewer".
    expect(DRONE).toContain("const above = event.target instanceof Element ? event.target.querySelector('.scene') : null")
    // Pinned to the top centre, never placed in the page's fixed grid (where it
    // lands under the scene and squeezes the picture — seen in a real page).
    expect(RECORDER).toContain('.hc-dub{position:fixed;top:.5rem;left:0;right:0;')
    expect(RECORDER).not.toMatch(/above\.before\(root\)/)
    expect(RECORDER).toContain('document.body.append(root)')
    // It goes when the scene that asked leaves the page.
    expect(RECORDER).toContain('(ask.above && !ask.above.isConnected)) dismiss()')
    // No backdrop, no modal, and it takes no key that was not pressed inside it.
    expect(RECORDER).not.toMatch(/aria-modal|inset:0|background:rgba\(6,10,15|window\.addEventListener\('keydown'/)
    expect(RECORDER).toContain("root.addEventListener('keydown', keys)")
  })

  it('a visitor plays and never records; the bee lets go while the hive runs', () => {
    expect(DRONE).toMatch(/const visitor = \(\): boolean => \{\s+try \{ return document\.documentElement\.dataset\['hypercombMode'\] === 'visitor' \} catch \{ return true \}/)
    expect(DRONE).toMatch(/dispose\(\): void \{[\s\S]{0,200}removeEventListener\('hc-sentence'/)
    // The recorder arrives with the first press, never at boot.
    expect(DRONE).not.toMatch(/^import .*dub-recorder/m)
    expect(DRONE).toContain("await import('./dub-recorder.js')")
  })

  it('the page script still parses with the dub hooks in it', () => {
    const require = createRequire(import.meta.url)
    const page = require(join(root, 'scripts', 'bridge', 'living-presentation', 'blocks', 'page.cjs')) as { render?: unknown }
    expect(typeof page.render).toBe('function')
    const script = /const SCRIPT = `((?:[^`\\]|\\[\s\S])*)`/.exec(PAGE)
    expect(script).toBeTruthy()
    // The template's own escapes, resolved the way the builder resolves them.
    const text = new Function('return `' + script![1] + '`')() as string
    expect(() => new Function(text)).not.toThrow()
  })
})

// MANAGE, DICTATE, VOICE (jwize, 2026-12-02: "a manager that allows us to edit
// the lines on the presentation while in the manage mode and then also dictate
// and record our voice"; "use our audio API and be able to update the sounds to
// our new text changes as well or add our own recordings").
describe('managing a presentation', () => {
  it('Manage is the hive\'s switch: the page throws it and reads it back, off on every load', () => {
    expect(PAGE).toContain("manageBtn = el.querySelector('.manage')")
    expect(PAGE).toContain('b.edit(!was)')
    expect(PAGE).toContain('if (syncManage) syncManage(!!(b && b.editing))')
    // Turned on, it opens the editor on the sentence on screen.
    expect(PAGE).toContain('if (!was && b.editing && says[at]) says[at].click()')
    // The switch is the same one the word throws, set at once so the press right after it records.
    expect(DRONE).toContain('edit = (on: boolean): void => { this.#onEdit(on) }')
    expect(DRONE).toContain('readonly #bank = new DubBank(on => this.#setEditing(on))')
    // Nothing about it is kept between loads.
    expect(PAGE).not.toContain("'hc-scene-words'")
  })

  it('a sentence goes to the hive with the rules its voice reads by', () => {
    expect(PAGE).toContain("sayRules = JSON.parse(el.dataset.sayRules || '[]')")
    expect(PAGE).toContain('route: location.pathname, rules: sayRules, follow }')
    expect(PAGE).toContain('data-say-rules="${esc(JSON.stringify(SAY_RULES))}"')
    expect(DRONE).toContain('const rules = asSayRules(detail?.rules)')
    expect(asSayRules([['A G P L', 'ay gee pee ell'], ['', 'x'], ['only one'], 'junk', [1, 2]])).toEqual([['A G P L', 'ay gee pee ell']])
    expect(asSayRules(undefined)).toEqual([])
    // Said as the page's voice says it; a pause marker is never read aloud.
    expect(spokenOf('Under the A G P L, [pause:900] a sign(meaning).', [['A G P L', 'ay gee pee ell'], ['sign(meaning)', 'sign of the meaning']]))
      .toBe('Under the ay gee pee ell, a sign of the meaning.')
  })

  it('the audio API speaks the new words in your voice, through your own OpenRouter key', async () => {
    const body = speechBody('Hello.', ['QUJD', 'REVG', 'R0hJ', 'SktM'])
    expect(body.model).toBe(CLONE_MODEL)
    expect(body.response_format).toBe('mp3')
    // At most three clips of the voice, each a WAV.
    expect(body.input_references).toHaveLength(3)
    expect(body.input_references[0]).toEqual({ type: 'input_audio', input_audio: { data: 'data:audio/wav;base64,QUJD', format: 'wav' } })
    const sent: Array<{ url: string; init: RequestInit }> = []
    const answered = await speak('Hello.', ['QUJD'], 'sk-or-v1-test', async (url, init) => {
      sent.push({ url, init })
      return new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'audio/mpeg' } })
    })
    expect(answered.ok).toBe(true)
    if (answered.ok) expect(answered.take.type).toBe('audio/mpeg')
    expect(sent[0]!.url).toBe(SPEECH_ENDPOINT)
    expect((sent[0]!.init.headers as Record<string, string>)['Authorization']).toBe('Bearer sk-or-v1-test')
    // No referrer and no cookie go with it.
    expect(sent[0]!.init.referrerPolicy).toBe('no-referrer')
    expect(sent[0]!.init.credentials).toBe('omit')
    // A stalled request ends: the editor's Done waits for it no longer than this.
    expect(sent[0]!.init.signal).toBeInstanceOf(AbortSignal)
    // The key is the one the chat uses.
    expect(SPEECH_KEY_OWNER).toBe('openrouter')
    expect(VOICE).toContain('llmKeyStore.get(SPEECH_KEY_OWNER)')
    // ...read where nothing is written: never beside a pool.
    expect(DRONE).not.toContain('llmKeyStore')
    // A refusal says why, in the router's own words.
    const refused = await speak('Hello.', ['QUJD'], 'k', async () => new Response(JSON.stringify({ error: { message: 'No allowed providers' } }), { status: 404 }))
    expect(refused).toEqual({ ok: false, error: 'OpenRouter 404: No allowed providers' })
    // Nothing is asked without a key, a voice to clone, or words.
    let calls = 0
    const never = async (): Promise<Response> => { calls++; return new Response('') }
    expect((await speak('Hello.', ['QUJD'], '', never)).ok).toBe(false)
    expect((await speak('Hello.', [], 'k', never)).ok).toBe(false)
    expect((await speak('  ', ['QUJD'], 'k', never)).ok).toBe(false)
    expect(calls).toBe(0)
  })

  it('a clip of your voice is sent as mono 16-bit WAV', () => {
    const bytes = wavBytes(new Float32Array([0, 1, -1, 0.5]), 24000)
    const view = new DataView(bytes.buffer)
    expect(new TextDecoder().decode(bytes.subarray(0, 4))).toBe('RIFF')
    expect(new TextDecoder().decode(bytes.subarray(8, 16))).toBe('WAVEfmt ')
    expect(view.getUint16(22, true)).toBe(1)
    expect(view.getUint32(24, true)).toBe(24000)
    expect(view.getUint16(34, true)).toBe(16)
    expect(view.getUint32(40, true)).toBe(8)
    expect(view.getInt16(46, true)).toBe(0x7fff)
    expect(view.getInt16(48, true)).toBe(-0x8000)
  })

  it('a sentence whose words changed is found until a take says them', () => {
    const changed = (extra: Partial<DubRecord>): DubRecord => record({ text: 'New words.', reworded: true, ...extra })
    const found = unvoiced([
      changed({ say: sig('1'), voice: '' }),
      changed({ say: sig('2'), read: 'Old words.' }),
      changed({ say: sig('3'), read: 'New words.' }),
      // A take kept before the record said what it reads is taken at its word.
      changed({ say: sig('4') }),
      record({ say: sig('5'), voice: '' }),
    ]).map(found => found.say)
    expect(found).toEqual([sig('1'), sig('2')])
    // What a take says and who made it ride the record, only beside a take.
    expect(asDubRecord(record({ read: '  New   words. ', made: 'openrouter:x' }))).toMatchObject({ read: 'New words.', made: 'openrouter:x' })
    expect(asDubRecord(record({ voice: '', read: 'x', made: 'y' }))).not.toHaveProperty('read')
    expect(asDubRecord(record({ voice: '', read: 'x', made: 'y' }))).not.toHaveProperty('made')
    // A voiced take is never cloned from: only your own recordings are.
    expect(DRONE).toContain('if (record?.voice && !record.made) own.push(record)')
  })

  it('each sentence says in a word what plays for it, and when that sound is older than its words', () => {
    // Nothing of yours: the page's voice, or a bank's take when one fills it.
    expect(soundStateOf(undefined, false)).toEqual({ sound: 'page', seconds: 0, stale: false })
    expect(soundStateOf(undefined, true)).toEqual({ sound: 'bank', seconds: 0, stale: false })
    // Your recording, or the AI in your voice; a record of words alone plays the page's voice.
    expect(soundStateOf(record({ seconds: 4.2 }), false)).toEqual({ sound: 'yours', seconds: 4.2, stale: false })
    expect(soundStateOf(record({ made: 'openrouter:x' }), false)).toMatchObject({ sound: 'ai' })
    expect(soundStateOf(record({ voice: '', text: 'New words.', reworded: true }), true)).toEqual({ sound: 'page', seconds: 0, stale: true })
    // Stale: a take of earlier words, or new words with no take under them.
    expect(soundIsStale(record({ text: 'New words.', read: 'Old words.' }))).toBe(true)
    expect(soundIsStale(record({ text: 'New  words.', read: 'New words.' }))).toBe(false)
    expect(soundIsStale(record({ text: 'New words.', reworded: true }))).toBe(false)
    expect(soundIsStale(record({ voice: '', reworded: true }))).toBe(true)
    expect(soundIsStale(record({ voice: '' }))).toBe(false)
    // The page asks the bank sentence by sentence; a bank with nothing in it says nothing.
    expect(DRONE).toMatch(/stateOf = \(key: string\): SoundState \| null => \{/)
    expect(PAGE).toContain("try { st = tags ? b.stateOf(steps[k].key) : null } catch {}")
    // "Voice N changed sentences with AI" counts the scene on screen, and stops between sentences.
    expect(DRONE).toContain('voiceUnvoiced: (progress, stop) => this.#bank.voiceUnvoiced(rules, progress, keys, stop)')
    expect(DRONE).toMatch(/for \(const record of todo\) \{\s+if \(stop\(\)\) break/)
    expect(DRONE).toContain('const only = keys ? new Set(keys) : null')
  })

  it('the editor dictates, takes a file, voices, and listens only when asked', () => {
    expect(RECORDER).toContain("picker.accept = 'audio/*'")
    expect(RECORDER).toContain("dictate.textContent = t('dub.dictate', 'Dictate')")
    expect(RECORDER).toContain("voiceIt.textContent = t('dub.voice', 'Voice it with AI')")
    expect(RECORDER).toContain("asSample.textContent = t('dub.as-sample', 'Use as my voice sample')")
    // Nothing listens to a recording: the browser's recognizer may send what it
    // hears to its maker, so it runs only while Dictate is on.
    expect(RECORDER).not.toMatch(/use-heard|useHeard|saidNow/)
    expect(RECORDER.match(/\blisten\(/g)?.length).toBe(1)
    expect(RECORDER).toContain('const mine: Recognition | null = listen(said => {')
    // Words compared as said, case and punctuation aside.
    expect(sameWords('Hello, there.', 'hello there')).toBe(true)
    expect(sameWords('Hello there.', 'Hello where.')).toBe(false)
    // A voiced take is played as soon as it comes back, and kept only when asked.
    expect(RECORDER).toMatch(/hold\(outcome\.take, seconds, ask\.made \?\? 'openrouter'\)[\s\S]{0,400}hear\(\)/)
  })
})
