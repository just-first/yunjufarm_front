import { handle } from '@/lib/api/handle.js'
import { takeQuota } from '@/lib/api/quota.js'
import { VOICE_TEXT_MAX, fillFromVoice } from '@/lib/ai/voiceFill.js'
import { requireSeller } from '@/lib/catalog/sellerAuth.js'

// POST /api/products/voice   { text: '성환 신고배 7.5키로 한 박스 4만 5천 원이에요 …' }
//   생산자가 말한 문장을 상품 등록 칸으로 나눕니다(Claude Haiku). 저장하지 않습니다.
//   응답: { fields: { category, kind, name, variety, options[{amount, unit, price, note}], brix, production_year, milled_on, storage_type, harvest_note, seller_note } }
//         dropped: [{ text, fix?, reason?, type?, words? }]  효능·최상급·인증 표현이 있어 고치거나(fix) 칸에서 뺀 문장
//   말하지 않은 칸은 응답에 없습니다.

// 판매자 로그인이 필요합니다. (생산자 센터 전용 AI 기능)
export const POST = handle(async (request) => {
  const login = await requireSeller()
  if (login.error) return login.error

  const body = await request.json().catch(() => null)
  const text = typeof body?.text === 'string' ? body.text.trim() : ''
  if (!text || text.length > VOICE_TEXT_MAX) {
    return Response.json({ error: `상품 설명을 ${VOICE_TEXT_MAX}자 안으로 말하거나 적어 주세요.` }, { status: 400 })
  }
  // 형식이 맞는 요청만 셉니다. (src/lib/api/quota.js)
  const blocked = await takeQuota(request, 'voice')
  if (blocked) return Response.json({ error: blocked }, { status: 429 })

  try {
    return Response.json(await fillFromVoice(text))
  } catch (error) {
    console.error('[api/products/voice] 나누기 실패', error)
    return Response.json({ error: '말씀을 칸으로 나누지 못했어요. 다시 눌러 주거나 직접 적어 주세요.' }, { status: 502 })
  }
})
