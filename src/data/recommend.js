import { farmerNo } from '@/lib/db/ids.js'
import { getProductDetail } from './productDetails.js'
import { allProducts } from './products.js'
import { currentMonth, isInSeason } from './season.js'

// 상추봇 "맞춤 상품 추천": 질문 5개에 버튼으로 답하면 상품마다 점수를 매겨 상위 상품을 보여줍니다.
// AI를 부르지 않아 키 없이 동작하고 비용이 들지 않으며, 같은 답에는 항상 같은 결과가 나옵니다.
// 상품이 늘어나도 tags·season·price만 채워져 있으면 그대로 점수가 매겨집니다.
// 생산자 센터(/seller)에서 올린 상품은 fromSellerProduct로 같은 모양으로 바꿔 함께 넣습니다.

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

const USE_TAGS = {
  cook: ['찜용', '조림용', '요리용', '무침', '냉국', '장아찌'],
  fresh: ['쌈채소', '샐러드'],
  snack: ['간식', '디저트', '군고구마', '제철과일'],
  drink: ['에이드', '과일즙', '카페용', '과일 농축액'],
}

const BUDGET = {
  low: (price) => price <= 10000,
  mid: (price) => price > 10000 && price <= 30000,
  high: (price) => price > 30000,
}

const has = (product, tag) => product.tags?.includes(tag) ?? false

// 생산자 상품의 분류는 농산물·선물세트·가공식품뿐이라 채소·과일은 이름으로 가립니다.
// '감자'·'배추'가 과일로 잡히지 않게 뒤 글자를 봅니다.
const FRUIT_NAME = /배(?!추)|사과|딸기|복숭아|포도|귤|감(?!자)|자두|수박|참외|블루베리|키위|체리|메론|멜론|살구|매실/

/**
 * /api/products가 돌려주는 생산자 상품(products 행 + facts)을 추천용 모양으로 바꿉니다.
 * 상세 페이지가 아직 없어 링크(href)는 생산자 소개로 보냅니다. 품절이면 null입니다.
 * facts.season은 생산자가 '9월 ~ 11월'처럼 적었을 때만 제철로 셉니다.
 */
export function fromSellerProduct(row) {
  if (row.status !== 'active') return null
  const no = farmerNo(row.farmer_id)
  const tags = []
  if (row.category === 'set') tags.push('선물세트')
  if (row.category !== 'base' && FRUIT_NAME.test(row.name)) tags.push('제철과일')
  if (row.unit === '1.9kg') tags.push('대용량')
  return {
    id: `seller-${row.id}`,
    name: row.name,
    price: row.price,
    unit: row.unit,
    season: row.facts?.season ?? '',
    category: row.category === 'base' ? '가공품' : undefined,
    tags,
    href: no ? `/people/${no}` : '/products',
  }
}

function kindOf(product) {
  if (product.category === '가공품') return 'drink'
  if (has(product, '제철과일')) return 'fruit'
  return 'veg'
}

function score(product, answers, month) {
  let total = 0
  const bulk = has(product, '대용량') || has(product, '카페용')

  if (answers.who === 'gift') total += has(product, '선물세트') ? 4 : bulk ? -4 : 0
  if (answers.who === 'business') total += bulk ? 4 : 0
  // 1.9kg 농축액은 집에서 쓰기엔 양이 많습니다.
  if (answers.who === 'family') total += bulk ? -3 : 1

  total += 2 * (USE_TAGS[answers.use] ?? []).filter((tag) => has(product, tag)).length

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
export function recommend(answers, { month = currentMonth(), count = 3, products = allProducts } = {}) {
  // 품절은 살 수 없으니 빼고, 종류는 고객이 분명히 고른 것이라 점수와 상관없이 다른 종류는 빼고 봅니다.
  // (생산자 상품은 fromSellerProduct가 판매 중인 것만 넘깁니다)
  const ranked = products
    .filter((product) => getProductDetail(product.id).stock !== 0)
    .filter((product) => answers.kind === 'any' || kindOf(product) === answers.kind)
    .map((product) => ({ product, score: score(product, answers, month) }))
    .sort((a, b) => b.score - a.score || a.product.price - b.product.price)
  const matched = ranked.filter((r) => r.score > 0)
  const exact = matched.length > 0
  return { products: (exact ? matched : ranked).slice(0, count).map((r) => r.product), exact }
}
