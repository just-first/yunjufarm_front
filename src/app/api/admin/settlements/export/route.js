import { requireAdmin } from '@/lib/admin/apiGuard.js'
import { handle } from '@/lib/api/handle.js'
import { buildSettlementWorkbook, xlsxResponse } from '@/lib/settlements/excel.js'
import { describeFilter, loadSettlementExport, parseSettlementFilter } from '@/lib/settlements/export.js'

// 관리자 → 정산 관리 → 정산 엑셀 받기
// GET /api/admin/settlements/export?from=YYYY-MM-DD&to=YYYY-MM-DD&status=all|scheduled|held|paid
//   기간은 정산 기간 종료일 기준(비우면 제한 없음). 응답: .xlsx ('요약' + '근거 주문' 시트)

export const GET = handle(async (request) => {
  const denied = await requireAdmin(request)
  if (denied) return denied
  const filter = parseSettlementFilter(request.nextUrl.searchParams)
  if (filter.error) return Response.json({ error: filter.error }, { status: filter.status })

  const { settlements, items } = await loadSettlementExport(filter)
  const buffer = await buildSettlementWorkbook({ settlements, items, conditions: describeFilter(filter) })
  const range = filter.from || filter.to ? `_${filter.from || '처음'}~${filter.to || '지금'}` : ''
  return xlsxResponse(buffer, `윤주_정산내역${range}.xlsx`)
})
