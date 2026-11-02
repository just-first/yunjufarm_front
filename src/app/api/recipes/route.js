import { handle } from '@/lib/api/handle.js'
import { createRateLimiter } from '@/lib/api/rateLimit.js'
import { getRecipe } from '@/lib/catalog/recipes.js'

// GET /api/recipes?product={slug}&title={요리 이름}
//   상품 상세에서 요리를 누르면 레시피를 줍니다. 저장된 게 없으면 AI가 써서 저장한 뒤 줍니다(처음 한 번 10초쯤).
//   응답: { recipe: { title, summary, cook_minutes, difficulty, ingredients: [{name, amount}], steps: [], source, source_note } }

const limited = createRateLimiter({ limit: 20, windowMs: 60_000 })

export const GET = handle(async (request) => {
  if (limited(request)) return Response.json({ error: '잠시 후 다시 눌러 주세요.' }, { status: 429 })
  const params = new URL(request.url).searchParams
  const product = params.get('product')
  const title = params.get('title')?.slice(0, 40)
  if (!product || !title) return Response.json({ error: 'product와 title이 필요합니다.' }, { status: 400 })

  try {
    const result = await getRecipe(product, title)
    if (result.error) return Response.json({ error: result.error }, { status: result.status })
    return Response.json({ recipe: result.recipe })
  } catch (error) {
    console.error('[api/recipes] 레시피 실패', error)
    return Response.json({ error: '레시피를 불러오지 못했어요. 잠시 후 다시 눌러 주세요.' }, { status: 502 })
  }
})
