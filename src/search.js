// Поиск по индексам разделов Доки. Ищем по заголовку, описанию, подзаголовкам
// и тексту «Кратко». Вес слова считаем по редкости (idf): частые слова вроде
// «блок» или «элемент» есть почти везде и ранжировать не помогают.

const STOP_WORDS = new Set([
  'как', 'что', 'чем', 'для', 'при', 'это', 'или', 'все', 'его', 'если', 'там',
  'надо', 'нужно', 'сделать', 'работает', 'можно', 'есть', 'бывает', 'такое',
  'почему', 'между', 'the', 'how', 'why', 'and', 'for', 'prototype',
])

// Язык в запросе — подсказка о разделе, а не слово для поиска: «замыкания
// в JavaScript» не должны находить всё, где упомянут JavaScript
const SECTION_WORDS = new Map([
  ['css', 'css'],
  ['html', 'html'],
  ['js', 'js'],
  ['javascript', 'js'],
])
const SECTION_BOOST = 1.2

// Подзаголовок называет тему точнее, чем текст: «Схлопывание отступов»
// живёт внутри статьи про margin
const FIELD_WEIGHTS = { title: 3, description: 2, headings: 1.5, summary: 1 }

// Совпадение по началу слова слабее точного
const PREFIX_WEIGHT = 0.5
const MIN_PREFIX = 4

const ENDINGS = [
  /(ивши|ывши|вшись|вши|ив|ыв)$/,
  /(иями|ями|ами|иях|ях|ах|ием|ией|иям|ого|его|ому|ему|ыми|ими|ая|яя|ое|ее|ые|ие|ый|ий|ой|ей|ую|юю|ых|их|ым|им|ом|ем|ам|ям|ов|ев|ию|ия|ью)$/,
  /(ировать|ировал|ирует|ируют|ать|ять|ить|еть|уть|ует|уют|ает|ают|яет|яют|ит|ят|ал|ял|ил|ла|ло|ли)$/,
  /[аеиоуыьэюяй]$/,
]
const MIN_STEM = 4

export function normalize(text) {
  return (text || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

// Срезаем одно русское окончание: «замыкания» и «замыкание» дают одну основу.
// Латиницу не трогаем: `border` и `borders` — разные вещи.
function stem(word) {
  if (!/^[а-я]+$/.test(word)) {
    return word
  }
  for (const ending of ENDINGS) {
    const base = word.replace(ending, '')
    if (base !== word && base.length >= MIN_STEM) {
      return base
    }
  }
  return word
}

// Короткие русские слова — предлоги, а короткие латинские — теги: `p`, `br`, `ul`
function isMeaningful(word) {
  return !STOP_WORDS.has(word) && (word.length > 2 || /^[a-z]/.test(word))
}

export function tokenize(text) {
  return normalize(text).split(' ').filter(Boolean).filter(isMeaningful).map(stem)
}

export function buildIndex(items) {
  const documents = items.map((item) => {
    const slug = item.path.split('/').filter(Boolean).pop() || ''
    return {
      item,
      slug: normalize(slug),
      // к одинаковым заголовкам платформа дописывает слаг в скобках
      title: normalize(item.title.replace(` (${slug})`, '')),
      fields: {
        title: new Set([...tokenize(item.title), ...tokenize(slug.replace(/-/g, ' '))]),
        description: new Set(tokenize(item.description)),
        headings: new Set(tokenize((item.headings || []).join(' '))),
        summary: new Set(tokenize(item.summary)),
      },
    }
  })

  const frequency = new Map()
  for (const { fields } of documents) {
    for (const token of new Set(Object.values(fields).flatMap((field) => [...field]))) {
      frequency.set(token, (frequency.get(token) || 0) + 1)
    }
  }

  return { documents, frequency, total: documents.length }
}

// Слова нет в Доке ни в одной форме — берём похожие по началу: так
// «центрировать» находит «центрирование», а «флексбокс» — «флекс-контейнер»
function expand(token, frequency) {
  if (frequency.has(token)) {
    return [{ token, weight: 1 }]
  }
  for (let length = token.length - 1; length >= MIN_PREFIX; length--) {
    const prefix = token.slice(0, length)
    const similar = [...frequency.keys()].filter((candidate) => candidate.startsWith(prefix))
    if (similar.length) {
      return similar.map((candidate) => ({ token: candidate, weight: PREFIX_WEIGHT }))
    }
  }
  return []
}

export function search(index, rawQuery, { section, limit = 8 } = {}) {
  const query = normalize(rawQuery)
  const { documents, frequency, total } = index

  const allTokens = [...new Set(tokenize(rawQuery))]
  const topical = allTokens.filter((token) => !SECTION_WORDS.has(token))
  const queryTokens = topical.length ? topical : allTokens
  const hinted = new Set(allTokens.map((token) => SECTION_WORDS.get(token)).filter(Boolean))

  // слово, которое встречается в большинстве материалов, почти ничего не весит
  const rarity = (token) => Math.log(1 + total / (1 + frequency.get(token)))
  const terms = queryTokens.map((token) => expand(token, frequency))

  const tokenPoints = (fields, variants) => {
    let best = 0
    for (const { token, weight } of variants) {
      for (const [name, fieldWeight] of Object.entries(FIELD_WEIGHTS)) {
        if (fields[name].has(token)) {
          best = Math.max(best, rarity(token) * weight * fieldWeight)
          break
        }
      }
    }
    return best
  }

  const scored = []
  for (const document of documents) {
    if (section && document.item.section !== section) {
      continue
    }

    const points = terms.map((variants) => tokenPoints(document.fields, variants))
    const matched = points.filter(Boolean).length
    // чем больше слов запроса нашлось, тем выше материал
    let score = points.reduce((sum, value) => sum + value, 0) * (matched / (terms.length || 1))

    if (hinted.has(document.item.section)) {
      score *= SECTION_BOOST
    }

    // точное попадание в название перебивает любое накопленное совпадение
    if (document.slug === query || document.title === query) {
      score += 1000
    } else if (document.slug.replace(/\s+/g, '') === query.replace(/\s+/g, '')) {
      score += 500
    } else if (query.length > 3 && document.title.includes(query)) {
      score += 100
    }

    if (score > 0) {
      scored.push({ item: document.item, points: score })
    }
  }

  return scored.sort((a, b) => b.points - a.points).slice(0, limit)
}
