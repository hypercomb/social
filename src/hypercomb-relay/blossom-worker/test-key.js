import {execFile} from 'node:child_process'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {mkdir,readFile,writeFile,rename,unlink,stat} from 'node:fs/promises'

// Windows DPAPI binds the encrypted file to the host's user account.
function crypt(bytes,protect){
  const script=`$ErrorActionPreference='Stop'
    Add-Type -AssemblyName System.Security
    $inputBytes=[Convert]::FromBase64String([Console]::In.ReadToEnd())
    $result=[System.Security.Cryptography.ProtectedData]::${protect?'Protect':'Unprotect'}($inputBytes,$null,[System.Security.Cryptography.DataProtectionScope]::CurrentUser)
    [Console]::Out.Write([Convert]::ToBase64String($result))`
  return new Promise((resolve,reject)=>{
    const failed=()=>reject(Error('Windows key storage unavailable'))
    const child=execFile(join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),
      ['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,timeout:12000},
      (err,out)=>err||!out.trim()?failed():resolve(Buffer.from(out.trim(),'base64')))
    child.stdin.on('error',failed)
    child.stdin.end(bytes.toString('base64'))
  })
}
export function testKeyStore(directory){
  if(process.platform!=='win32'||!process.env.LOCALAPPDATA)return null
  const dir=directory||join(process.env.LOCALAPPDATA,'Hypercomb','MeetingHost')
  const file=join(dir,'test-key.dpapi')
  return {
    async exists(){return stat(file).then(s=>s.isFile(),()=>false)},
    async read(){return (await crypt(await readFile(file),false)).toString()},
    async save(key){
      const encrypted=await crypt(Buffer.from(key),true)
      await mkdir(dir,{recursive:true})
      const temp=join(dir,randomUUID()+'.tmp')
      await writeFile(temp,encrypted,{flag:'wx',mode:0o600})
      try{await rename(temp,file)}catch(err){await unlink(temp);throw err}
    },
    async forget(){await unlink(file)}
  }
}
