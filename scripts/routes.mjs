import {mkdir, copyFile} from 'node:fs/promises'
for (const route of ['cardapio', 'painel', 'admin', 'login', 'gestao']) {
  await mkdir('dist/' + route, {recursive: true})
  await copyFile('dist/index.html', 'dist/' + route + '/index.html')
}

// Cache only the versioned application shell, never API calls or order data.
import {readFile,writeFile,readdir} from 'node:fs/promises'
import {createHash} from 'node:crypto'
const files=['/painel/','/access.js','/painel.webmanifest','/icon-180.png','/icon-192.png','/icon-512.png',
  ...(await readdir('dist/assets')).filter(name=>/\.(css|js)$/.test(name)).map(name=>'/assets/'+name)]
const source=await readFile('public/sw.js','utf8')
const version=createHash('sha256').update(source+JSON.stringify(files)+await readFile('dist/access.js','utf8')).digest('hex').slice(0,16)
await writeFile('dist/sw.js',source.replace('/*BUILD*/[]',JSON.stringify(files)).replace('/*VERSION*/"dev"',JSON.stringify(version)))
await import('./check-links.mjs')
