import { handle } from '@/lib/api/handle.js'
import { requireSeller } from '@/lib/catalog/sellerAuth.js'
import { buildSettlementWorkbook, xlsxResponse } from '@/lib/settlements/excel.js'
import { describeFilter, loadSettlementExport, parseSettlementFilter } from '@/lib/settlements/export.js'

// 생산자 센터 → 정산 내역 → 엑셀 받기 (로그인한 판매자 본인 정산만)
// GET /api/seller/settlements/export?from=YYYY-MM-DD&to=YYYY-MM-DD&status=all|scheduled|held|paid
//   기간은 정산 기간 종료일 기준(비우면 제한 없음). 응답: .xlsx ('요약' + '근거 주문' 시트)

export const GET = handle(async (request) => {
  const { user, error } = await requireSeller()
  if (error) return error
  const filter = parseSettlementFilter(request.nextUrl.searchParams)
  if (filter.error) return Response.json({ error: filter.error }, { status: filter.status })

  // 판매자 id는 세션에서만 가져옵니다. 쿼리로 다른 판매자를 고를 수 없습니다.
  const { settlements, items } = await loadSettlementExport(filter, user.id)
  const buffer = await buildSettlementWorkbook({ settlements, items, conditions: describeFilter(filter), title: '정산 내역' })
  const range = filter.from || filter.to ? `_${filter.from || '처음'}~${filter.to || '지금'}` : ''
  return xlsxResponse(buffer, `정산내역${range}.xlsx`)
})
