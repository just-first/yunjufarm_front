import 'server-only'
import { db, must } from '@/lib/db/supabase.js'
import { listStoreProducts } from './storefront.js'

// 상추봇 레시피 버튼용. "배로 뭐 해먹어?"처럼 물으면 판매 중인 상품으로 만들 수 있는 저장된 레시피를 골라 줍니다.
// 레시피는 원물(produce_item, 없으면 상품 이름) 기준으로 저장돼 있습니다. (recipes.js)
// AI를 부르지 않고 저장된 레시피만 씁니다. 버튼을 누르면 상품 상세와 같은 /api/recipes로 상세 레시피를 엽니다.
//
// recipes.js는 sellerProducts.js와 순환하지 않도록 storefront.js를 가져오지 않아서, 이 함수는 따로 둡니다.

const MAX_ITEMS = 8

const keyOf = (p) => p.produceItem || p.name
const squash = (s) => String(s ?? '').replace(/\s+/g, '')

/**
 * 질문에 나온 상품(원물·상품 이름)으로 만들 수 있는 레시피. 질문에 상품이 없으면 판매 중인 상품 전체에서 고릅니다.
 * @param {string} question 고객 질문
 * @returns {Promise<{matched: string[], items: Array<{slug: string, productName: string, title: string, summary: string | null, minutes: number | null, difficulty: string | null}>}>}
 */
export async function recipesForQuestion(question) {
  const q = squash(question)
  const onSale = (await listStoreProducts()).filter((p) => !p.soldOut)
  if (!onSale.length) return { matched: [], items: [] }

  // 원물(배)이나 상품 이름(성환 배)이 질문에 들어 있으면 그 상품만
  const hit = onSale.filter((p) => (p.produceItem && q.includes(squash(p.produceItem))) || q.includes(squash(p.name)))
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

  return { matched: hit.length ? [...new Set(hit.map((p) => p.name))] : [], items }
}
