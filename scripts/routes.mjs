import {mkdir, copyFile} from 'node:fs/promises'
for (const route of ['cardapio', 'painel', 'admin', 'login', 'gestao']) {
  await mkdir('dist/' + route, {recursive: true})
  await copyFile('dist/index.html', 'dist/' + route + '/index.html')
}
