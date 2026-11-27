import { requireAdmin } from '@/lib/admin/apiGuard.js'
import { handle } from '@/lib/api/handle.js'
import { parseVatPeriod } from '@/lib/tax/vatPeriod.js'
import { buildVatReport, vatReportXlsx, xlsxResponse } from '@/lib/tax/vatReport.js'

// 관리자 → 부가세 신고 자료 (전체 판매자)
// GET /api/admin/vat?period=2026-11|2026-Q4|2026-H2            → { period, total, summary, lines }
// GET /api/admin/vat?period=...&format=xlsx                     → 엑셀 파일

export const GET = handle(async (request) => {
  const denied = await requireAdmin(request)
  if (denied) return denied
  const params = new URL(request.url).searchParams
  const period = parseVatPeriod(params.get('period'))
  if (!period) return Response.json({ error: '기간을 다시 골라 주세요.' }, { status: 400 })
  const report = await buildVatReport(period)
  if (params.get('format') === 'xlsx') {
    return xlsxResponse(await vatReportXlsx(report), `부가세자료_${period.key}_전체.xlsx`)
  }
  return Response.json(report)
})
