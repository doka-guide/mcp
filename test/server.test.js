import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

const file = (path) => fileURLToPath(new URL(path, import.meta.url))
let client

beforeEach(async () => {
  client = new Client({ name: 'test', version: '1.0.0' })
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ['--import', new URL('./helpers/fake-doka.js', import.meta.url).href, file('../src/index.js')],
    }),
  )
})

afterEach(() => client.close())

async function call(name, args) {
  const result = await client.callTool({ name, arguments: args })
  return result.content[0].text
}

test('пустая выдача предупреждает, что раздел не ответил', async () => {
  const answer = await call('search_doka', { query: 'gap' })
  assert.match(answer, /ничего не нашлось/)
  assert.match(answer, /Разделы не ответили.*css/)
})

test('упавший раздел запрашивает снова при следующем поиске', async () => {
  await call('search_doka', { query: 'gap' })
  const answer = await call('search_doka', { query: 'gap' })
  assert.match(answer, /css\/gap/)
  assert.doesNotMatch(answer, /не ответили/)
})

test('помечает в выдаче только заготовки', async () => {
  assert.match(await call('search_doka', { query: 'parseInt' }), /`parseInt\(\)` — JavaScript \(заготовка/)
  assert.doesNotMatch(await call('search_doka', { query: 'fetch' }), /заготовка/)
})

test('открывает материал по ссылке с якорем', async () => {
  assert.equal(await call('read_doka', { path: 'js/fetch#primer' }), '# `fetch()`')
})
