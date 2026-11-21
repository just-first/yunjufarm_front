import { currentMonth, isInSeason } from './season.js'
import { SET_TAGS, produceKind } from './tags.js'

// 상추봇 "맞춤 상품 추천": 질문 5개에 버튼으로 답하면 상품마다 점수를 매겨 상위 상품을 보여줍니다.
// AI를 부르지 않아 키 없이 동작하고 비용이 들지 않으며, 같은 답에는 항상 같은 결과가 나옵니다.
// 상품이 늘어나도 kind·tags·season·price만 채워져 있으면 그대로 점수가 매겨집니다.
// 후보는 판매 중인 DB 상품뿐입니다. /api/products 응답을 fromSellerProduct로 바꿔 넘깁니다.

export const RECOMMEND_START = '맞춤 상품 추천'

// value는 점수 계산용 키, label은 버튼과 말풍선에 보이는 글자입니다.
export const QUESTIONS = [
  {
    id: 'who',
    text: '누구를 위한 상품인가요?',
    options: [
      { value: 'family', label: '우리 가족' },
      { value: 'gift', label: '선물용' },
      { value: 'business', label: '가게·카페용' },
    ],
  },
  {
    id: 'kind',
    text: '어떤 종류가 좋으세요?',
    options: [
      { value: 'veg', label: '채소' },
      { value: 'fruit', label: '과일' },
      { value: 'grain', label: '쌀·잡곡' },
      { value: 'nut', label: '견과류' },
      { value: 'drink', label: '음료·즙' },
      { value: 'any', label: '상관없어요' },
    ],
  },
  {
    id: 'use',
    text: '어떻게 드실 건가요?',
    options: [
      { value: 'cook', label: '요리·반찬' },
      { value: 'fresh', label: '쌈·샐러드' },
      { value: 'snack', label: '간식·디저트' },
      { value: 'drink', label: '음료로' },
    ],
  },
  {
    id: 'budget',
    text: '예산은 어느 정도인가요?',
    options: [
      { value: 'low', label: '1만원 이하' },
      { value: 'mid', label: '1~3만원' },
      { value: 'high', label: '3만원 이상' },
      { value: 'any', label: '상관없어요' },
    ],
  },
  {
    id: 'season',
    text: '지금 제철인 상품이 좋으세요?',
    options: [
      { value: 'only', label: '제철만' },
      { value: 'any', label: '상관없어요' },
    ],
  },
]

// 먹는 방법 답마다 맞는 태그. 태그 이름은 src/data/tags.js 목록과 같아야 합니다.
export const USE_TAGS = {
  cook: ['반찬용', '나물용', '찜·조림용', '국·찌개용', '볶음·구이용', '장아찌용', '김장용', '양념용', '밥용', '잡곡밥용', '죽·떡용', '구이용'],
  fresh: ['쌈채소', '샐러드'],
  snack: ['간식', '후식'],
  drink: ['농축액', '과일즙', '과일청', '에이드', '스무디', '차', '주스용', '청·잼용'],
}
const GIFT_TAGS = ['선물용', ...SET_TAGS]

const BUDGET = {
  low: (price) => price <= 10000,
  mid: (price) => price > 10000 && price <= 30000,
  high: (price) => price > 30000,
}

const has = (product, tag) => product.tags?.includes(tag) ?? false

/**
 * /api/products가 돌려주는 생산자 상품(products 행 + facts + copy)을 추천용 모양으로 바꿉니다.
 * 링크는 상품 상세(/products/{slug})입니다. 품절이면 null입니다.
 * facts.season은 생산자가 '9월 ~ 11월'처럼 적었을 때만 제철로 셉니다.
 */
export function fromSellerProduct(row) {
  if (row.status !== 'active' || row.stock <= 0) return null
  // 생산자 센터에서 AI가 붙이고 생산자가 확인한 태그(product_copy.tags)
  const tags = [...(row.copy?.tags ?? [])]
  // 윤주 1.9kg 농축액은 태그를 빼먹어도 업소용으로 봅니다.
  if (row.unit === '1.9kg' && !tags.includes('대용량')) tags.push('대용량')
  return {
    id: `seller-${row.id}`,
    name: row.name,
    price: row.price,
    unit: row.unit,
    season: row.facts?.season ?? '',
    // 종류는 태그가 아니라 분류·원물·이름으로 정합니다. (가공식품은 음료·즙, 농산물은 과일·채소·쌀·잡곡·견과류)
    kind: row.category === 'base' ? 'drink' : produceKind({ produce: row.produce_item, name: row.name, kind: row.facts?.extra?.kind }),
    gift: row.category === 'set' || tags.some((t) => GIFT_TAGS.includes(t)),
    tags,
    href: `/products/${row.slug}`,
  }
}

function score(product, answers, month) {
  let total = 0
  const bulk = has(product, '대용량') || has(product, '카페용')

  if (answers.who === 'gift') total += product.gift ? 4 : bulk ? -4 : 0
  if (answers.who === 'business') total += bulk ? 4 : 0
  // 1.9kg 농축액은 집에서 쓰기엔 양이 많습니다.
  if (answers.who === 'family') total += bulk ? -3 : has(product, '가정용') ? 2 : 1

  total += 2 * (USE_TAGS[answers.use] ?? []).filter((tag) => has(product, tag)).length
  // 과일·견과류는 태그가 없어도 간식으로 먹고, 쌀·잡곡은 밥(요리)으로 먹습니다.
  if (answers.use === 'snack' && (product.kind === 'fruit' || product.kind === 'nut')) total += 2
  if (answers.use === 'cook' && product.kind === 'grain') total += 2

  const fits = BUDGET[answers.budget]
  if (fits) total += fits(product.price) ? 2 : -3

  const inSeason = isInSeason(product, month)
  if (answers.season === 'only') total += inSeason ? 2 : -6
  // 상관없다고 해도 점수가 같으면 제철 상품을 먼저 보여줍니다.
  else if (inSeason) total += 0.5

  return total
}

/**
 * 답(answers: { who, kind, use, budget, season })에 맞는 상품을 점수 높은 순으로 count개 돌려줍니다.
 * 조건에 맞는 상품이 하나도 없으면 고른 종류 안에서 가장 가까운 상품을 주고 exact를 false로 둡니다.
 */
export function recommend(answers, { month = currentMonth(), count = 3, products = [] } = {}) {
  // 종류는 고객이 분명히 고른 것이라 점수와 상관없이 다른 종류는 빼고 봅니다.
  const ranked = products
    .filter((product) => answers.kind === 'any' || product.kind === answers.kind)
    .map((product) => ({ product, score: score(product, answers, month) }))
    .sort((a, b) => b.score - a.score || a.product.price - b.product.price)
  const matched = ranked.filter((r) => r.score > 0)
  const exact = matched.length > 0
  return { products: (exact ? matched : ranked).slice(0, count).map((r) => r.product), exact }
}
