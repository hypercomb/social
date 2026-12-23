// sharing/invite-qr.view.ts
//
// THE INVITE, AS A CODE TO POINT A PHONE AT (jwize 2026-10-25: "a link or QR from the desktop that adds the
// phone's own key"). `keys allow` shows it in a small window beside the link it copied: the phone's camera
// reads it, opens the link, and the phone asks once before adding its key. The code is the link and nothing
// more — the invite works once and ends when its ten minutes do, and so does this window.
//
// IT IS LIGHT, like the room's code (room-qr.view.ts): a small printed card that slides up into the corner
// and settles there, in the journal's daylight look whatever theme the shell wears (QR_WINDOW_ROLES). A thin
// rule under the code drains over the invite's minutes, so the time left is shown by motion and not by a
// number ticking; with reduced motion it is not drawn, and the words still say how long the invite lasts.
//
// NOTHING HERE IS MARKUP BUT THE DRAWING. The drawing is asked for with the link alone; its label is a
// translated word, and a translated word can come from a community catalog, so it is set afterwards as an
// attribute value on the element that already exists, never handed to the drawing as text to be parsed.
//
// ITS WORDS ARE ITS OWN, in all fourteen locales, under its own namespace: no catalog has to carry them,
// and no healed community catalog can fill them (a heal only fills what a locale lacks, and nothing is
// lacking here). Close is the app's own, already translated word.
//
// ESCAPE PUTS IT AWAY. It is a corner card, not a modal: the focus stays where it was (the command line
// where `keys allow` was typed, as a rule), and every other key goes on as before. Only Escape is heard,
// in the capture phase, and that press stops here: the command line does not also act on it. The hive's
// keymap listens on the window from boot and so hears the press first; with the focus in the command line
// its escape cascade stands aside, and with the focus anywhere else the cascade's sweep and this card go
// together, which is what Escape means (show me the hexagons). A modal over the card owns the keyboard,
// and its Escape is left to it.

import { get, I18N_IOC_KEY, type I18nProvider } from '@hypercomb/core'
import { qrSvg } from './qr-code.js'
import { QR_WINDOW_ROLES } from './room-qr.view.js'

const STYLE_ID = 'hc-invite-qr-styles'

/** The namespace the card's own words are registered under. */
export const INVITE_QR_NAMESPACE = 'invite-qr.hypercomb.social'

type InviteQrKey = 'keys.qr.title' | 'keys.qr.note' | 'keys.qr.label'

