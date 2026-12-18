import test from 'node:test'
import assert from 'node:assert/strict'
import worker from './worker.js'
import { invite } from './session.js'
import { publicationAdapter,signature } from './publication-adapter.js'
import { defaults } from './session-contract.js'

const origin='https://club.example'
const device='a'.repeat(64)
function setup(){
  let etag=0
  const objects=new Map()
  const store={
    async get(key){return objects.get(key)},
    async put(key,data,{onlyIf}){
      const old=objects.get(key)
      if(old ? onlyIf.etagMatches!==old.etag : onlyIf.etagDoesNotMatch!=='*') return null
      const next={etag:String(++etag),json:async()=>JSON.parse(data),text:async()=>data}
      objects.set(key,next)
      return next
    }
  }
  const env={SESSION_ORIGIN:origin,SESSION_SECRET:'s'.repeat(40),SESSION_STORE:store,SESSION_OPENROUTER_API_KEY:'fake',
    SITE_OPERATORS:JSON.stringify({'club.example':'1'.repeat(64)})}
  const call=async(action,pass,extra={})=>worker.fetch(new Request(origin+'/session',{method:'POST',
    headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({action,pass,device,...extra})}),env,{})
  return {env,call,link:async(seats=1,ms=60000)=>(await invite(origin,env.SESSION_SECRET,Date.now()+ms,seats)).split('#')[1]}
}
test('mobile entrance, valid passes only, expiry, last seat race and reload',async()=>{
  const {env,call,link}=setup()
  const page=await worker.fetch(new Request(origin+'/session'),env,{})
  assert.match(await page.text(),/Community session/)
  const pass=await link()
  assert.equal((await call('join',pass.slice(0,-3)+'abcx')).status,403)
  assert.equal((await call('join',await link(1,-100))).status,410)
  const joins=await Promise.all([call('join',pass),call('join',pass,{device:'b'.repeat(64)})])
  assert.deepEqual(joins.map(r=>r.status).sort(),[200,409])
  assert.equal((await call('join',pass,{device:joins[0].ok?device:'b'.repeat(64)})).status,200)
})
test('concurrent asks cannot double-spend, uncertain billing retains the hold, posting remains free',async t=>{
  const {call,link}=setup()
  const pass=await link(2,36000000)
  await call('join',pass)
  let calls=0
  t.mock.method(globalThis,'fetch',async()=>{calls++;if(calls===1) await new Promise(r=>setTimeout(r,30));throw Error('timeout')})
  const ask=()=>call('ask',pass,{message:'hello',meaning:defaults[1].meaning,current:'question'})
  const results=await Promise.all([ask(),ask()])
  assert.deepEqual(results.map(r=>r.status).sort(),[429,502])
  let now=Date.now()
  const tick=t.mock.method(Date,'now',()=>now)
  for(let i=0;i<420;i++) {now+=61000;await ask()}
  tick.mock.restore()
  assert.equal(calls,407)
  assert.equal((await (await call('join',pass)).json()).remaining,116000)
  const contract=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(defaults[1])))).toString('hex')
  const data={meaning:defaults[1].meaning,values:{question:'Coffee?'},contract,id:crypto.randomUUID()}
  assert.equal((await call('post',pass,{...data,values:{extra:true}})).status,409)
  for(let i=0;i<2;i++) assert.equal((await call('post',pass,data)).status,200)
  const other=await (await call('join',pass,{device:'c'.repeat(64)})).json()
  assert.equal(other.posts.length,1)
  assert.equal(other.remaining,116000)
})
test('verified usage settles to microdollars',async t=>{
  const {call,link}=setup()
  const pass=await link()
  await call('join',pass)
  t.mock.method(globalThis,'fetch',async()=>Response.json({usage:{cost:0.000073},answers:{route:{choice:'direct'}}}))
  assert.equal((await (await call('ask',pass,{message:'hello',meaning:defaults[1].meaning,current:'question'})).json()).remaining,4999927)
})
test('flat shape and record pools validate writes and project only matching rows',async()=>{
  const rows=[{secret:true}]
  const adapter=publicationAdapter({offers:defaults,origin,lookup:async()=>JSON.stringify(rows.at(-1)),read:async()=>rows,write:async row=>rows.push(row.values)})
  const directory=origin+'/'+await signature('requirements:records')+'/'
  const {env}=setup()
  const listing=await worker.fetch(new Request(directory),env,{})
  const names=(await listing.text()).trim().split('\n')
  assert.equal(names.length,3)
  const first=await worker.fetch(new Request(origin+'/'+names[0]),{...env,CONTENT:{get:async()=>null}},{})
  assert.equal(await signature(await first.text()),names[0])
  const path=origin+'/'+await signature(defaults[1].meaning)+'/'
  const contract=await signature(JSON.stringify(defaults[1]))
  const post=async body=>adapter(new Request(path+await signature(body),{method:'PUT',
    headers:{'If-Match':'"'+contract+'"'},body}))
  assert.equal((await post('{}')).status,400)
  const body=JSON.stringify({question:'When?'})
  assert.equal((await post(body)).status,201)
  const name=(await (await adapter(new Request(path))).text()).trim()
  assert.equal(name,await signature(body))
  assert.equal(await (await adapter(new Request(origin+'/'+name))).text(),body)
})

