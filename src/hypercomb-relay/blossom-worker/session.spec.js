import test from 'node:test'
import assert from 'node:assert/strict'
import worker from './worker.js'
import { invite } from './session.js'
import { publicationAdapter,signature } from './publication-adapter.js'
import { contracts, defaults } from './session-contract.js'
import { schnorr } from '@noble/curves/secp256k1.js'
import { hexBytes } from './domain-history.js'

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
  const call=async(action,pass,extra={},settings=env)=>worker.fetch(new Request(origin+'/session',{method:'POST',
    headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({action,pass,device,...extra})}),settings,{})
  return {env,call,link:async(seats=1,ms=60000)=>(await invite(origin,env.SESSION_SECRET,Date.now()+ms,seats)).split('#')[1]}
}
test('mobile entrance, valid passes only, expiry, last seat race and reload',async()=>{
  const {env,call,link}=setup()
  const page=await worker.fetch(new Request(origin+'/?session'),env,{})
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
  const asked=[]
  t.mock.method(globalThis,'fetch',async(url,init)=>{asked.push(init.redirect);return Response.json({usage:{cost:0.000073},answers:{route:{choice:'direct'}}})})
  assert.equal((await (await call('ask',pass,{message:'hello',meaning:defaults[1].meaning,current:'question'})).json()).remaining,4999927)
  // The worker platform refuses a request that asks for redirect 'error'.
  assert.deepEqual(asked,['manual'])
})
const recipe={format:1,meaning:'recipe:card',description:'Share a recipe',fields:{title:{text:true},ingredients:{text:true},steps:{text:true}}}
const spoken='Banana bread. '+'Mash three bananas, stir in flour, sugar and eggs, then bake it for an hour. '.repeat(20)
test('everything said at once fills the whole form; a model that is turned away hands over to the other, and only the run call is billed',async t=>{
  const {env,call,link}=setup()
  env.SESSION_OFFERS=JSON.stringify([recipe])
  const pass=await link()
  await call('join',pass)
  const asked=[],logged=[],waits=[]
  t.mock.method(console,'warn',(...words)=>logged.push(words.join(' ')))
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    const body=JSON.parse(init.body);asked.push(body.model);waits.push(init.signal)
    if(url.endsWith('/decisions'))return Response.json({usage:{cost:0.00002},answers:{route:{choice:'extract'}}})
    if(asked.length===2)return Response.json({error:{code:404,message:'No endpoints found'}},{status:404})
    return Response.json({usage:{cost:0.0001},choices:[{message:{content:JSON.stringify({title:'Banana bread',ingredients:['3 bananas','flour'],steps:'Mash, mix, bake.',extra:'no'})}}]})
  })
  const reply=await call('ask',pass,{message:spoken,meaning:'recipe:card',current:'ingredients'})
  const {answer,remaining}=await reply.json()
  assert.equal(reply.status,200)
  assert.deepEqual(JSON.parse(answer),{title:'Banana bread',ingredients:'3 bananas, flour',steps:'Mash, mix, bake.'})
  assert.deepEqual(asked,['typesafe/jev-1.14','google/gemma-3-27b-it','mistralai/mistral-small-3.2-24b-instruct'])
  assert.equal(remaining,5000000-20-100,'the call that was turned away costs nothing')
  assert.ok(waits[1]!==waits[0]&&waits[1]===waits[2],'both models share one deadline')
  assert.equal(logged.length,1)
  assert.match(logged[0],/chat\/completions google\/gemma-3-27b-it 404 No endpoints found/)
  assert.ok(!logged[0].includes('fake')&&!logged[0].includes('Mash'),'neither the key nor the words')
  assert.equal((await call('ask',pass,{message:'x'.repeat(4001),meaning:'recipe:card',current:'title'})).status,400)
})
test('a record of several fields holds a whole recipe; one text field alone stays a short message',async t=>{
  const {env,call,link}=setup()
  env.SESSION_OFFERS=JSON.stringify([recipe,defaults[1]])
  const pass=await link()
  await call('join',pass)
  const steps='Bake at 350 for an hour. '.repeat(160).trim(),room=[]
  assert.ok(steps.length>3900&&steps.length<=4000)
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    if(url.endsWith('/decisions'))return Response.json({usage:{cost:0},answers:{route:{choice:'extract'}}})
    const {messages,max_tokens}=JSON.parse(init.body);room.push(messages[0].content.match(/at most (\d+) characters/)[1],max_tokens)
    return Response.json({usage:{cost:0},choices:[{message:{content:JSON.stringify({title:'Bread',steps,question:steps})}}]})
  })
  const ask=async(need,current)=>JSON.parse((await (await call('ask',pass,{message:steps,meaning:need.meaning,current})).json()).answer)
  assert.deepEqual(await ask(recipe,'steps'),{title:'Bread',steps})
  assert.deepEqual(await ask(defaults[1],'question'),{})
  assert.deepEqual(room,['4000',4096,'500',4096])
  const post=async(need,values)=>(await call('post',pass,{id:crypto.randomUUID(),meaning:need.meaning,contract:await signature(JSON.stringify(contracts().catalog([need])[0])),values})).status
  // Two full boxes in an alphabet of two bytes a letter still fit one post.
  assert.equal(await post(recipe,{title:'Хлеб',ingredients:'м'.repeat(4000),steps:'ш'.repeat(4000)}),200)
  assert.equal(await post(recipe,{title:'Bread',ingredients:'flour',steps:'x'.repeat(4001)}),409)
  assert.equal(await post(recipe,{title:'х'.repeat(4000),ingredients:'х'.repeat(4000),steps:'х'.repeat(4000)}),413)
  assert.equal(await post(defaults[1],{question:'x'.repeat(500)}),200)
  assert.equal(await post(defaults[1],{question:'x'.repeat(501)}),409)
})
test('a provider that fails while running keeps its hold and is not asked twice',async t=>{
  const {call,link}=setup()
  const pass=await link()
  await call('join',pass)
  let calls=0
  t.mock.method(console,'warn',()=>{})
  t.mock.method(globalThis,'fetch',async url=>{calls++;return url.endsWith('/decisions')?Response.json({usage:{cost:0},answers:{route:{choice:'extract'}}}):new Response('',{status:500})})
  const reply=await call('ask',pass,{message:'hello',meaning:defaults[1].meaning,current:'question'})
  assert.equal(reply.status,502)
  assert.equal((await reply.json()).remaining,5000000-110000)
  assert.equal(calls,2)
})
test('a provider that redirects gives no answer',async t=>{
  const {call,link}=setup()
  const pass=await link()
  await call('join',pass)
  t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:302,headers:{location:'https://elsewhere.example/'}}))
  const reply=await call('ask',pass,{message:'hello',meaning:defaults[1].meaning,current:'question'})
  assert.equal(reply.status,502)
  assert.equal((await reply.json()).answer,'')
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
test('turning people on opens the conversation among exactly them; a modifier gives another; any of it copies into a conversation of your own',async()=>{
  const {call,link}=setup()
  const pass=await link(4),ada={device:'a'.repeat(64)},bob={device:'b'.repeat(64)},cy={device:'c'.repeat(64)}
  for(const who of [ada,bob,cy])await call('join',pass,who)
  assert.equal((await call('among',pass,{...ada,people:[]})).status,400)
  assert.equal((await call('among',pass,{...ada,people:[9]})).status,400)
  const first=await (await call('among',pass,{...ada,people:[2]})).json()
  assert.match(first.circle.id,/^[a-f0-9]{64}$/)
  assert.deepEqual(first.circle.people,[1,2])
  // Bob turning Ada on reaches the same conversation; three people, or a modifier, reach others.
  assert.equal((await (await call('among',pass,{...bob,people:[1]})).json()).circle.id,first.circle.id)
  const three=await (await call('among',pass,{...ada,people:[2,3]})).json()
  const plans=await (await call('among',pass,{...ada,people:[2],modifier:'plans'})).json()
  assert.equal(new Set([first.circle.id,three.circle.id,plans.circle.id]).size,3)
  const meaning=first.circle.meaning
  assert.ok(first.offers.some(n=>n.meaning===meaning)&&first.tags.chat.includes(first.templates[meaning]))
  const say=(who,conversation,message)=>call('post',pass,{...who,meaning,contract:first.shapes[meaning],conversation,values:{message},id:crypto.randomUUID()})
  assert.equal((await say(ada,first.circle.id,'Just us')).status,200)
  assert.equal((await say(bob,first.circle.id,'Yes')).status,200)
  assert.equal((await say(ada,three.circle.id,'All three')).status,200)
  assert.equal((await say(ada,plans.circle.id,'Saturday?')).status,200)
  // Cy is handed only what Cy is in, cannot post into the pair, and cannot read it by naming it.
  assert.equal((await say(cy,first.circle.id,'Me too')).status,403)
  const seen=async(who,extra={})=>(await (await call('read',pass,{...who,...extra})).json()).posts.map(p=>p.values.message)
  assert.deepEqual(await seen(cy),['All three'])
  assert.deepEqual(await seen(cy,{conversations:[first.circle.id]}),['All three'])
  assert.deepEqual(await seen(bob),['Saturday?','All three','Yes','Just us'])
  assert.deepEqual((await (await call('read',pass,bob)).json()).circles.map(c=>c.people.join()+c.modifier).sort(),['1,2','1,2,3','1,2plans'])
  // Ada copies the pair's conversation into one of her own, found only by its identifier.
  const own='e'.repeat(64)
  assert.equal((await call('copy',pass,{...cy,from:first.circle.id,to:own,meaning})).status,200)
  assert.deepEqual(await seen(cy,{conversations:[own]}),['All three'])
  assert.equal((await call('copy',pass,{...ada,from:first.circle.id,to:three.circle.id,meaning})).status,409)
  for(let i=0;i<2;i++)assert.equal((await call('copy',pass,{...ada,from:first.circle.id,to:own,meaning})).status,200)
  const kept=(await (await call('read',pass,{...cy,conversations:[own]})).json()).posts.filter(p=>p.conversation===own)
  assert.deepEqual(kept.map(p=>p.values.message),['Yes','Just us'])
  assert.deepEqual(kept.map(p=>p.author),[2,1])
})

