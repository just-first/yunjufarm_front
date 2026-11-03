import { handle } from '@/lib/api/handle.js'
import { takeQuota } from '@/lib/api/quota.js'
import { readFoodLabel } from '@/lib/ai/labelReader.js'
import { requireSeller } from '@/lib/catalog/sellerAuth.js'

// POST /api/products/label   { image: 'data:image/jpeg;base64,...' }
//   가공식품 표시사항 사진을 AI(Claude Sonnet)가 읽습니다. 저장하지 않습니다.
//   응답: { fields: { name, food_type, item_report_no, ingredients, net_weight, consume_by_rule, storage_type, safety_notice }, unreadable: ['제조원 소재지'], notLabel }

// 화면이 1600px JPEG로 줄여 보내므로 보통 1MB 아래입니다. 넉넉히 6MB(base64)까지 받습니다.
const MAX_LENGTH = 6 * 1024 * 1024

// 판매자 로그인이 필요합니다. (생산자 센터 전용 AI 기능)
export const POST = handle(async (request) => {
  const login = await requireSeller()
  if (login.error) return login.error

  const body = await request.json().catch(() => null)
  const image = body?.image
  if (typeof image !== 'string' || !/^data:image\/(jpeg|png|webp);base64,/.test(image) || image.length > MAX_LENGTH) {
    return Response.json({ error: 'JPG·PNG·WEBP 사진을 보내 주세요.' }, { status: 400 })
  }
  // 형식이 맞는 요청만 셉니다. (src/lib/api/quota.js)
  const blocked = await takeQuota(request, 'label')
  if (blocked) return Response.json({ error: blocked }, { status: 429 })

  try {
    return Response.json(await readFoodLabel(image))
  } catch (error) {
    console.error('[api/products/label] 읽기 실패', error)
    return Response.json({ error: '사진을 읽지 못했어요. 밝은 곳에서 다시 찍거나 직접 적어 주세요.' }, { status: 502 })
  }
})
