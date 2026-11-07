import { createRateLimiter } from '@/lib/api/rateLimit.js'
import { handle } from '@/lib/api/handle.js'
import { formatBizNumber, isTestBizNumber, isValidBizNumber } from '@/lib/biz/businessNumber.js'
import { checkBizStatus, lookupMailOrder } from '@/lib/biz/verify.js'
import { isConfigError } from '@/lib/external/http.js'

// 입점 신청서에서 사업자번호를 입력하면 부릅니다. 신청서를 자동으로 채우고 휴·폐업을 걸러냅니다.
//
// POST /api/biz/lookup  { bizNumber: '235-87-03341' }
// → { bizNumber, status, mailOrder, warnings }
//   status    : 국세청 상태 { registered, active, state, taxType, closedOn } — 조회 실패면 null
//   mailOrder : 공정위 통신판매업 신고 { shopName, ceoName, mailOrderNumber, address, phone, email, state } — 신고가 없거나 실패면 null
//   warnings  : 화면에 그대로 보여 줄 안내 문장
//
// 로그인이 붙기 전이라 누구나 부를 수 있어, IP당 1분에 10번으로 막습니다(공공데이터 호출 한도 보호).
// 로그인이 생기면 세션 확인을 넣으세요.

const limited = createRateLimiter({ limit: 10 })

export const POST = handle(async (request) => {
  if (limited(request)) return Response.json({ error: '조회가 너무 잦아요. 잠시 후 다시 시도해 주세요.' }, { status: 429 })

  const body = await request.json().catch(() => null)
  const bizNumber = body?.bizNumber
  if (!isValidBizNumber(bizNumber)) {
    return Response.json({ error: '사업자등록번호 10자리를 확인해 주세요.' }, { status: 400 })
  }

  if (isTestBizNumber(bizNumber)) {
    return Response.json({
      bizNumber: formatBizNumber(bizNumber),
      status: null,
      mailOrder: null,
      warnings: ['테스트용 사업자번호예요. 국세청 확인 없이 접수되니 나머지 칸은 직접 적어 주세요.'],
    })
  }

  // 두 기관은 서로 상관없으니 같이 부르고, 한쪽이 실패해도 다른 쪽 결과는 돌려줍니다.
  const [status, mailOrder] = await Promise.allSettled([checkBizStatus(bizNumber), lookupMailOrder(bizNumber)])
  const failed = [status, mailOrder].filter((r) => r.status === 'rejected').map((r) => r.reason)
  for (const error of failed) console.error('[api/biz/lookup]', error.message)

  if (failed.length === 2) {
    const config = failed.some(isConfigError)
    return Response.json(
      { error: config ? '사업자 확인 서비스가 아직 준비되지 않았어요. 정보를 직접 입력해 주세요.' : '사업자 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.' },
      { status: config ? 503 : 502 },
    )
  }

  const result = {
    bizNumber: formatBizNumber(bizNumber),
    status: status.status === 'fulfilled' ? status.value : null,
    mailOrder: mailOrder.status === 'fulfilled' ? mailOrder.value : null,
    warnings: [],
  }

  if (result.status && !result.status.registered) {
    // 공정위 자료에는 신고할 때 아무 번호나 넣은 건(예: 1234567891)도 남아 있습니다.
    // 국세청에 없는 번호로 남의 정보가 자동으로 채워지지 않게 버립니다.
    result.mailOrder = null
    result.warnings.push('국세청에 등록되지 않은 사업자등록번호예요. 번호를 다시 확인해 주세요.')
    return Response.json(result)
  }
  if (result.status && !result.status.active) {
    result.warnings.push(`국세청 기준 ${result.status.state} 상태라 입점할 수 없어요.`)
  }
  if (mailOrder.status === 'fulfilled' && !result.mailOrder) {
    result.warnings.push('통신판매업 신고 정보를 찾지 못했어요. 상호와 신고번호를 직접 입력해 주세요.')
  } else if (result.mailOrder?.state && !/정상|영업/.test(result.mailOrder.state)) {
    result.warnings.push(`통신판매업 신고가 '${result.mailOrder.state}' 상태예요.`)
  }

  return Response.json(result)
})