test('the invitation door hands a pass only to a key that hosts meetings on the zone',async()=>{
  const {env,call}=setup()
  const hex=bytes=>Buffer.from(bytes).toString('hex')
  const host=schnorr.utils.randomSecretKey?.()??schnorr.utils.randomPrivateKey(),stranger=schnorr.utils.randomSecretKey?.()??schnorr.utils.randomPrivateKey()
  env.SESSION_HOSTS=JSON.stringify([hex(schnorr.getPublicKey(host))])
  const door=origin+'/session/invite'
  const wanted={seats:3,hours:2}
  let asked=0
  const signed=async(key,url=door,method='POST',body=wanted)=>{
    // Each request is its own: the nonce tag keeps two made in one second apart.
    const event={pubkey:hex(schnorr.getPublicKey(key)),created_at:Math.floor(Date.now()/1000),kind:27235,
      tags:[['u',url],['method',method],['payload',await signature(JSON.stringify(body))],['nonce',String(++asked)]],content:''}
    event.id=await signature(JSON.stringify([0,event.pubkey,event.created_at,event.kind,event.tags,event.content]))
    event.sig=hex(schnorr.sign(hexBytes(event.id),key))
    return 'Nostr '+btoa(JSON.stringify(event))
  }
  const ask=async(authorization,body=wanted)=>worker.fetch(new Request(door,{method:'POST',
    headers:{'Content-Type':'application/json',...(authorization?{authorization}:{})},body:JSON.stringify(body)}),env,{})
  const page=await worker.fetch(new Request(door),env,{})
  assert.equal(page.status,200)
  assert.match(await page.text(),/Invite people/)
  // A hive asks from its own origin: the browser's question first is answered yes, and it opens nothing.
  const first=await worker.fetch(new Request(door,{method:'OPTIONS',headers:{origin:'https://hive.example','access-control-request-method':'POST','access-control-request-headers':'authorization,content-type'}}),env,{})
  assert.equal(first.status,204)
  assert.equal(first.headers.get('access-control-allow-origin'),'*')
  assert.match(first.headers.get('access-control-allow-headers'),/Authorization/)
  assert.equal(first.headers.get('access-control-allow-credentials'),null)
  assert.equal((await ask()).status,401)
  assert.equal((await ask(await signed(stranger))).status,403)
  assert.equal((await ask(await signed(host,origin+'/session'))).status,401)
  for(const bad of [{seats:51,hours:2},{seats:3,hours:25}])assert.equal((await ask(await signed(host,door,'POST',bad),bad)).status,400)
  // The signature names what is asked for: other numbers under it are refused.
  assert.equal((await ask(await signed(host),{seats:50,hours:24})).status,401)
  const once=await signed(host)
  const made=await (await ask(once)).json()
  // One signed request makes one invitation, however its id is spelled.
  assert.equal((await ask(once)).status,409)
  const shouted=JSON.parse(atob(once.slice(6)));shouted.id=shouted.id.toUpperCase()
  assert.notEqual((await ask('Nostr '+btoa(JSON.stringify(shouted)))).status,200)
  assert.equal(made.seats,3)
  assert.ok(made.link.startsWith(origin+'/session#')&&made.qr.startsWith('<svg'))
  assert.ok(Math.abs(made.expires-Date.now()-7200000)<5000)
  // The pass it made opens a real meeting, for as many places as it says.
  const pass=made.link.split('#')[1]
  assert.equal((await call('join',pass)).status,200)
  // Another origin has no door, and a host with no secret answers that meetings are not set up.
  assert.notEqual((await worker.fetch(new Request('https://other.example/session/invite'),env,{})).status,200)
  assert.equal((await worker.fetch(new Request(door,{method:'POST',headers:{authorization:await signed(host)},body:'{}'}),{...env,SESSION_SECRET:''},{})).status,503)
})

