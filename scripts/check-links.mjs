// Run after the web build and again against the signed Android package.
import {readFileSync, readdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {strict as assert} from 'node:assert'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'

const apk=process.argv[2] && resolve(process.argv[2])
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const read=file=>readFileSync(file,'utf8')
const origin=read('src/lib/publicOrigin.ts').match(/packaged\s*\?\s*'(https:\/\/[^']+)'/)?.[1]
assert.ok(origin && new URL(origin).origin===origin,'Confira publicOrigin')
const host=new URL(origin).hostname
assert.ok(read('android/Painel.java').includes('"'+host+'".equals(uri.getAuthority())'),'Atualize o domínio permitido pelo Android')
assert.ok(read('supabase/functions/order-copy/index.ts').includes("'"+origin+"'"),'Confira o domínio das comandas')
const extract=path=>execFileSync('unzip',['-p',apk,path],{maxBuffer:32*1024*1024})
const js=apk ? extract('assets/assets/*.js').toString() :
  readdirSync('dist/assets').filter(f=>f.endsWith('.js')).map(f=>read('dist/assets/'+f)).join('\n')
assert.ok(js.includes(origin),'Endereço público ausente no pacote')
if(apk){
  assert.ok(extract('classes.dex').includes(host),'Domínio ausente no Android')
  assert.equal(extract('assets/painel/index.html').toString(),read('dist/painel/index.html'))
}
for(const route of ['cardapio','painel']){
  const path='/'+route+'/'
  assert.equal(JSON.parse(read('dist/'+route+'.webmanifest')).start_url,path)
  assert.equal(read('dist'+path+'index.html'),read('dist/index.html'))
  assert.ok(js.includes(path),'Rota ausente '+path)
}
for(const param of ['?table=','?track=']) assert.ok(js.includes(param),'Link ausente '+param)
console.log('Links do cardápio, painel, mesas e acompanhamento conferidos em '+origin)