/** The card's words, in every locale the shell ships. English is also the word when no i18n is loaded. */
export const INVITE_QR_WORDS: Readonly<Record<string, Readonly<Record<InviteQrKey, string>>>> = {
  en: {
    'keys.qr.title': 'Point the phone at this',
    'keys.qr.note': 'Works once, for ten minutes. The phone asks before it adds its key.',
    'keys.qr.label': 'Invite to add a device',
  },
  ja: {
    'keys.qr.title': 'スマートフォンをこれに向けてください',
    'keys.qr.note': '1回だけ、10分間有効です。スマートフォンは鍵を追加する前に確認します。',
    'keys.qr.label': 'デバイスを追加する招待',
  },
  zh: {
    'keys.qr.title': '用手机对准这里',
    'keys.qr.note': '仅可使用一次，有效期十分钟。手机在添加自己的密钥之前会先询问。',
    'keys.qr.label': '添加设备的邀请',
  },
  es: {
    'keys.qr.title': 'Apunta el teléfono hacia aquí',
    'keys.qr.note': 'Funciona una vez, durante diez minutos. El teléfono pregunta antes de añadir su clave.',
    'keys.qr.label': 'Invitación para añadir un dispositivo',
  },
  ar: {
    'keys.qr.title': 'وجّه الهاتف نحو هذا',
    'keys.qr.note': 'يعمل مرة واحدة، لمدة عشر دقائق. يسأل الهاتف قبل أن يضيف مفتاحه.',
    'keys.qr.label': 'دعوة لإضافة جهاز',
  },
  pt: {
    'keys.qr.title': 'Aponte o telefone para isto',
    'keys.qr.note': 'Funciona uma vez, durante dez minutos. O telefone pergunta antes de adicionar a sua chave.',
    'keys.qr.label': 'Convite para adicionar um dispositivo',
  },
  fr: {
    'keys.qr.title': 'Pointez le téléphone vers ceci',
    'keys.qr.note': 'Fonctionne une fois, pendant dix minutes. Le téléphone demande avant d\'ajouter sa clé.',
    'keys.qr.label': 'Invitation à ajouter un appareil',
  },
  de: {
    'keys.qr.title': 'Richte das Telefon hierauf',
    'keys.qr.note': 'Gilt einmal, zehn Minuten lang. Das Telefon fragt, bevor es seinen Schlüssel hinzufügt.',
    'keys.qr.label': 'Einladung, ein Gerät hinzuzufügen',
  },
  ko: {
    'keys.qr.title': '휴대폰을 여기에 대세요',
    'keys.qr.note': '한 번, 10분 동안만 유효합니다. 휴대폰은 키를 추가하기 전에 먼저 묻습니다.',
    'keys.qr.label': '기기 추가 초대',
  },
  ru: {
    'keys.qr.title': 'Наведите телефон сюда',
    'keys.qr.note': 'Действует один раз, десять минут. Телефон спросит, прежде чем добавить свой ключ.',
    'keys.qr.label': 'Приглашение добавить устройство',
  },
  hi: {
    'keys.qr.title': 'फ़ोन को इसकी ओर करें',
    'keys.qr.note': 'एक बार, दस मिनट तक काम करता है। फ़ोन अपनी कुंजी जोड़ने से पहले पूछता है।',
    'keys.qr.label': 'डिवाइस जोड़ने का आमंत्रण',
  },
  id: {
    'keys.qr.title': 'Arahkan ponsel ke sini',
    'keys.qr.note': 'Berlaku sekali, selama sepuluh menit. Ponsel bertanya dulu sebelum menambahkan kuncinya.',
    'keys.qr.label': 'Undangan untuk menambahkan perangkat',
  },
  tr: {
    'keys.qr.title': 'Telefonu buna doğrultun',
    'keys.qr.note': 'Bir kez, on dakika boyunca geçerlidir. Telefon anahtarını eklemeden önce sorar.',
    'keys.qr.label': 'Cihaz ekleme daveti',
  },
  it: {
    'keys.qr.title': 'Inquadra questo con il telefono',
    'keys.qr.note': 'Vale una volta, per dieci minuti. Il telefono chiede prima di aggiungere la sua chiave.',
    'keys.qr.label': 'Invito ad aggiungere un dispositivo',
  },
}

/** The providers the card's words are already registered with (a reload brings a new one). */
const registered = new WeakSet<object>()

/** The shell's i18n, with the card's words registered on it once. */
const i18n = (): I18nProvider | undefined => {
  const provider = get<I18nProvider>(I18N_IOC_KEY)
  if (provider && !registered.has(provider)) {
    registered.add(provider)
    for (const [locale, words] of Object.entries(INVITE_QR_WORDS)) {
      provider.registerTranslations?.(INVITE_QR_NAMESPACE, locale, words)
    }
  }
  return provider
}

/** The participant's words for one of the card's own keys. */
const word = (key: InviteQrKey): string => {
  const value = i18n()?.t?.(key, undefined, INVITE_QR_NAMESPACE)
  return value && value !== key ? value : INVITE_QR_WORDS['en']![key]
}

/** The app's word for `key`, or the English when the catalog has none. */
const appWord = (key: string, fallback: string): string => {
  const value = i18n()?.t?.(key)
  return value && value !== key ? value : fallback
}

let open: HTMLElement | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let offKey: (() => void) | null = null

export function closeInviteQr(): void {
  if (timer) clearTimeout(timer)
  timer = undefined
  offKey?.()
  offKey = null
  open?.remove()
  open = null
}

