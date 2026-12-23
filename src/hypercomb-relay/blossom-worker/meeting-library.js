import {createHash,randomUUID} from 'node:crypto'
import {join} from 'node:path'
import {homedir} from 'node:os'
import {mkdir,readFile,writeFile,rename} from 'node:fs/promises'

const hash=text=>createHash('sha256').update(text).digest('hex')
const index=hash('meeting:adoptions')
export function library(root=join(process.env.LOCALAPPDATA||homedir(),'Hypercomb','MeetingHost','Library')){
  const read=async sig=>JSON.parse(await readFile(join(root,sig),'utf8'))
  async function items(){
    try{return (await read(index)).items}catch(e){if(e.code==='ENOENT')return [];throw e}
  }
  async function write(sig,text){
    const tmp=join(root,randomUUID()+'.tmp')
    await writeFile(tmp,text,{flag:'wx',mode:0o600})
    await rename(tmp,join(root,sig))
  }
  let pending=Promise.resolve()
  return {
    items,
    async member(sig){
      if(!/^[0-9a-f]{64}$/.test(sig)||!(await items()).some(i=>i.sig===sig))throw Error()
      const bytes=await readFile(join(root,sig),'utf8')
      if(hash(bytes)!==sig)throw Error()
      return JSON.parse(bytes)
    },
    adopt(env,posts,{sig,title,meaning}){
      const run=pending.then(async()=>{
        const post=posts.find(p=>p.sig===sig)
        let text,entry
        if(post){
          text=await (await env.SESSION_STORE.get(sig)).text()
          if(hash(text)!==sig)throw Error()
          const {author,by,at,meaning}=post
          entry={sig,kind:'resource',title:by||'Guest '+author,at,meaning}
        }else{
          if(sig||!title?.trim()||title.length>60||!JSON.parse(env.SESSION_OFFERS).some(n=>n.meaning===meaning))throw Error()
          text=JSON.stringify({kind:'meeting-view',meaning,title:title.trim(),fills:env.SESSION_FILLS})
          entry={sig:hash(text),kind:'view',title:title.trim(),at:Date.now(),meaning,fills:env.SESSION_FILLS}
        }
        await mkdir(root,{recursive:true,mode:0o700})
        const rows=await items()
        if(!rows.some(i=>i.sig===entry.sig)){
          await write(entry.sig,text)
          await write(index,JSON.stringify({items:[entry,...rows]}))
        }
        return entry
      })
      pending=run.catch(()=>{})
      return run
    }
  }
}
