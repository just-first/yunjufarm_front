import { handle } from '@/lib/api/handle.js'
import { requireSeller } from '@/lib/catalog/sellerAuth.js'
import { parseVatPeriod } from '@/lib/tax/vatPeriod.js'
import { buildVatReport, vatReportXlsx, xlsxResponse } from '@/lib/tax/vatReport.js'

// 생산자 센터 → 부가세 자료 (로그인한 판매자 본인 주문만)
// GET /api/seller/vat?period=2026-11|2026-Q4|2026-H2            → { period, total, summary, lines }
// GET /api/seller/vat?period=...&format=xlsx                     → 엑셀 파일
// 판매자는 세션의 사용자 id로만 거릅니다. 요청으로 다른 판매자를 고를 수 없습니다.

export const GET = handle(async (request) => {
  const { user, error } = await requireSeller()
  if (error) return error
  const params = new URL(request.url).searchParams
  const period = parseVatPeriod(params.get('period'))
  if (!period) return Response.json({ error: '기간을 다시 골라 주세요.' }, { status: 400 })
  const report = await buildVatReport(period, { sellerId: user.id })
  if (params.get('format') === 'xlsx') {
    return xlsxResponse(await vatReportXlsx(report), `부가세자료_${period.key}.xlsx`)
  }
  return Response.json(report)
})
