import test from 'node:test'
import assert from 'node:assert/strict'
import {profile,setAccess,canView} from './meeting-access.js'
import {handleSession,invite} from './session.js'
import {demoCatalog} from './meeting-catalog.js'

test('name fallback, domain normalization and explicit participant selection',()=>{
  assert.equal(profile({}),null)
  assert.equal(profile({domain:'bad domain'}),null)
  assert.equal(profile({name:'Sam'}).label,'Sam')
  assert.equal(profile({domain:'https://EXAMPLE.org/'}).label,'example.org')
  const id=crypto.randomUUID()
  const next=setAccess({version:0},{version:0,groups:[{id,name:'Family',members:[1]}],rules:{'life:memory':[id]}},[{number:1}],['life:memory'])
  assert.equal(canView(next,1,'life:memory'),true)
  assert.equal(canView(next,2,'life:memory'),false)
  assert.throws(()=>setAccess(next,{version:0},[],[]))
})

test('restricted data stays out of guest actions, reads and direct links',async()=>{
  const root=new Map(),origin='https://meeting.example'
  const catalog=demoCatalog('both')
  const env={SESSION_SECRET:'s'.repeat(40),SESSION_DEMO:catalog.demo,SESSION_OFFERS:JSON.stringify(catalog.offers),
    SESSION_AUTHORING:catalog.metadata,SESSION_ACCESS:{version:0,groups:[],rules:{}},
    SESSION_STORE:{get:key=>root.get(key),put(key,text){
      const item={etag:crypto.randomUUID(),json:()=>JSON.parse(text),text:()=>text}
      root.set(key,item);return item
    }}}
  const pass=(await invite(origin,env.SESSION_SECRET,Date.now()+60000,4)).split('#')[1]
  const a='a'.repeat(64),b='b'.repeat(64)
  const run=req=>handleSession(req,env,async r=>new Uint8Array(await r.arrayBuffer()))
  const call=(device,action,fields={})=>run(new Request(origin+'/session',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({pass,device,action,...fields})}))
  assert.equal((await call(a,'join')).status,422)
  const join={profile:{domain:'example.org'}}
  const {shapes}=await (await call(a,'join',join)).json()
  const guest=await (await call(b,'join',{profile:{name:'Sam'}})).json()
  assert.deepEqual(guest.people[1],{number:2,name:'Sam',domain:''})
  assert.equal((await call(b,'domain',{domain:'bad value'})).status,400)
  const changed=await (await call(b,'domain',{domain:'example.org'})).json()
  assert.deepEqual(changed.people[1],{number:2,name:'Sam',domain:'example.org'})
  assert.equal(changed.people[0].domain,'example.org')
  const meaning='chat:message',record={meaning,id:crypto.randomUUID(),contract:shapes[meaning],values:{message:'Hello'}}
  const {posts}=await (await call(a,'post',record)).json()
  const link=device=>run(new Request(origin+'/'+posts[0].sig,{headers:{Authorization:'Meeting '+pass+' '+device}}))
  assert.equal((await link(b)).status,200)
  env.SESSION_ACCESS={version:1,groups:[{id:'one',members:[1]}],rules:{[meaning]:['one']}}
  const restricted=await (await call(b,'join')).json()
  assert.equal(restricted.posts.length,0)
  assert.ok(!restricted.views.some(v=>v.meaning===meaning))
  assert.ok(!restricted.offers.some(v=>v.meaning===meaning))
  assert.equal((await call(b,'post',record)).status,403)
  assert.equal((await link(b)).status,404)
  assert.equal((await link(a)).status,200)
  await call(b,'domain',{domain:''})
  const read=await (await call(a,'read')).json()
  assert.deepEqual(read.people[1],{number:2,name:'Sam',domain:''})
  assert.equal((await link(b)).status,404)
})