/** Show `link` as a code until `until` (unix seconds), or until it is closed. False when it cannot be drawn. */
export function showInviteQr(link: string, until: number, title = word('keys.qr.title')): boolean {
  // The link and nothing else: a label handed to the drawing becomes markup.
  const svg = typeof document === 'undefined' ? null : qrSvg(link)
  if (!svg) return false
  closeInviteQr()
  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement('style')
    style.id = STYLE_ID
    style.textContent = `
.hc-invite-qr{${QR_WINDOW_ROLES}
  position:fixed;z-index:100001;right:1rem;bottom:1rem;box-sizing:border-box;width:min(19rem,calc(100vw - 2rem));
  padding:1rem 1rem .875rem;display:grid;gap:.625rem;justify-items:center;color:var(--qr-ink-loud);
  background:rgb(var(--qr-pane));border-radius:var(--hc-radius-floating,4px);font-family:var(--qr-ui-font);font-size:.875rem;
  box-shadow:0 0 0 1px rgba(var(--qr-shadow),.08),0 .125rem .375rem rgba(var(--qr-shadow),.1),0 1.25rem 3rem -.75rem rgba(var(--qr-shadow),.32);
  animation:hc-invite-qr-arrive var(--qr-settle) var(--qr-ease)}
.hc-invite-qr strong{font-family:var(--qr-title-font);font-size:1.125rem;font-weight:600;line-height:1.25;text-align:center;
  color:var(--qr-ink-loud);overflow-wrap:anywhere}
.hc-invite-qr-code{width:100%;line-height:0;border-radius:.25rem;overflow:hidden;
  box-shadow:0 0 0 1px rgba(var(--qr-shadow),.12),0 .375rem 1rem -.375rem rgba(var(--qr-shadow),.3)}
.hc-invite-qr-code svg{display:block;width:100%;height:auto}
.hc-invite-qr-time{width:100%;height:.125rem;border-radius:.0625rem;background:var(--qr-under);overflow:hidden}
.hc-invite-qr-time::after{content:'';display:block;height:100%;background:var(--qr-edge);transform-origin:left center;
  animation:hc-invite-qr-drain var(--hc-invite-qr-left,600000ms) linear forwards}
.hc-invite-qr small{font-size:.8125rem;line-height:1.4;color:var(--qr-ink-plain);text-align:center;overflow-wrap:anywhere}
.hc-invite-qr button{justify-self:end;min-height:2.75rem;min-width:5.5rem;padding:.375rem 1rem;border-radius:var(--hc-radius-control,2px);
  border:1px solid var(--qr-edge);background:rgb(var(--qr-pane));color:var(--qr-ink-loud);font:500 .875rem/1.2 var(--qr-ui-font);
  cursor:pointer;box-shadow:0 1px 2px rgba(var(--qr-shadow),.14);
  transition:transform var(--qr-change) ease-out,box-shadow var(--qr-change) ease-out,background-color var(--qr-change) ease-out}
.hc-invite-qr button:hover{background:var(--qr-under);transform:translateY(-.125rem);box-shadow:0 .5rem 1rem -.375rem rgba(var(--qr-shadow),.35)}
.hc-invite-qr button:active{transform:translateY(0);box-shadow:0 0 1px rgba(var(--qr-shadow),.2)}
.hc-invite-qr button:focus-visible{outline:2px solid var(--qr-ring);outline-offset:2px}
@keyframes hc-invite-qr-arrive{from{opacity:0;transform:translateY(1rem)}}
@keyframes hc-invite-qr-drain{to{transform:scaleX(0)}}
@media (prefers-reduced-motion:reduce){
  .hc-invite-qr{animation-name:hc-invite-qr-fade}
  .hc-invite-qr-time{display:none}
  .hc-invite-qr button,.hc-invite-qr button:hover,.hc-invite-qr button:active{transform:none;transition:none}}
@keyframes hc-invite-qr-fade{from{opacity:0}}`
    document.head.appendChild(style)
  }
  const ms = Math.max(1_000, until * 1000 - Date.now())
  const box = document.createElement('div')
  box.className = 'hc-invite-qr'
  box.setAttribute('role', 'dialog')
  box.setAttribute('aria-label', title)
  const heading = document.createElement('strong')
  heading.textContent = title
  const art = document.createElement('div')
  art.className = 'hc-invite-qr-code'
  // The one markup set here is the drawing made from the link's bytes; its label goes on afterwards, as a value.
  art.innerHTML = svg
  art.querySelector('svg')?.setAttribute('aria-label', word('keys.qr.label'))
  // The minutes left, drained by the stylesheet: a picture of the words below, so it is hidden from a reader.
  const time = document.createElement('div')
  time.className = 'hc-invite-qr-time'
  time.setAttribute('aria-hidden', 'true')
  time.style.setProperty('--hc-invite-qr-left', `${ms}ms`)
  const note = document.createElement('small')
  note.textContent = word('keys.qr.note')
  const close = document.createElement('button')
  close.type = 'button'
  close.textContent = appWord('invite.qr.close', 'Close')
  close.addEventListener('click', closeInviteQr)
  box.append(heading, art, time, note, close)
  document.body.appendChild(box)
  open = box
  timer = setTimeout(closeInviteQr, ms)
  // Escape, and only Escape, puts the card away (see the head of this file). A modal over it keeps its own.
  const onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || document.querySelector('[aria-modal="true"]')) return
    event.preventDefault()
    event.stopImmediatePropagation()
    closeInviteQr()
  }
  window.addEventListener('keydown', onKey, true)
  offKey = () => window.removeEventListener('keydown', onKey, true)
  return true
}
