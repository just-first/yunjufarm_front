import 'server-only'
import { db, must } from '@/lib/db/supabase.js'
import { MARKET_ITEMS } from '@/data/marketItems.js'
import { listStoreProducts } from './storefront.js'

// 상추봇 레시피 버튼용. "배로 뭐 해먹어?"처럼 물으면 판매 중인 상품으로 만들 수 있는 저장된 레시피를 골라 줍니다.
// 레시피는 원물(produce_item, 없으면 상품 이름) 기준으로 저장돼 있습니다. (recipes.js)
// AI를 부르지 않고 저장된 레시피만 씁니다. 버튼을 누르면 상품 상세와 같은 /api/recipes로 상세 레시피를 엽니다.
//
// recipes.js는 sellerProducts.js와 순환하지 않도록 storefront.js를 가져오지 않아서, 이 함수는 따로 둡니다.

const MAX_ITEMS = 8

const keyOf = (p) => p.produceItem || p.name
const squash = (s) => String(s ?? '').replace(/\s+/g, '')

// 손님이 이름으로 물어볼 만한 재료. 이 중 하나를 콕 집어 물었는데 판매 중이 아니면, 다른 상품 레시피를 대신 보여 주지 않고
// "판매하지 않는다"고 답합니다. (예전엔 "사과 레시피"에 레몬에이드가 나왔음)
// 원물 목록(marketItems.js)에 수입 과일·자주 묻는 재료를 더했습니다.
const KNOWN_ITEMS = [
  ...MARKET_ITEMS.map((m) => m.produce),
  ...['레몬', '라임', '바나나', '오렌지', '자몽', '망고', '파인애플', '블루베리', '아보카도', '체리', '자두', '살구', '매실', '유자', '귤', '한라봉', '천혜향', '레드향', '무화과', '석류', '대추', '호두', '아몬드', '잣', '오디', '아로니아', '머스캣', '메론', '고추', '파', '호박', '단호박', '버섯', '표고버섯', '연근', '우엉', '도라지', '더덕', '콩나물', '숙주', '고사리'],
]
// 낱말 끝에 붙는 조사. "사과로", "배를", "감자랑" → 사과, 배, 감자
const JOSA = /(으로|이랑|하고|에서|로|을|를|이|가|은|는|랑|도|만|의|와|과)$/

// 질문에 나온 재료 이름. 한 글자 이름(배·무…)은 낱말이 딱 그 이름일 때만 칩니다. ("배송"·"무엇"이 걸리지 않게)
function itemsInQuestion(question, names) {
  const words = String(question ?? '')
    .split(/[\s,.?!~·/]+/)
    .filter(Boolean)
  const found = [...new Set(names)].filter((name) =>
    words.some((w) => w === name || w.replace(JOSA, '') === name || (name.length >= 2 && w.startsWith(name))),
  )
  // "배추"를 물었을 때 "배"가 같이 잡히지 않게, 다른 이름 안에 들어가는 짧은 이름은 뺍니다.
  return found.filter((name) => !found.some((other) => other !== name && other.includes(name)))
}

/**
 * 질문에 나온 상품(원물·상품 이름)으로 만들 수 있는 레시피. 질문에 상품이 없으면 판매 중인 상품 전체에서 고릅니다.
 * 판매하지 않는 재료를 콕 집어 물으면 레시피 없이 missing에 그 이름을 담아 돌려줍니다.
 * @param {string} question 고객 질문
 * @returns {Promise<{matched: string[], missing: string[], items: Array<{slug: string, productName: string, title: string, summary: string | null, minutes: number | null, difficulty: string | null}>, products?: Array<{id: string, name: string, unit: string, price: number, options: string[], image: string | null}>}>}
 */
export async function recipesForQuestion(question) {
  const q = squash(question)
  const onSale = (await listStoreProducts()).filter((p) => !p.soldOut)

  // 질문에 나온 재료(사과·배…). 판매 중인 상품의 원물 이름도 함께 봅니다.
  const asked = itemsInQuestion(question, [...KNOWN_ITEMS, ...onSale.map((p) => p.produceItem).filter(Boolean)])
  // 상품 이름(성환 배)이 그대로 들어 있거나, 물은 재료의 상품("레몬" → 유기농레몬즙)이면 그 상품만
  const hit = onSale.filter(
    (p) =>
      q.includes(squash(p.name)) ||
      asked.some((a) => p.produceItem === a || (a.length >= 2 && (squash(p.name).includes(a) || p.produceItem?.includes(a)))),
  )
  // 재료를 콕 집어 물었는데 그 상품이 없으면 다른 상품 레시피를 대신 보여 주지 않습니다.
  if (!hit.length && asked.length) return { matched: [], missing: asked, items: [] }
  if (!onSale.length) return { matched: [], missing: [], items: [] }
  const pool = hit.length ? hit : onSale

  // 원물마다 대표 상품 하나 (버튼을 눌렀을 때 레시피를 찾을 상품·'상품 보러 가기' 링크)
  const byKey = new Map()
  for (const p of pool) if (!byKey.has(keyOf(p))) byKey.set(keyOf(p), p)

  const rows = must(
    await db()
      .from('recipes')
      .select('produce_item, title, summary, cook_minutes, difficulty')
      .in('produce_item', [...byKey.keys()])
      .eq('published', true)
      .order('source', { ascending: true })
      .order('created_at', { ascending: true })
      .limit(100),
  )

  // 같은 원물·요리는 하나만. 여러 원물이 섞이면 원물마다 돌아가며 골라 한 상품만 몰리지 않게 합니다.
  const perKey = new Map()
  for (const r of rows) {
    const list = perKey.get(r.produce_item) ?? []
    if (!list.some((x) => x.title === r.title)) list.push(r)
    perKey.set(r.produce_item, list)
  }
  const items = []
  const lists = [...perKey.values()]
  for (let i = 0; items.length < MAX_ITEMS && lists.some((l) => i < l.length); i++) {
    for (const list of lists) {
      if (i >= list.length || items.length >= MAX_ITEMS) continue
      const r = list[i]
      const product = byKey.get(r.produce_item)
      items.push({
        slug: product.id,
        productName: product.name,
        title: r.title,
        summary: r.summary ?? null,
        minutes: r.cook_minutes ?? null,
        difficulty: r.difficulty ?? null,
      })
    }
  }

  // 답에 나온 요리의 재료 상품(중복 없이). 채팅창이 '재료 바로 담기' 버튼을 그립니다. (CartAddButton)
  // 담기에 필요한 값만 보냅니다: 판매 단위가 하나면 바로 담고, 여럿이면 상품 페이지에서 고르게 합니다.
  const products = [...new Set(items.map((i) => i.slug))].map((slug) => {
    const p = pool.find((x) => x.id === slug)
    return { id: p.id, name: p.name, unit: p.unit, price: p.price, options: p.options, image: p.image }
  })

  return { matched: hit.length ? [...new Set(hit.map((p) => p.name))] : [], missing: [], items, products }
}