test('existing database pilot exposes a read-only projection by flat signature',async()=>{
  const {DatabaseSync}=await import('node:sqlite')
  const db=new DatabaseSync(':memory:')
  try {
    db.exec("CREATE TABLE tickets (subject TEXT, private_note TEXT); INSERT INTO tickets VALUES ('Where is the meetup?', 'internal')")
    // Map one existing column. Only projected bytes enter the lookup.
    const resources=new Map()
    const adapter=publicationAdapter({
      offers:[defaults[1]],
      read:async()=>{
        const rows=db.prepare('SELECT subject AS question FROM tickets').all()
        for (const row of rows) {
          const bytes=JSON.stringify(row)
          resources.set(await signature(bytes),bytes)
        }
        return rows
      },
      lookup:async sig=>resources.get(sig)
    })
    const pool=origin+'/'+await signature('community:question')+'/'
    const sig=(await (await adapter(new Request(pool))).text()).trim()
    const body=await (await adapter(new Request(origin+'/'+sig))).text()
    assert.equal(await signature(body),sig)
    assert.deepEqual(JSON.parse(body),{question:'Where is the meetup?'})
    assert.equal((await adapter(new Request(pool+sig,{method:'PUT'}))).status,405)
    assert.equal(db.prepare('SELECT private_note FROM tickets').get().private_note,'internal')
  } finally {db.close()}
})

