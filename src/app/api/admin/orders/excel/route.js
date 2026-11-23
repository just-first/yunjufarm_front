import { requireAdmin } from '@/lib/admin/apiGuard.js'
import { adminOrdersFile, parseExportFilter } from '@/lib/admin/orderExcel.js'
import { handle } from '@/lib/api/handle.js'
import { xlsxResponse } from '@/lib/excel/sheet.js'

// 관리자 → 주문 관리 → 주문 목록 엑셀 내려받기 (src/lib/admin/orderExcel.js)
// GET /api/admin/orders/excel?from=YYYY-MM-DD&to=YYYY-MM-DD&status=all|before|sent|claim|cancelled
//   기간은 주문일(KST) 기준, 둘 다 포함. 비우면 최근 30일 · 전체.
//   실패하면 { error } JSON

export const GET = handle(async (request) => {
  const denied = await requireAdmin(request)
  if (denied) return denied
  const filter = parseExportFilter(request.nextUrl.searchParams)
  if (filter.error) return Response.json({ error: filter.error }, { status: 400 })
  const file = await adminOrdersFile(filter)
  if (file.error) return Response.json({ error: file.error }, { status: 400 })
  return xlsxResponse(file.buffer, file.filename)
})
