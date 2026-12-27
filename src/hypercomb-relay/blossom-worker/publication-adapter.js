import { contracts } from './session-contract.js'

export async function signature(text) {
  const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))
  return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
}

// A discovery convention over ordinary flat pool paths. Access policy is
// enforced by the host before calling the adapter, independently of CORS.
export const RECORD_REQUIREMENTS = 'requirements:records'
export function publicationAdapter({ offers, read, lookup, write, origin='*', session=false, authoring={} }) {
  const { catalog, complete, template } = contracts()
  const needs = catalog(offers)
  const descriptions=Promise.all(needs.map(async need=>{
    // The template signature rides beside the name, so any app can tell
    // that two differently named pools hold the same kind of record.
    const body=JSON.stringify({need,template:await signature(JSON.stringify(template(need))),access:session?'session':write?'write':'read',authoring:authoring[need.meaning]})
    return {body,sig:await signature(body)}
  }))
  const headers = { 'Access-Control-Allow-Origin':origin, 'Access-Control-Allow-Methods':'GET, HEAD, PUT, OPTIONS',
    'Access-Control-Allow-Headers':'Content-Type, If-Match', 'Cache-Control':'no-store' }
  const reply = (body,status=200) => new Response(body,{status,headers})
  return async request => {
    const { pathname, searchParams } = new URL(request.url)
    const match = /^\/([a-f0-9]{64})\/([a-f0-9]{64})?$/.exec(pathname)
    const miss=()=>searchParams.has('held')?reply(null,204):reply('Not held',404)
    const flat=/^\/([a-f0-9]{64})$/.exec(pathname)
    if(flat && ['GET','HEAD'].includes(request.method)) {
      for(const {body,sig} of await descriptions) if(sig===flat[1]) return reply(request.method==='HEAD'?null:body)
      if(!session && lookup) {
        const body=await lookup(flat[1])
        if(typeof body==='string' && await signature(body)===flat[1]) return reply(request.method==='HEAD'?null:body)
      }
      return miss()
    }
    if (!match) return miss()
    const [,address,member]=match
    const directory=address===await signature(RECORD_REQUIREMENTS)
    let need
    if(!directory && !session) for(const item of needs) if(address===await signature(item.meaning)) need=item
    if(!directory && !need) return miss()
    if(request.method==='OPTIONS') return reply(null,204)
    if(request.method==='PUT') {
      if (!member || !need || !write) return reply('Read only',405)
      if(request.headers.get('if-match')!=='"'+await signature(JSON.stringify(need))+'"') return reply('Shape changed',412)
      const data=await request.text()
      // A reader stops at 24,000 bytes, so nothing longer may enter a pool.
      if (new TextEncoder().encode(data).length>24000 || await signature(data)!==member) return reply('Invalid signature',400)
      let values
      try { values=JSON.parse(data) } catch { return reply('Invalid JSON',400) }
      if (!complete(need,values)) return reply('Invalid record',400)
      await write({sig:member,meaning:need.meaning,values})
      return reply(member,201)
    }
    if(!['GET','HEAD'].includes(request.method)) return reply('Method not allowed',405)
    if(member) return miss()
    if(directory) return reply(request.method==='HEAD'?null:(await descriptions).map(d=>d.sig+'\n').join(''))
    const rows=(await read(need.meaning)).slice(0,200).filter(values=>complete(need,values))
    const names=new Set()
    for (const row of rows) {
      const body=JSON.stringify(row,Object.keys(row).sort())
      const sig=await signature(body)
      names.add(sig)
    }
    return reply(request.method==='HEAD'?null:[...names].map(s=>s+'\n').join(''))
  }
}
