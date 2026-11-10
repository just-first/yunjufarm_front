import { handle } from '@/lib/api/handle.js'
import { getRecipe } from '@/lib/catalog/recipes.js'
import { findSellerProduct } from '@/lib/catalog/sellerProducts.js'

// GET /api/recipes?product={slug}&title={요리 이름}
//   상품 상세에서 요리를 누르면 저장된 레시피를 줍니다. 없으면 404 (AI로 새로 쓰지 않음)
//   레시피는 생산자가 상품을 올릴 때 AI로 쓰고 확인해 저장합니다. (POST /api/products/recipes)
//   응답: { recipe: { title, summary, cook_minutes, difficulty, ingredients: [{name, amount}], steps: [], source, source_note } }

export const GET = handle(async (request) => {
  const params = new URL(request.url).searchParams
  const slug = params.get('product')
  const title = params.get('title')?.slice(0, 40)
  if (!slug || !title) return Response.json({ error: 'product와 title이 필요합니다.' }, { status: 400 })

  const product = await findSellerProduct(slug, { publicOnly: true })
  if (!product) return Response.json({ error: '상품을 찾을 수 없습니다.' }, { status: 404 })

  const result = await getRecipe(product, title)
  if (result.error) return Response.json({ error: result.error }, { status: result.status })
  return Response.json({ recipe: result.recipe })
})
