// Подменяет сеть в процессе сервера: подключается через `node --import`.
// Раздел css при первом запросе падает, остальные отвечают всегда.
const SITE = 'https://doka.guide'
const pages = {
  '/css/index.json': { '`gap`': { path: '/css/gap/', summary: ['Отступы между элементами.'] } },
  '/js/index.json': {
    '`fetch()`': { path: '/js/fetch/', summary: ['Отправляет запрос.'] },
    '`parseInt()`': { path: '/js/parseint/', summary: ['Разбирает число.'] },
  },
  '/html/index.json': {},
  '/a11y/index.json': {},
  '/tools/index.json': {},
  '/recipes/index.json': {},
  '/llms-full.txt': `- [\`gap\`](${SITE}/css/gap/index.md): Отступы.\n- [\`fetch()\`](${SITE}/js/fetch/index.md): Запрос.`,
  '/js/fetch/index.md': '# `fetch()`',
}
let cssRequests = 0

globalThis.fetch = async (url) => {
  const path = String(url).replace(SITE, '')
  if (path === '/css/index.json' && cssRequests++ === 0) {
    return new Response('', { status: 502 })
  }
  const page = pages[path]
  if (page === undefined) {
    return new Response('', { status: 404 })
  }
  return new Response(typeof page === 'string' ? page : JSON.stringify(page))
}
