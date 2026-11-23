import { requireAdmin } from '@/lib/admin/apiGuard.js'
import { handle } from '@/lib/api/handle.js'
import { getCompany } from '@/lib/settings/site.js'
import { buildTaxInvoiceWorkbook, xlsxResponse } from '@/lib/settlements/excel.js'
import { loadTaxInvoiceData, parseTaxFilter } from '@/lib/settlements/export.js'

// 관리자 → 정산 관리 → 수수료 세금계산서 자료 받기
// GET /api/admin/settlements/tax-invoice?month=YYYY-MM&basis=period_end|paid
//   윤주가 판매자에게 발행할 수수료 세금계산서를 홈택스에 옮겨 적을 자료입니다. (발행 연동 없음)
//   basis: period_end = 정산 기간 종료일이 그 달인 정산, paid = 그 달에 지급 완료한 정산

export const GET = handle(async (request) => {
  const denied = await requireAdmin(request)
  if (denied) return denied
  const filter = parseTaxFilter(request.nextUrl.searchParams)
  if (filter.error) return Response.json({ error: filter.error }, { status: filter.status })

  const [{ settlements, sellers }, supplier] = await Promise.all([loadTaxInvoiceData(filter), getCompany()])
  const buffer = await buildTaxInvoiceWorkbook({ ...filter, settlements, sellers, supplier })
  const basis = filter.basis === 'paid' ? '지급일기준' : '정산종료일기준'
  return xlsxResponse(buffer, `윤주_수수료_세금계산서자료_${filter.month}_${basis}.xlsx`)
})
