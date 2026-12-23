// The invitation door's page. It holds no secret: the host's own signer signs
// one request, and the worker answers with a pass only that key may ask for.
// The page script is this module's own function, written out as text. A bundler
// that keeps function names wraps each one in __name(), so the page defines it.
export function inviteDoorPage(){
  const nonce=crypto.randomUUID()
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Invite people · Hypercomb</title><style nonce="${nonce}">
*{box-sizing:border-box}body{margin:0;background:#fff;color:#192725;font:16px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
main{max-width:520px;margin:auto;padding:28px 20px}h1{font-size:24px;margin:0 0 6px;color:#11574f}
label{display:block;margin:18px 0 4px;font-weight:600}input{font:inherit;width:100%;padding:10px 12px;border:1px solid #cedbd7;border-radius:12px}
button{font:inherit;font-weight:600;margin-top:20px;min-height:46px;padding:0 22px;border:0;border-radius:23px;background:#11574f;color:#fff;cursor:pointer}
button:disabled{opacity:.5}button.plain{background:none;color:#11574f;padding:0;margin-top:8px}
#qr{display:block;width:100%;max-width:320px;margin:20px auto;padding:8px;background:#fff}
#link{overflow-wrap:anywhere;font-size:14px;color:#55645f}[hidden]{display:none}small{color:#63716e}
</style></head><body><main>
<h1>Invite people</h1>
<small>Each invitation opens one meeting on this domain. It is signed by the key that hosts it, and it ends on its own.</small>
<form><label for="seats">Places</label><input id="seats" type="number" min="1" max="50" value="12" required>
<label for="hours">Hours it stays open</label><input id="hours" type="number" min="1" max="24" value="2" required>
<button id="make">Create the invitation</button></form>
<p id="note" role="status"></p>
<section id="result" hidden><img id="qr" alt="Invitation code to scan"><p id="link"></p><button type="button" class="plain" id="copy">Copy the link</button></section>
</main><script nonce="${nonce}">const __name=fn=>fn;(${door.toString()})()</script></body></html>`,
  {headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer',
    'Content-Security-Policy':"default-src 'none'; img-src data:; script-src 'nonce-"+nonce+"'; style-src 'nonce-"+nonce+"'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}})
}

function door(){
  const $=id=>document.getElementById(id)
  let link=''
  document.querySelector('form').onsubmit=async event=>{
    event.preventDefault()
    const note=$('note')
    if(!window.nostr?.signEvent){note.textContent='This page needs the signer that holds this domain’s host key. Open it in the browser where that signer is installed.';return}
    $('make').disabled=true
    try{
      note.textContent='Approve the request in your signer.'
      const url=location.origin+'/session/invite'
      const body=JSON.stringify({seats:+$('seats').value,hours:+$('hours').value})
      const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(body)))
      const payload=[...digest].map(b=>b.toString(16).padStart(2,'0')).join('')
      const signed=await window.nostr.signEvent({kind:27235,created_at:Math.floor(Date.now()/1000),tags:[['u',url],['method','POST'],['payload',payload]],content:''})
      const reply=await fetch(url,{method:'POST',credentials:'omit',redirect:'error',
        headers:{'Content-Type':'application/json',Authorization:'Nostr '+btoa(JSON.stringify(signed))},
        body})
      if(!reply.ok)throw Error((await reply.text()).trim()||'The host refused the request.')
      const made=await reply.json()
      link=made.link
      $('qr').src='data:image/svg+xml,'+encodeURIComponent(made.qr)
      $('link').textContent=link
      $('result').hidden=false
      note.textContent=made.seats+(made.seats===1?' place':' places')+' · open until '+new Date(made.expires).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})+'.'
    }catch(error){note.textContent=error.message||'The request was not signed.'}
    finally{$('make').disabled=false}
  }
  $('copy').onclick=async()=>{
    try{await navigator.clipboard.writeText(link);$('note').textContent='Copied.'}catch{$('note').textContent='Select the link above to copy it.'}
  }
}