test('an invitation opens the app at the root, and the root alone does not',async()=>{
  const {env,call,link}=setup()
  const get=(path,method='GET',settings=env)=>worker.fetch(new Request(origin+path,{method,redirect:'manual'}),settings,{})
  // The link keeps its address; opening it lands on the root. No fragment is
  // named, so the browser carries the pass over and the host never sees it.
  for(const method of ['GET','HEAD']){
    const sent=await get('/session',method)
    assert.equal(sent.status,302)
    assert.equal(sent.headers.get('location'),'/?session')
    assert.equal(sent.headers.get('cache-control'),'no-store')
  }
  const app=await get('/?session')
  assert.equal(app.status,200)
  assert.match(app.headers.get('cache-control'),/no-store/)
  assert.match(app.headers.get('content-security-policy'),/default-src 'none'/)
  assert.match(await app.text(),/Community session/)
  const head=await get('/?session','HEAD')
  assert.equal(head.status,200)
  assert.equal(await head.text(),'')
  // The community page keeps the bare root, and the public directory its address.
  assert.doesNotMatch(await (await get('/')).text(),/Community session/)
  assert.equal((await get('/session?explore')).status,200)
  // The pass is spent where it always was.
  assert.equal((await call('join',await link())).status,200)
  // A host that opens no meetings has neither.
  const closed={...env,SESSION_ORIGIN:'https://elsewhere.example'}
  assert.notEqual((await get('/session','GET',closed)).headers.get('location'),'/?session')
  assert.doesNotMatch(await (await get('/?session','GET',closed)).text(),/Community session/)
})