test('private host root requires the same room and a joined guest',async()=>{
  const {call,link,env}=setup()
  const pass=await link(),other=await link()
  const {shapes}=await (await call('join',pass)).json()
  const meaning=defaults[1].meaning
  await call('join',other)
  const {posts}=await (await call('post',pass,{meaning,contract:shapes[meaning],values:{question:'Private'},id:crypto.randomUUID()})).json()
  const sig=posts[0].sig
  const get=token=>worker.fetch(new Request(origin+'/'+sig,{headers:{authorization:'Session '+token+' '+device}}),env,{})
  assert.equal((await get(other)).status,404)
  assert.equal(await signature(await (await get(pass)).text()),sig)
  assert.equal((await (await call('read',other)).json()).posts.length,0)
})
test('provider proxy enforces a shared room limit and accepts only declared actions',async t=>{
  const {env,call,link}=setup()
  const pass=await link(2), second='b'.repeat(64)
  env.SESSION_CREDIT=15000
  await call('join',pass);await call('join',pass,{device:second})
  let calls=0
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    calls++
    assert.equal(url,'https://openrouter.ai/api/v1/decisions')
    assert.equal(opts.headers.Authorization,'Bearer fake')
    return Response.json({answers:{a0:{choice:'match'}},usage:{cost:.005}})
  })
  const question={purpose:'discover',message:'questions',meanings:[defaults[1].meaning]}
  assert.equal((await call('ask',pass,{...question,model:'unknown'})).status,403)
  assert.equal((await call('ask',pass,{...question,meanings:['other:app']})).status,403)
  const decision=await (await call('ask',pass,question)).json()
  assert.equal(decision.answer,'[0]')
  assert.equal(decision.remaining,10000)
  assert.equal((await call('ask',pass,{...question,device:second})).status,429)
  assert.equal(calls,1)
})
test('a template is the shape without the name, and the host matches trait words against it',async()=>{
  const {contracts}=await import('./session-contract.js')
  const {catalog,template,traits,fits}=contracts()
  const [intro,question,topic]=catalog(defaults)
  const [renamed]=catalog([{format:1,meaning:'club:member',description:'Join the club',fields:{interests:{text:true},name:{text:true}}}])
  assert.deepEqual(template(intro),template(renamed))
  assert.notDeepEqual(template(intro),template(topic))
  assert.equal(fits(template(intro),['name']),false)
  assert.equal(fits(template(intro),['interests','name','town']),true)
  assert.deepEqual(traits(['name','Not A Word']),[])
  assert.deepEqual(traits('name'),[])

  const {env,call,link}=setup()
  env.SESSION_OFFERS=JSON.stringify([...defaults,{format:1,meaning:'club:member',description:'Join the club',fields:{name:{text:true},interests:{text:true}}}])
  const pass=await link()
  const joined=await (await call('join',pass,{traits:['question']})).json()
  assert.equal(joined.templates['club:member'],joined.templates['meeting:introduction'])
  assert.equal(joined.templates['club:member'],await signature(JSON.stringify(template(intro))))
  assert.notEqual(joined.shapes['club:member'],joined.shapes['meeting:introduction'])
  assert.deepEqual(joined.eligible,['community:question'])
  const matched=async words=>(await (await call('match',pass,{traits:words})).json()).eligible
  assert.deepEqual(await matched([]),[])
  assert.deepEqual(await matched(['name','interests']),['meeting:introduction','club:member'])
  assert.deepEqual(await matched(['name','interests','question','topic','details']),joined.offers.map(n=>n.meaning))
  assert.deepEqual(await matched(['NAME','interests']),[])
  assert.equal((await call('match',await link(),{traits:['name']})).status,403)

  // Records posted under either name carry the one template signature.
  const values={name:'Ada',interests:'Engines'}
  for(const meaning of ['meeting:introduction','club:member'])
    assert.equal((await call('post',pass,{meaning,contract:joined.shapes[meaning],values,id:crypto.randomUUID()})).status,200)
  const {posts}=await (await call('read',pass)).json()
  assert.deepEqual(posts.map(p=>p.template),[joined.templates['club:member'],joined.templates['club:member']])
  assert.equal(question.meaning,'community:question')
})
test('a published description names its template signature beside the name',async()=>{
  const {contracts}=await import('./session-contract.js')
  const {catalog,template}=contracts()
  const offers=[defaults[0],{format:1,meaning:'club:member',description:'Join the club',fields:{name:{text:true},interests:{text:true}}}]
  const adapter=publicationAdapter({offers,read:async()=>[]})
  const listing=await (await adapter(new Request(origin+'/'+await signature('requirements:records')+'/'))).text()
  const rows=await Promise.all(listing.trim().split('\n').map(async sig=>JSON.parse(await (await adapter(new Request(origin+'/'+sig))).text())))
  assert.equal(rows[0].template,rows[1].template)
  assert.equal(rows[0].template,await signature(JSON.stringify(template(catalog(offers)[0]))))
  assert.notEqual(rows[0].need.meaning,rows[1].need.meaning)
})
test('a meeting with no imports hosts the example templates, two of them one template under two names',async()=>{
  const {meetingCatalog}=await import('./meeting-catalog.js')
  const {contracts,examples}=await import('./session-contract.js')
  const {template}=contracts()
  const {offers,metadata}=meetingCatalog()
  assert.deepEqual(offers.map(n=>n.meaning),[...defaults,...examples].map(n=>n.meaning))
  const shape=meaning=>signature(JSON.stringify(template(offers.find(n=>n.meaning===meaning))))
  assert.equal(await shape('guestbook:entry'),await shape('club:welcome'))
  assert.notEqual(await shape('guestbook:entry'),await shape('palette:swatch'))
  assert.deepEqual(metadata,{})
  const {env,call,link}=setup()
  env.SESSION_OFFERS=JSON.stringify(offers)
  const pass=await link()
  const joined=await (await call('join',pass)).json()
  assert.deepEqual(joined.authoring['event:rsvp'].order,['name','attending','guests'])
  assert.deepEqual((await (await call('match',pass,{traits:['name','message']})).json()).eligible,['guestbook:entry','club:welcome'])
  const rsvp={meaning:'event:rsvp',contract:joined.shapes['event:rsvp'],id:crypto.randomUUID()}
  assert.equal((await call('post',pass,{...rsvp,values:{name:'Ada',attending:'Perhaps',guests:2}})).status,409)
  assert.equal((await call('post',pass,{...rsvp,values:{name:'Ada',attending:'Yes',guests:2}})).status,200)
})
test('two people open a chat between themselves: one shares a template under a name, the other adopts it, both post into one pool',async()=>{
  const {call,link}=setup()
  const pass=await link(3),ada={device:'a'.repeat(64)},bob={device:'b'.repeat(64)}
  await call('join',pass,ada);await call('join',pass,bob)
  const need={format:1,meaning:'ada:bob',description:'Ada and Bob',fields:{message:{text:true}}},tags=['chat']
  assert.equal((await call('share',pass,{...ada,need:{...need,meaning:'Not A Name'}})).status,400)
  assert.equal((await call('share',pass,{...ada,need:{...need,meaning:'community:question'}})).status,409)
  assert.equal((await call('share',await link(),{...ada,need,tags})).status,403)
  // Untagged, a template has no meaning. Its tags are pools of their own holding its signature.
  assert.equal((await call('share',pass,{...ada,need})).status,422)
  const shared=await (await call('share',pass,{...ada,need,tags})).json()
  assert.deepEqual(shared.tags.chat,[shared.templates['ada:bob']])
  // The same template under another name wears the same tags without being told again.
  const again=await (await call('share',pass,{...bob,need:{...need,meaning:'bob:ada'}})).json()
  assert.deepEqual(again.tags.chat,[shared.templates['ada:bob']])
  assert.ok(shared.offers.some(n=>n.meaning==='ada:bob'))
  assert.equal((await call('share',pass,{...bob,need,tags})).status,409)
  // Bob adopts it by matching: the host now lists it beside its own.
  const found=await (await call('match',pass,{...bob,traits:['message']})).json()
  assert.deepEqual(found.eligible,['ada:bob','bob:ada'])
  assert.equal(found.templates['ada:bob'],shared.templates['ada:bob'])
  const say=(who,message)=>call('post',pass,{...who,meaning:'ada:bob',contract:found.shapes['ada:bob'],values:{message},id:crypto.randomUUID()})
  // A chat is not rationed like records: more than ten messages go through.
  for(let i=0;i<12;i++)assert.equal((await say(i%2?bob:ada,'Message '+i)).status,200)
  // A message carries its conversation identifier. A record that is not a message cannot.
  const tag='c'.repeat(64)
  assert.equal((await call('post',pass,{...ada,meaning:'ada:bob',contract:found.shapes['ada:bob'],conversation:'nope',values:{message:'x'},id:crypto.randomUUID()})).status,400)
  assert.equal((await call('post',pass,{...ada,meaning:'meeting:topic',contract:found.shapes['meeting:topic'],conversation:tag,values:{topic:'T',details:'D'},id:crypto.randomUUID()})).status,400)
  const tagged=await (await call('post',pass,{...ada,meaning:'ada:bob',contract:found.shapes['ada:bob'],conversation:tag,conversations:[tag],values:{message:'Tagged'},id:crypto.randomUUID()})).json()
  assert.equal(tagged.posts[0].conversation,tag)
  // Only a request that names the identifier is handed its messages.
  assert.equal((await (await call('read',pass,{...bob,conversations:[tag]})).json()).posts[0].values.message,'Tagged')
  assert.equal((await (await call('read',pass,{...bob,conversations:['d'.repeat(64)]})).json()).posts.length,12)
  const {posts}=await (await call('read',pass,ada)).json()
  assert.equal(posts.length,12)
  assert.deepEqual([...new Set(posts.map(p=>p.author))].sort(),[1,2])
  assert.ok(posts.every(p=>p.meaning==='ada:bob'&&p.template===shared.templates['ada:bob']))
  // A late guest finds the shared template on joining, and records stay rationed.
  const late=await (await call('join',pass,{device:'c'.repeat(64)})).json()
  assert.ok(late.offers.some(n=>n.meaning==='ada:bob'))
  const topic=i=>call('post',pass,{...ada,meaning:'meeting:topic',contract:late.shapes['meeting:topic'],values:{topic:'T'+i,details:'D'},id:crypto.randomUUID()})
  for(let i=0;i<10;i++)assert.equal((await topic(i)).status,200)
  assert.equal((await topic(10)).status,429)
  for(const meaning of ['ada:one','ada:two'])assert.equal((await call('share',pass,{...ada,need:{...need,meaning},tags})).status,200)
  assert.equal((await call('share',pass,{...ada,need:{...need,meaning:'ada:three'},tags})).status,429)
})
