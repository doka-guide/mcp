import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildIndex, search } from '../src/search.js'

const index = buildIndex([
  { path: '/js/array-foreach/', section: 'js', title: '`.forEach()` (array-foreach)', description: 'Обходит массив.' },
  { path: '/js/set-foreach/', section: 'js', title: '`.forEach()` (set-foreach)', description: 'Обходит коллекцию.' },
  {
    path: '/js/closures/',
    section: 'js',
    title: 'Области видимости',
    description: 'Не все переменные одинаково доступны.',
    headings: ['Глобальная область видимости', 'Замыкание'],
  },
  { path: '/js/modules/', section: 'js', title: 'Модули', description: 'Как устроен JavaScript в больших проектах.' },
  { path: '/recipes/center/', section: 'recipes', title: 'Центрирование блока', description: 'Восемь способов.' },
  { path: '/html/article/', section: 'html', title: '`<article>`', description: 'Тег для статьи.' },
  { path: '/html/p/', section: 'html', title: '`<p>`', description: 'Тег для абзаца.' },
])

function paths(query, options) {
  return search(index, query, options).map(({ item }) => item.path)
}

test('находит материал по подзаголовку, когда слова нет в заголовке', () => {
  assert.equal(paths('замыкания')[0], '/js/closures/')
})

test('название языка в запросе не перебивает тему', () => {
  assert.equal(paths('что такое замыкания в JavaScript')[0], '/js/closures/')
})

test('находит короткий тег по словам «тег p»', () => {
  assert.equal(paths('тег p')[0], '/html/p/')
})

test('точное название находит обе статьи с одинаковым заголовком', () => {
  assert.deepEqual(paths('forEach').sort(), ['/js/array-foreach/', '/js/set-foreach/'])
})

test('слова нет в Доке — ищет похожие по началу', () => {
  assert.deepEqual(paths('центрировать'), ['/recipes/center/'])
})

test('не выходит за пределы раздела', () => {
  assert.deepEqual(paths('forEach', { section: 'html' }), [])
})
