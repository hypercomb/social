import test from 'node:test'
import assert from 'node:assert/strict'
import {schnorr} from '@noble/curves/secp256k1.js'
import {createHash,randomBytes} from 'node:crypto'
import {rotationId,prepareRotation,hexBytes} from './domain-history.js'
import {meetingProof} from './meeting-proof.js'
import worker from './worker.js'
const hash=s=>createHash('sha256').update(s).digest('hex')
const hex=b=>Buffer.from(b).toString('hex')
test('only the current domain signer can answer a fresh meeting challenge',async()=>{
  const domain='example.org',scope=hash(domain),origin='https://meeting.example'
  const old=randomBytes(32),next=randomBytes(32)
  const first=hex(schnorr.getPublicKey(old)),second=hex(schnorr.getPublicKey(next))
  const objects=new Map()
  const env={DOMAIN_PUBLIC_KEYS:JSON.stringify({[domain]:first}),DOMAIN_ROTATIONS:{
    get:k=>objects.has(k)?{json:async()=>JSON.parse(objects.get(k))}:null,
    put:(k,v)=>objects.has(k)?null:objects.set(k,v)
  }}
  const get=async(index,row)=>{
    const body=JSON.stringify(row)
    return worker.fetch(new Request('https://'+domain+'/'+scope+'/'+String(index).padStart(4,'0'),row?{method:'PUT',headers:{'Content-Length':String(body.length)},body}:{}),env,{})
  }
  const rows=[await (await get(0)).json()]
  const proof=meetingProof(async()=>rows)
  function sign(secret){
    const e=proof.issue('guest',domain,origin),pubkey=hex(schnorr.getPublicKey(secret))
    const id=hash(JSON.stringify([0,pubkey,e.created_at,e.kind,e.tags,e.content]))
    return {pubkey,id,sig:hex(schnorr.sign(hexBytes(id),secret))}
  }
  const signed=sign(old)
  assert.equal(await proof.verify('other',domain,signed),false)
  assert.equal(await proof.verify('guest',domain,signed),true)
  assert.equal(await proof.verify('guest',domain,signed),false)
  const signer=(secret,pubkey)=>({getPublicKey:async()=>pubkey,
    signEvent:async event=>({sig:hex(schnorr.sign(hexBytes(await rotationId(pubkey,event)),secret))})})
  const row=await prepareRotation(domain,rows,signer(old,first),signer(next,second))
  assert.equal((await get(1,{...row,oldSig:row.newSig})).status,403)
  assert.equal((await get(1,{...row,newSig:row.oldSig})).status,403)
  assert.equal((await get(1,row)).status,201)
  assert.equal((await get(1,row)).status,409)
  rows.push(await (await get(1)).json())
  assert.equal(await proof.verify('guest',domain,sign(old)),false)
  assert.equal(await proof.verify('guest',domain,sign(next)),true)
  assert.equal(proof.current(domain,first),false)
  rows.pop()
  assert.equal(await proof.verify('guest',domain,sign(old)),false)
})
