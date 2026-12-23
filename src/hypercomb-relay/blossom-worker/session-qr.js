// Node 24. Run from a private terminal. The secret never goes into the QR.
import { writeFile } from 'node:fs/promises'
import { qrSvg } from '../../hypercomb-essentials/src/sharing/qr-code.ts'
import { invite } from './session.js'
const [origin, file, count='1', hours='2'] = process.argv.slice(2)
const secret = process.env.SESSION_SECRET
if (!file || !origin || new URL(origin).origin !== origin || !origin.startsWith('https://') ||
    !(secret?.length >= 32) || !Number.isInteger(+count) || +count < 1 || +count > 50 ||
    !Number.isInteger(+hours) || +hours < 1 || +hours > 24) {
  throw new Error('Set SESSION_SECRET and run node session-qr.js https://example.org code.svg [1–50 seats] [1–24 hours]')
}
const link=await invite(origin,secret,Date.now()+Number(hours)*3600000,Number(count))
const svg=qrSvg(link)
if(!svg) throw Error('Host name too long for QR')
await writeFile(file,svg,{flag:'wx',mode:0o600})
console.log('Session QR saved. Maximum AI spend $5 USD shared. Expires in '+hours+' hours.')
