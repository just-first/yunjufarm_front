import 'server-only'
import { RECIPE_MODEL_ID, writeRecipe } from '@/lib/ai/recipeWriter.js'
import { db, must } from '@/lib/db/supabase.js'
import { findSellerProduct } from './sellerProducts.js'

// 상품 상세의 레시피. public.recipes (0012)
//
// 레시피는 상품이 아니라 원물(products.produce_item, 예: 배) 기준으로 저장해, 같은 원물 상품이 늘면 함께 보입니다.
// 원물이 없는 상품(가공식품 등)은 상품 이름을 원물 자리에 씁니다.
//
// 처음 여는 요리는 AI가 쓰고 바로 저장합니다(source = 'ai'). 다음부터는 저장된 레시피를 그대로 보여 줍니다.
// 관리자가 고친 레시피(source = 'admin')가 있으면 그것을 먼저 씁니다.

const COLUMNS = 'id, produce_item, title, summary, cook_minutes, difficulty, ingredients, steps, image_url, source, source_note'
const MAX_TITLES = 8

export const recipeKeyOf = (product) => product.produce_item || product.name

/** 상세 페이지에 보여 줄 요리 이름: 상품 소개의 '이렇게 드세요' + 같은 원물로 이미 저장된 레시피 */
export async function recipeTitlesFor(product) {
  const saved = must(
    await db().from('recipes').select('title').eq('produce_item', recipeKeyOf(product)).eq('published', true).limit(MAX_TITLES),
  )
  return [...new Set([...(product.copy?.dishes ?? []), ...saved.map((r) => r.title)])].slice(0, MAX_TITLES)
}

async function findRecipe(key, title) {
  const rows = must(
    await db()
      .from('recipes')
      .select(COLUMNS)
      .eq('produce_item', key)
      .eq('title', title)
      .eq('published', true)
      // 관리자가 손본 레시피가 AI 레시피보다 먼저
      .order('source', { ascending: true })
      .order('created_at', { ascending: true })
      .limit(1),
  )
  return rows[0] ?? null
}

// 같은 레시피를 여러 사람이 동시에 열어도 AI는 한 번만 부릅니다. (서버 한 대 기준)
const pending = new Map()

/**
 * @param {string} slug 상품 주소의 slug
 * @param {string} title 요리 이름
 * @returns {Promise<{error: string, status: number} | {recipe: object}>}
 */
export async function getRecipe(slug, title) {
  const product = await findSellerProduct(String(slug ?? ''), { publicOnly: true })
  if (!product) return { error: '상품을 찾을 수 없습니다.', status: 404 }

  const key = recipeKeyOf(product)
  const name = String(title ?? '').trim()
  const saved = await findRecipe(key, name)
  if (saved) return { recipe: saved }

  // 아무 요리 이름으로나 AI를 부르지 못하게, 이 상품 소개에 있는 요리만 새로 씁니다.
  if (!(product.copy?.dishes ?? []).includes(name)) return { error: '이 상품의 레시피가 아니에요.', status: 400 }

  const job = `${key}|${name}`
  if (!pending.has(job)) {
    pending.set(
      job,
      (async () => {
        const draft = await writeRecipe({
          title: name,
          product: {
            name: product.name,
            category: product.category,
            units: product.options.map((o) => o.label).join(' / ') || product.unit,
            produce: key,
          },
        })
        const row = { produce_item: key, title: name, ...draft, source: 'ai', source_note: `AI(${RECIPE_MODEL_ID}) 작성`, published: true }
        return must(await db().from('recipes').insert(row).select(COLUMNS).single())
      })().finally(() => pending.delete(job)),
    )
  }
  return { recipe: await pending.get(job) }
}
