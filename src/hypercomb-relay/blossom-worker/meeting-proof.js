import {lookup} from 'node:dns/promises'
import {get} from 'node:https'
import {BlockList,isIPv4} from 'node:net'
import {randomBytes,createHash} from 'node:crypto'
import {maxMarkers,validateHistory,verifySig} from './domain-history.js'

const blocked=new BlockList()
for(const cidr of ['0.0.0.0/8','10.0.0.0/8','100.64.0.0/10','127.0.0.0/8','169.254.0.0/16','172.16.0.0/12','192.0.0.0/24','192.0.2.0/24','192.88.99.0/24','192.168.0.0/16','198.18.0.0/15','198.51.100.0/24','203.0.113.0/24','224.0.0.0/3']){
  const [ip,bits]=cidr.split('/')
  blocked.addSubnet(ip,Number(bits))
}
// Resolve once and pin the address. Keep TLS verification bound to the domain.
// No redirect, cookies, supplied ports or user-selected paths.
async function history(domain){
  const signal=AbortSignal.timeout(12000)
  const {address}=await lookup(domain,{family:4})
  if(!isIPv4(address)||blocked.check(address))throw Error()
  const scope=createHash('sha256').update(domain).digest('hex')
  const read=i=>new Promise((resolve,reject)=>{
    const request=get({hostname:domain,servername:domain,port:443,path:'/'+scope+'/'+String(i).padStart(4,'0'),
      agent:false,family:4,lookup:(_h,_o,cb)=>cb(null,address,4),signal},async res=>{
      try{
        if(res.statusCode===404){res.destroy();resolve(null);return}
        if(res.statusCode!==200)throw Error()
        const chunks=[]
        let size=0
        for await(const chunk of res){
          size+=chunk.length
          if(size>32768)throw Error()
          chunks.push(chunk)
        }
        const marker=JSON.parse(Buffer.concat(chunks).toString())
        if(!marker||typeof marker!=='object')throw Error()
        resolve(marker)
      }catch(e){res.destroy();reject(e)}
    })
    request.on('error',reject)
  })
  const rows=[]
  for(let i=0;i<=maxMarkers;i++){
    const row=await read(i)
    if(row===null)return rows
    rows.push(row)
  }
  throw Error('Unsupported history length')
}
export function meetingProof(resolve=history){
  const challenges=new Map(),pins=new Map()
  return {
    clear(who){challenges.delete(who)},
    issue(who,domain,origin){
      const created_at=Math.floor(Date.now()/1000)
      const event={kind:20001,created_at,tags:[['challenge',randomBytes(32).toString('hex')],['domain',domain],['origin',origin]],content:'Verify my domain key for this Hypercomb meeting only.'}
      challenges.set(who,{domain,event})
      return event
    },
    async verify(who,domain,signed){
      const pending=challenges.get(who)
      challenges.delete(who)
      if(!pending||pending.domain!==domain||!signed)return false
      const {kind,created_at,tags,content}=pending.event
      const {pubkey,sig}=signed
      if(Date.now()/1000-created_at>120||typeof pubkey!=='string'||typeof sig!=='string'||!/^[a-f0-9]{64}$/.test(pubkey)||!/^[a-f0-9]{128}$/.test(sig))return false
      const hash=createHash('sha256').update(JSON.stringify([0,pubkey,created_at,kind,tags,content])).digest('hex')
      if(hash!==signed.id||!verifySig(sig,hash,pubkey))return false
      const {pubkey:active,heads}=await validateHistory(domain,await resolve(domain))
      const pin=pins.get(domain)
      if(pin&&heads[pin.index]!==pin.head)return false
      pins.set(domain,{index:heads.length-1,head:heads.at(-1),active})
      return active===pubkey&&Date.now()/1000-created_at<=120
    },
    current(domain,pubkey){
      return !!pubkey&&pins.get(domain)?.active===pubkey
    }
  }
}
