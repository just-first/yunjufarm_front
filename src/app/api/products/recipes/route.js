import { handle } from '@/lib/api/handle.js'
import { takeQuota } from '@/lib/api/quota.js'
import { RECIPE_LIMITS, RECIPE_MODEL_ID, writeRecipe } from '@/lib/ai/recipeWriter.js'
import { MAX_RECIPES, recipeKeyOf, savedRecipesByKey, savedRecipesFor } from '@/lib/catalog/recipes.js'
import { requireProductOwner, requireSeller, requireSellerAccount } from '@/lib/catalog/sellerAuth.js'
import { findSellerProduct, toRows } from '@/lib/catalog/sellerProducts.js'

// 상품 등록 폼의 '이렇게 드세요' 요리마다 레시피를 채웁니다. 'AI로 채우기' 뒤에 화면이 바로 부르고,
// '레시피 추가'·'AI로 다시 쓰기'로 한 요리만 부르기도 합니다. 저장은 하지 않습니다. 생산자가 화면에서 확인·수정한 뒤
// 상품 저장(POST /api/products · PUT /api/products/{id})의 recipes로 함께 저장합니다.
// 같은 원물·요리로 이미 저장된 레시피가 있으면 AI(Claude Sonnet)를 부르지 않고 그것을 돌려줍니다(비용·한도 없음).
//
// POST /api/products/recipes
//   본문: POST /api/products/copy와 같은 상품 폼 + copy(produce_item으로 레시피 원물을 정함) + dishes: ['배숙', ...] (3개까지)
//         fresh: true면 저장된 레시피를 쓰지 않고 AI로 새로 씁니다 ('AI로 다시 쓰기')
//   응답: { key, recipes: [{ title, summary, cook_minutes, difficulty, ingredients: [{name, amount}], steps: [], source? }],
//           failed: [{ title, error }], model }  — source가 있으면 저장된 레시피를 불러온 것
//
// GET /api/products/recipes?product={uuid}
//   생산자 센터 '고치기'에서 이 상품 요리로 저장된 AI 레시피를 불러옵니다. 응답: { key, recipes: [...] }
// GET /api/products/recipes?produce={원물 키}
//   '저장된 레시피에서 고르기' 목록. 그 원물로 저장된 레시피(관리자·공공 포함)를 요리마다 하나씩. 응답: { key, recipes: [...] }
//
// 모두 판매자 로그인이 필요합니다. ?product=는 본인 상품만, POST의 farmerId는 본인 농가만 받습니다.

export const POST = handle(async (request) => {
  const login = await requireSeller()
  if (login.error) return login.error

  let body
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: '잘못된 요청 형식입니다.' }, { status: 400 })
  }

  const dishes = [...new Set((Array.isArray(body?.dishes) ? body.dishes : []).map((d) => String(d ?? '').trim().slice(0, RECIPE_LIMITS.title)))]
    .filter(Boolean)
    .slice(0, MAX_RECIPES)
  if (!dishes.length) return Response.json({ error: '‘이렇게 드세요’에 요리 이름을 먼저 적어 주세요.' }, { status: 400 })

  // 저장과 같은 검사를 거쳐 상품 행을 만듭니다. 판매 시작 검사는 저장 때 하므로 여기선 뺍니다.
  const gate = await requireSellerAccount(body?.farmerId)
  if (gate.error) return gate.error
  const rows = toRows({ ...body, publish: false, images: [] }, gate.account)
  if (rows.error) return Response.json({ error: rows.error }, { status: 400 })

  const product = {
    name: rows.product.name,
    category: rows.product.category,
    units: rows.options.map((o) => o.label).join(' / '),
    produce: recipeKeyOf(rows.product),
  }
  const saved = body?.fresh ? [] : await savedRecipesByKey(product.produce, dishes)
  const todo = dishes.filter((d) => !saved.some((r) => r.title === d))

  // 레시피 하나에 3원쯤 드는 Sonnet 호출이라 하나마다 한도를 셉니다. 한도 안의 것만 씁니다.
  const allowed = []
  let blocked = null
  for (const dish of todo) {
    blocked = await takeQuota(request, 'recipe')
    if (blocked) break
    allowed.push(dish)
  }
  if (!allowed.length && !saved.length) return Response.json({ error: blocked }, { status: 429 })

  const results = await Promise.allSettled(allowed.map((title) => writeRecipe({ title, product })))
  const recipes = [...saved]
  const failed = todo.filter((d) => !allowed.includes(d)).map((title) => ({ title, error: blocked }))
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') recipes.push({ title: allowed[i], ...r.value })
    else {
      console.error('[api/products/recipes] 생성 실패', allowed[i], r.reason)
      failed.push({ title: allowed[i], error: 'AI가 레시피를 쓰지 못했어요. 잠시 후 다시 눌러 주세요.' })
    }
  })
  if (!recipes.length) return Response.json({ error: failed[0].error, failed }, { status: 502 })
  return Response.json({ key: product.produce, recipes, failed, model: RECIPE_MODEL_ID })
})

export const GET = handle(async (request) => {
  const login = await requireSeller()
  if (login.error) return login.error

  const params = new URL(request.url).searchParams
  const produce = params.get('produce')?.trim().slice(0, 40)
  if (produce) return Response.json({ key: produce, recipes: await savedRecipesByKey(produce) })

  const id = params.get('product')
  if (!id) return Response.json({ error: 'product나 produce가 필요합니다.' }, { status: 400 })
  const owner = await requireProductOwner(id)
  if (owner.error) return owner.error
  const product = await findSellerProduct(id)
  if (!product) return Response.json({ error: '상품을 찾을 수 없습니다.' }, { status: 404 })
  return Response.json({ key: recipeKeyOf(product), recipes: await savedRecipesFor(product) })
})
