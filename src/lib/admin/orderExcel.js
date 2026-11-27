import 'server-only'
import ExcelJS from 'exceljs'
import { STATUS } from '@/app/admin/(panel)/_ui/format.js'
import { buildSheet, kstStamp } from '@/lib/excel/sheet.js'
import { listAdminOrdersForExport } from './orders.js'

// 관리자 → 주문 관리 → 주문 목록 엑셀 내려받기. 주문일(KST) 기간·상태로 거릅니다.
// 한 줄 = 판매자 주문 한 건(주문 관리 화면의 한 줄과 같음). 받는 분 주소·연락처는 넣지 않습니다.

export const MAX_EXPORT_ORDERS = 5000
const MAX_DAYS = 366
const DAY = 86_400_000

// 화면의 상태 고르기 값 → 주문 상태
export const EXPORT_STATUS = {
  all: { label: '전체', statuses: null },
  before: { label: '배송 전 (결제 완료·준비 중)', statuses: ['paid', 'preparing'] },
  sent: { label: '배송 중·완료·구매 확정', statuses: ['shipping', 'delivered', 'confirmed'] },
  claim: { label: '반품·분쟁', statuses: ['refund_requested', 'disputed'] },
  cancelled: { label: '취소', statuses: ['cancelled'] },
}

const COLUMNS = [
  { key: 'groupId', header: '주문번호', width: 24 },
  { key: 'orderedAt', header: '주문일시', width: 18 },
  { key: 'memberName', header: '구매자', width: 12 },
  { key: 'sellerName', header: '판매자', width: 18 },
  { key: 'itemsLabel', header: '상품', width: 40 },
  { key: 'amount', header: '상품 금액', width: 12 },
  { key: 'shippingFee', header: '배송비', width: 10 },
  { key: 'total', header: '합계', width: 12 },
  { key: 'refunded', header: '환불 금액', width: 12 },
  { key: 'method', header: '결제 수단', width: 12 },
  { key: 'paymentStatus', header: '결제 상태', width: 12 },
  { key: 'status', header: '주문 상태', width: 12 },
  { key: 'trackingNo', header: '송장', width: 24, text: true },
  { key: 'note', header: '처리 메모', width: 36 },
]
const MONEY = ['amount', 'shippingFee', 'total', 'refunded']

const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00+09:00`))
const kstToday = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
const shiftDay = (day, days) => new Date(Date.parse(`${day}T00:00:00+09:00`) + days * DAY).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })

/**
 * 쿼리 문자열 → 거르기 조건. 비어 있으면 최근 30일·전체 상태.
 * @param {URLSearchParams} params from, to (YYYY-MM-DD), status (EXPORT_STATUS 키)
 */
export function parseExportFilter(params) {
  const to = params.get('to') || kstToday()
  const from = params.get('from') || shiftDay(to, -29)
  const status = params.get('status') || 'all'
  if (!isDay(from) || !isDay(to)) return { error: '기간을 YYYY-MM-DD 날짜로 골라 주세요.' }
  if (from > to) return { error: '시작일이 종료일보다 늦어요.' }
  if ((Date.parse(to) - Date.parse(from)) / DAY >= MAX_DAYS) return { error: `기간은 ${MAX_DAYS}일까지 고를 수 있어요.` }
  if (!Object.hasOwn(EXPORT_STATUS, status)) return { error: '주문 상태를 다시 골라 주세요.' }
  return { from, to, status }
}

/** @returns {Promise<{ buffer: Buffer, filename: string, count: number } | { error: string }>} */
export async function adminOrdersFile({ from, to, status }) {
  const orders = await listAdminOrdersForExport({ from, to, statuses: EXPORT_STATUS[status].statuses }, MAX_EXPORT_ORDERS + 1)
  if (orders.length > MAX_EXPORT_ORDERS) {
    return { error: `주문이 ${MAX_EXPORT_ORDERS.toLocaleString('ko-KR')}건을 넘어요. 기간을 줄여서 다시 받아 주세요.` }
  }
  const rows = orders.map((o) => ({
    ...o,
    refunded: o.refundedAmount ?? 0,
    method: o.payment?.method ?? '-',
    paymentStatus: o.payment ? (STATUS.payment[o.payment.status]?.[0] ?? o.payment.status) : '-',
    status: STATUS.order[o.status]?.[0] ?? o.status,
    trackingNo: o.trackingNo ?? '',
    note: o.adminNote ?? (o.dispute ? `${o.dispute.reason ?? ''} (${o.dispute.openedAt})` : ''),
  }))
  const workbook = new ExcelJS.Workbook()
  workbook.creator = '윤주 로컬마켓'
  const ws = buildSheet(workbook, { sheetName: '주문 목록', columns: COLUMNS, rows })
  for (const key of MONEY) ws.getColumn(COLUMNS.findIndex((c) => c.key === key) + 1).numFmt = '#,##0'
  if (rows.length) {
    // 맨 아래 합계 줄 (수식 대신 계산한 값을 넣습니다)
    const sum = Object.fromEntries(MONEY.map((k) => [k, rows.reduce((s, r) => s + (Number(r[k]) || 0), 0)]))
    const total = ws.addRow({ groupId: `합계 ${rows.length}건`, ...sum })
    total.font = { bold: true }
  }
  const suffix = status === 'all' ? '' : `_${status}`
  return {
    buffer: Buffer.from(await workbook.xlsx.writeBuffer()),
    filename: `주문목록_${from.replaceAll('-', '')}-${to.replaceAll('-', '')}${suffix}_${kstStamp()}.xlsx`,
    count: rows.length,
  }
}
