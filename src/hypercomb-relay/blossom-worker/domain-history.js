// `secp256k1.js` is the one subpath both noble 1.x (this package's lock) and
// 2.x (the monorepo root) export; 2.x also refuses hex, so schnorr gets bytes.
import {schnorr} from '@noble/curves/secp256k1.js'
const hex=bytes=>Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('')
export const hexBytes=value=>Uint8Array.from(value.match(/../g)??[],pair=>parseInt(pair,16))
export const verifySig=(sig,id,pubkey)=>schnorr.verify(hexBytes(sig),hexBytes(id),hexBytes(pubkey))
const hash=async value=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value))))
const key=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value)
export const maxMarkers=32

// Each rotation binds a new primary key to one domain, position and predecessor.
// Both signers approve the same statement, with their own event pubkeys.
export function rotationEvent(domain,index,previous,next,created_at){
  return {kind:20002,created_at,tags:[['domain',domain],['position',String(index)],['previous',previous],['next',next]],
    content:'Rotate the Hypercomb domain signing key.'}
}
export async function rotationId(pubkey,event){
  return hash([0,pubkey,event.created_at,event.kind,event.tags,event.content])
}
// Owner-side authoring. Each signer retains its own private key.
export async function prepareRotation(domain,rows,currentSigner,nextSigner){
  const current=await validateHistory(domain,rows)
  const pubkey=await nextSigner.getPublicKey()
  const index=rows.length,previous=current.heads.at(-1),created_at=Math.floor(Date.now()/1000)
  if(index>=maxMarkers||!key(pubkey)||rows.some(r=>r.pubkey===pubkey)||await currentSigner.getPublicKey()!==current.pubkey)
    throw Error('Choose the current signer and a fresh next key.')
  const event=rotationEvent(domain,index,previous,pubkey,created_at)
  const oldSig=(await currentSigner.signEvent(structuredClone(event))).sig
  const newSig=(await nextSigner.signEvent(structuredClone(event))).sig
  const row={domain,index,pubkey,previous,created_at,oldSig,newSig}
  await validateHistory(domain,[...rows,row])
  return row
}
export async function validateHistory(domain,rows){
  if(!Array.isArray(rows)||!rows.length||rows.length>maxMarkers)throw Error('Invalid history length')
  let previous
  const seen=new Set(),heads=[]
  for(const [i,row] of rows.entries()){
    if(row.domain!==domain||row.index!==i||!key(row.pubkey)||seen.has(row.pubkey))throw Error('Invalid key marker')
    if(i===0){
      if(Object.keys(row).sort().join()!=='domain,index,pubkey')throw Error('Invalid initial key')
    }else{
      if(row.previous!==previous||!Number.isSafeInteger(row.created_at)||row.created_at<0||
        Object.keys(row).sort().join()!=='created_at,domain,index,newSig,oldSig,previous,pubkey')throw Error('Broken history')
      const event=rotationEvent(domain,i,previous,row.pubkey,row.created_at)
      for(const [pubkey,sig] of [[rows[i-1].pubkey,row.oldSig],[row.pubkey,row.newSig]]){
        if(typeof sig!=='string'||!/^[0-9a-f]{128}$/.test(sig)||!verifySig(sig,await rotationId(pubkey,event),pubkey))throw Error('Invalid key rotation')
      }
    }
    seen.add(row.pubkey)
    previous=await hash([domain,i,row.pubkey,previous??null,row.created_at??null,row.oldSig??null,row.newSig??null])
    heads.push(previous)
  }
  return {pubkey:rows.at(-1).pubkey,heads}
}

// Optional Worker binding. Only the configured domain owner seeds marker 0000.
// Later markers can only be appended with both signatures, never overwritten.
export async function keyMarker(request,env,domain,scope,index){
  const json=(data,status=200)=>new Response(request.method==='HEAD'?null:JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}})
  let first
  try{first=JSON.parse(env.DOMAIN_PUBLIC_KEYS)[domain]}catch{return json({},503)}
  if(!key(first))return json({},404)
  const bucket=env.DOMAIN_ROTATIONS
  if(!bucket)return json({},503)
  if(request.method==='GET'||request.method==='HEAD'){
    if(!index)return json({domain,index:0,pubkey:first})
    const obj=await bucket?.get(scope+'/'+String(index).padStart(4,'0'))
    return obj?json(await obj.json()):json({},404)
  }
  if(request.method!=='PUT'||!bucket||index===0||index>=maxMarkers)return json({},405)
  if(!/^\d+$/.test(request.headers.get('content-length')||'')||Number(request.headers.get('content-length'))>2048)return json({},413)
  const rows=[{domain,index:0,pubkey:first}]
  for(let i=1;i<index;i++){
    const prior=await bucket.get(scope+'/'+String(i).padStart(4,'0'))
    if(!prior)return json({},409)
    rows.push(await prior.json())
  }
  try{
    rows.push(await request.json())
    await validateHistory(domain,rows)
  }catch{return json({},403)}
  const result=await bucket.put(scope+'/'+String(index).padStart(4,'0'),JSON.stringify(rows.at(-1)),{onlyIf:{etagDoesNotMatch:'*'}})
  return result?json({index},201):json({},409)
}
