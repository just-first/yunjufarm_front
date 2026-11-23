import 'server-only'
import { RECIPE_LIMITS, RECIPE_MODEL_ID, cleanRecipe } from '@/lib/ai/recipeWriter.js'
import { db, must } from '@/lib/db/supabase.js'
import { findBannedWords } from './bannedWords.js'

// 상품 상세의 레시피. public.recipes (0012)
//
// 레시피는 상품이 아니라 원물(products.produce_item, 예: 배) 기준으로 저장해, 같은 원물 상품이 늘면 함께 보입니다.
// 원물이 없는 상품(가공식품 등)은 상품 이름을 원물 자리에 씁니다.
//
// AI 레시피는 생산자 센터에서 상품을 올릴 때 씁니다(/api/products/recipes). 생산자가 읽고 고친 것을 상품과 함께
// 저장합니다(source = 'ai'). 상품 상세는 저장된 레시피만 보여 주고, 손님이 누를 때 새로 쓰지 않습니다.
// 관리자가 고친 레시피(source = 'admin')가 있으면 그것을 먼저 씁니다.
// AI 레시피는 저장한 생산자(seller_id)가 있어, 생산자는 자기 레시피만 고치거나 지울 수 있습니다. (0026)
//
// 이 파일은 sellerProducts.js를 가져오지 않습니다. sellerProducts.js가 저장 때 이 파일을 쓰므로 순환을 피합니다.

const COLUMNS =
  'id, produce_item, title, summary, cook_minutes, difficulty, ingredients, steps, image_url, source, source_note, seller_id, created_at'
const MAX_TITLES = 8
// 한 상품에 저장하는 레시피 수. '이렇게 드세요'가 3개까지라 같게 둡니다.
export const MAX_RECIPES = 3

export const recipeKeyOf = (product) => product.produce_item || product.name

/**
 * 같은 원물로 저장된(손님에게 보이는) 레시피를 카드로 보여 줄 만큼만 읽습니다. (요리 이름·한 줄 요약·시간·난이도·사진)
 * 같은 요리가 여러 개면 관리자가 손본 것 → 먼저 저장된 것 하나만 남깁니다.
 */
export async function recipeCardsFor(product) {
  const saved = must(
    await db()
      .from('recipes')
      .select('title, summary, cook_minutes, difficulty, image_url, source, created_at')
      .eq('produce_item', recipeKeyOf(product))
      .eq('published', true)
      .order('created_at', { ascending: true })
      .limit(MAX_TITLES * 3),
  )
  const byTitle = new Map()
  for (const r of saved) {
    const kept = byTitle.get(r.title)
    if (!kept || (kept.source !== 'admin' && r.source === 'admin')) byTitle.set(r.title, r)
  }
  return [...byTitle.values()].slice(0, MAX_TITLES).map((r) => ({
    title: r.title,
    summary: r.summary || null,
    minutes: r.cook_minutes || null,
    difficulty: r.difficulty || null,
    image: r.image_url || null,
  }))
}

/**
 * 저장된 레시피 하나. 없으면 404 (AI로 새로 쓰지 않습니다)
 * @param {object} product findSellerProduct 결과 (손님에게 보이는 상품)
 * @param {string} title 요리 이름
 * @returns {Promise<{error: string, status: number} | {recipe: object}>}
 */
export async function getRecipe(product, title) {
  const base = () =>
    db()
      .from('recipes')
      .select(COLUMNS)
      .eq('produce_item', recipeKeyOf(product))
      .eq('title', String(title ?? '').trim())
      .eq('published', true)
      .order('created_at', { ascending: true })
      .limit(1)
  // 관리자가 손본 레시피 → 이 상품 생산자의 AI 레시피 → 먼저 저장된 AI 레시피.
  // 순위마다 따로 찾습니다. 한꺼번에 몇 개만 읽고 고르면 앞 순위 레시피가 읽은 범위 밖에 있을 수 있습니다.
  const tiers = await Promise.all([
    base().neq('source', 'ai'),
    product.seller_id ? base().eq('source', 'ai').eq('seller_id', product.seller_id) : { data: [], error: null },
    base().eq('source', 'ai'),
  ])
  const best = tiers.map(must).find((rows) => rows.length)?.[0]
  if (!best) return { error: '아직 레시피가 없어요.', status: 404 }
  const { seller_id: _seller, created_at: _created, ...recipe } = best
  return { recipe }
}

/** 생산자 센터 '고치기'에서 보여 줄, 이 상품의 요리로 저장된 AI 레시피 */
export async function savedRecipesFor(product) {
  const dishes = product.copy?.dishes ?? []
  if (!dishes.length) return []
  const rows = must(
    await db()
      .from('recipes')
      .select(COLUMNS)
      .eq('produce_item', recipeKeyOf(product))
      .eq('source', 'ai')
      .eq('seller_id', product.seller_id)
      .eq('published', true)
      .in('title', dishes)
      .order('created_at', { ascending: true }),
  )
  // 같은 요리가 둘 이상 남아 있으면(예전 방식으로 쓴 것) 최근 것 하나만
  return dishes
    .map((d) => rows.findLast((r) => r.title === d))
    .filter(Boolean)
    .map(({ seller_id: _seller, created_at: _created, ...r }) => r)
}

