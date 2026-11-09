import { handle } from '@/lib/api/handle.js'
import { recipesForQuestion } from '@/lib/catalog/chatRecipes.js'

// 상추봇 레시피 버튼 (AI를 부르지 않고 저장된 레시피만)
// GET /api/chatbot/recipes?q={질문}
//   → { matched: ['성환 배'], items: [{ slug, productName, title, summary, minutes, difficulty }] }
//   matched가 비어 있으면 질문에 판매 중인 상품이 없어 전체 상품에서 고른 것입니다.
//   items가 비어 있으면 채팅창이 평소처럼 AI 답변으로 넘깁니다.

export const GET = handle(async (request) => {
  const q = new URL(request.url).searchParams.get('q')?.slice(0, 200) ?? ''
  return Response.json(await recipesForQuestion(q))
})