test('a standing invitation is listed by the host, opens a fresh room each day, and ends when unlisted',async()=>{
  const {env,call}=setup()
  const year=365*86400000
  const link=await invite(origin,env.SESSION_SECRET,Date.now()+year,2)
  const pass=link.split('#')[1],id=pass.split('.')[0]
  // A pass that outlives a day and is on no list opens nothing.
  const refused=await call('join',pass)
  assert.equal(refused.status,403)
  assert.match((await refused.json()).error,/switched off/)
  env.SESSION_STANDING=JSON.stringify([{id,turns:10}])
  const other='b'.repeat(64),third='c'.repeat(64)
  assert.equal((await call('join',pass)).status,200)
  assert.equal((await call('join',pass,{device:other})).status,200)
  assert.notEqual((await call('join',pass,{device:third})).status,200)
  // The next day the same pass opens a new room: the places start again.
  const now=Date.now
  try{
    Date.now=()=>now()+86400000
    assert.equal((await call('join',pass,{device:third})).status,200)
  }finally{Date.now=now}
  // A settings value that is not a list keeps nothing standing.
  for(const broken of ['{','"x"','[null]'])assert.equal((await call('join',pass,{},{...env,SESSION_STANDING:broken})).status,403)
  // Taken off the list, it is switched off; an ordinary pass is untouched.
  env.SESSION_STANDING='[]'
  assert.equal((await call('join',pass)).status,403)
  const short=(await invite(origin,env.SESSION_SECRET,Date.now()+3600000,1)).split('#')[1]
  assert.equal((await call('join',short)).status,200)
})

test('every session page runs when a bundler has wrapped its functions in __name()',async()=>{
  // A bundler that keeps function names turns `const f=x=>x` into
  // `const f=__name(x=>x,'f')`, and a page that writes a function out as text
  // carries that call along. Each page must therefore define __name itself.
  const {inviteDoorPage}=await import('./session-invite-page.js')
  const html=await inviteDoorPage().text()
  const script=html.match(/<script nonce="[^"]+">([\s\S]*)<\/script>/)[1]
  const plain='const $=id=>document.getElementById(id)'
  assert.ok(script.includes(plain))
  const bundled=script.replace(plain,()=>"const $=__name(id=>document.getElementById(id),'$')")
  const form={},copy={}
  const document={querySelector:()=>form,getElementById:()=>copy}
  new Function('document','window','location','navigator',bundled)(document,{},{origin:'https://example.test'},{})
  assert.equal(typeof form.onsubmit,'function')
  assert.equal(typeof copy.onclick,'function')
})