/**
 * 원물로 저장된(손님에게 보이는) 레시피를 요리마다 하나씩. 다른 상품을 올릴 때 같은 요리면 AI를 부르지 않고 이것을 씁니다.
 * 관리자·공공 레시피도 들어가고, 같은 요리가 여럿이면 상세 페이지(getRecipe)가 보여 주는 것과 같은 것을 고릅니다.
 * @param {string} key recipeKeyOf(상품)
 * @param {string[]} [titles] 이 요리만. 없으면 전부(최근 20가지)
 */
export async function savedRecipesByKey(key, titles) {
  if (!key || (titles && !titles.length)) return []
  let query = db()
    .from('recipes')
    .select(COLUMNS)
    .eq('produce_item', key)
    .eq('published', true)
    .order('source', { ascending: true })
    .order('created_at', { ascending: true })
    .limit(100)
  if (titles) query = query.in('title', titles)
  const rows = must(await query)
  const byTitle = new Map()
  for (const r of rows) if (!byTitle.has(r.title)) byTitle.set(r.title, r)
  return [...byTitle.values()]
    .slice(0, 20)
    .map(({ title, summary, cook_minutes, difficulty, ingredients, steps, image_url, source }) => ({
      title,
      summary,
      cook_minutes,
      difficulty,
      ingredients,
      steps,
      image_url,
      source,
    }))
}

const titleOf = (value) => String(value ?? '').trim().slice(0, RECIPE_LIMITS.title)

/**
 * 상품 저장 본문의 recipes·removedRecipes를 검사합니다. 둘 다 없으면 레시피는 건드리지 않습니다(null).
 * 생산자가 고친 글도 손님에게 그대로 보이므로 금지 표현을 다시 봅니다.
 *
 * 생산자가 직접 쓴 레시피도 같은 기준(길이·개수·금지 표현)으로 받습니다.
 * 레시피는 상품 소개의 '이렇게 드세요' 요리(dishes)에 있는 것만 저장합니다. 상품 페이지에서 누를 자리가 있는 요리만 받기 위해서입니다.
 *
 * @param {object} body 상품 저장 본문 { recipes: [{title, summary, cook_minutes, difficulty, ingredients, steps}], removedRecipes: [title] }
 * @param {{certification?: string | null}} facts 인증이 있으면 '무농약' 같은 말을 허용
 * @param {string[]} dishes 저장할 소개 문구의 요리 이름 (cleanCopy 결과)
 * @returns {Promise<{error: string} | {recipes: object[], removed: string[]} | null>}
 */
export async function reviewRecipes(body, facts, dishes = []) {
  if (!Array.isArray(body?.recipes) && !Array.isArray(body?.removedRecipes)) return null

  const recipes = []
  for (const raw of Array.isArray(body.recipes) ? body.recipes : []) {
    const title = titleOf(raw?.title)
    if (!title || !dishes.includes(title) || recipes.some((r) => r.title === title)) continue
    const recipe = { title, ...cleanRecipe(raw) }
    if (!recipe.steps.length) return { error: `‘${title}’ 레시피의 만드는 법을 한 줄 이상 적어 주세요.` }
    recipes.push(recipe)
  }
  if (recipes.length > MAX_RECIPES) return { error: `레시피는 ${MAX_RECIPES}개까지 넣을 수 있어요.` }

  for (const r of recipes) {
    const texts = { title: r.title, summary: r.summary ?? '', ingredients: r.ingredients.map((i) => `${i.name} ${i.amount}`), steps: r.steps }
    const banned = await findBannedWords(texts, facts)
    if (banned.length) {
      return { error: `‘${r.title}’ 레시피에 쓸 수 없는 표현이 있어요: ${[...new Set(banned.map((b) => b.text))].join(', ')}` }
    }
  }

  const removed = (Array.isArray(body.removedRecipes) ? body.removedRecipes : [])
    .map(titleOf)
    .filter((t) => t && !recipes.some((r) => r.title === t))
    .slice(0, 10)
  return { recipes, removed }
}

/**
 * DB 함수(save_seller_recipes·edit_seller_product)에 넘길 레시피 교체 내용. 바꿀 것이 없으면 null.
 * 원물·생산자·source는 DB 함수가 정합니다.
 * @param {{recipes: object[], removed: string[]}} reviewed reviewRecipes 결과
 */
export function recipePayload({ recipes, removed }) {
  const titles = [...recipes.map((r) => r.title), ...removed]
  if (!titles.length) return null
  const now = new Date().toISOString()
  const rows = recipes.map((r) => ({
    ...r,
    source_note: `AI(${RECIPE_MODEL_ID}) 작성 · 생산자 확인`,
    published: true,
    created_at: now,
    updated_at: now,
  }))
  return { titles, rows }
}

/**
 * 검사한 레시피를 저장합니다. 이 생산자가 저장한 같은 원물·요리의 AI 레시피는 지우고 새로 넣어, 다시 저장해도 겹치지 않습니다.
 * 다른 생산자의 레시피와 관리자 레시피(admin·public)는 건드리지 않습니다.
 * 지우기·넣기는 DB 함수 하나(한 트랜잭션)라, 넣기가 실패하면 지운 레시피도 되돌아갑니다. (0027)
 * @param {string} key recipeKeyOf(상품)
 * @param {{recipes: object[], removed: string[]}} reviewed reviewRecipes 결과
 * @param {string} sellerId 상품의 seller_id
 */
export async function saveRecipes(key, reviewed, sellerId) {
  if (!sellerId) throw new Error('레시피를 저장할 생산자가 없습니다.')
  const payload = recipePayload(reviewed)
  if (!payload) return
  must(await db().rpc('save_seller_recipes', { p_seller: sellerId, p_key: key, p_recipes: payload }))
}
