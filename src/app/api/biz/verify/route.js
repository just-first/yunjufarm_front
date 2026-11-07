import { createRateLimiter } from '@/lib/api/rateLimit.js'
import { handle } from '@/lib/api/handle.js'
import { isTestBizNumber, isValidBizNumber, toYmd } from '@/lib/biz/businessNumber.js'
import { validateBiz } from '@/lib/biz/verify.js'
import { ExternalApiError, isConfigError } from '@/lib/external/http.js'

// 입점 신청을 제출할 때 사업자 정보가 국세청 등록 내용과 맞는지 확인합니다.
//
// POST /api/biz/verify  { bizNumber, openDate: '2021-03-05', ceoName, shopName? }
// → { valid, message, status }
//   valid가 false면 message를 그대로 보여 주고 제출을 막습니다.
//   status는 국세청 상태(계속·휴업·폐업). 진위가 맞아도 폐업이면 입점할 수 없습니다.
//
// 이 결과를 seller_profiles(biz_verified_at·biz_status)에 남기는 건 로그인이 붙은 입점 신청 API에서 합니다.

const limited = createRateLimiter({ limit: 10 })

export const POST = handle(async (request) => {
  if (limited(request)) return Response.json({ error: '확인 요청이 너무 잦아요. 잠시 후 다시 시도해 주세요.' }, { status: 429 })

  const body = await request.json().catch(() => null)
  if (!isValidBizNumber(body?.bizNumber)) {
    return Response.json({ error: '사업자등록번호 10자리를 확인해 주세요.' }, { status: 400 })
  }
  if (!toYmd(body?.openDate)) {
    return Response.json({ error: '개업일자를 2021-03-05 형식으로 적어 주세요. (사업자등록증에 있어요)' }, { status: 400 })
  }
  if (!String(body?.ceoName ?? '').trim()) {
    return Response.json({ error: '대표자 이름을 적어 주세요.' }, { status: 400 })
  }

  if (isTestBizNumber(body.bizNumber)) return Response.json({ valid: true, message: '테스트용 사업자번호라 확인을 건너뛰었어요.', status: null })

  try {
    const result = await validateBiz(body)
    if (result.valid && result.status && !result.status.active) {
      return Response.json({ ...result, valid: false, message: `국세청 기준 ${result.status.state} 상태라 입점할 수 없어요.` })
    }
    return Response.json(result)
  } catch (error) {
    if (!(error instanceof ExternalApiError)) throw error
    console.error('[api/biz/verify]', error.message)
    const config = isConfigError(error)
    return Response.json(
      { error: config ? '사업자 확인 서비스가 아직 준비되지 않았어요. 관리자 확인 후 승인됩니다.' : '국세청 확인에 실패했어요. 잠시 후 다시 시도해 주세요.' },
      { status: config ? 503 : 502 },
    )
  }
})
