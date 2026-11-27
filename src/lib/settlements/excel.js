import 'server-only'
import ExcelJS from 'exceljs'

// 정산 엑셀 · 수수료 세금계산서 자료 엑셀 만들기. DB를 읽지 않고, 받은 값으로 파일(Buffer)만 만듭니다.
// 데이터 읽기·권한은 src/lib/settlements/export.js와 API 라우트가 맡습니다.
//
//   buildSettlementWorkbook()  정산 내역: '요약'(정산 한 건 = 한 줄) + '근거 주문'(정산에 들어간 주문)
//   buildTaxInvoiceWorkbook()  수수료 세금계산서 자료: 판매자(공급받는자)별 한 달 수수료 합계 → 공급가액·세액
//
// 세금계산서는 홈택스에서 사람이 직접 발행합니다. 이 파일은 옮겨 적을 자료일 뿐 발행 연동은 없습니다.

export const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

/**
 * 판매 수수료(settlements.commission)가 부가세를 포함한 금액인지.
 * 코드·문서 어디에도 정해 둔 곳이 없어(수수료 = (매출 − 환불) × 수수료율) '포함'으로 가정합니다.
 * 부가세 별도로 계약하면 false로 바꾸세요 → 공급가액 = 수수료, 세액 = 수수료의 10%.
 */
export const COMMISSION_INCLUDES_VAT = true

/** 수수료 합계 → { supply 공급가액, vat 세액, total 합계 }. 원 단위 반올림, 공급가액 + 세액 = 합계가 되게 맞춥니다. */
export function splitVat(amount, includesVat = COMMISSION_INCLUDES_VAT) {
  const n = Math.round(Number(amount) || 0)
  if (includesVat) {
    const supply = Math.round((n * 10) / 11)
    return { supply, vat: n - supply, total: n }
  }
  const vat = Math.round(n / 10)
  return { supply: n, vat, total: n + vat }
}

// 엑셀은 =·+·-·@로 시작하는 글자를 수식으로 실행할 수 있습니다(수식 주입). 판매자가 적은 상호·주소 같은 값이
// 그대로 들어가므로, 그런 글자 앞에 '를 붙여 글자로만 보이게 합니다. 숫자는 그대로 둡니다.
export function safeText(v) {
  if (v == null) return ''
  const s = String(v)
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
}

const cellValue = (v) => (typeof v === 'number' ? v : v instanceof Date ? v : safeText(v))

/** 사업자등록번호 10자리를 000-00-00000으로. 모양이 다르면 받은 그대로 */
export function formatBizNumber(v) {
  const digits = String(v ?? '').replace(/\D/g, '')
  return digits.length === 10 ? `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}` : String(v ?? '')
}

export const STATUS_LABEL = { scheduled: '지급 예정', held: '지급 보류', paid: '지급 완료' }

const MONEY = '#,##0'
const HEAD_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFCFE8B4' } }
const TOTAL_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF3EA' } }
const NOTE_FONT = { color: { argb: 'FF555555' } }

/**
 * 시트 하나: 위에 제목·메모 줄, 그 아래 머리글과 표. 머리글 줄은 고정·필터를 겁니다.
 * columns: [{ header, key, width, money? }], rows: 객체 배열, total: 합계 줄(객체) 또는 null
 */
function addTableSheet(wb, name, { title, notes = [], columns, rows, total }) {
  const ws = wb.addWorksheet(name)
  columns.forEach((c, i) => {
    ws.getColumn(i + 1).width = c.width ?? 14
  })

  let r = 1
  if (title) {
    ws.getCell(r, 1).value = safeText(title)
    ws.getCell(r, 1).font = { bold: true, size: 14 }
    r += 1
  }
  for (const line of notes) {
    ws.getCell(r, 1).value = safeText(line)
    ws.getCell(r, 1).font = NOTE_FONT
    r += 1
  }
  if (title || notes.length) r += 1 // 메모와 표 사이 한 줄 띄움

  const headRow = r
  const head = ws.getRow(headRow)
  columns.forEach((c, i) => {
    const cell = head.getCell(i + 1)
    cell.value = c.header
    cell.font = { bold: true }
    cell.fill = HEAD_FILL
    cell.alignment = { vertical: 'middle', wrapText: true }
  })
  head.height = 22

  const write = (obj, style) => {
    r += 1
    const row = ws.getRow(r)
    columns.forEach((c, i) => {
      const cell = row.getCell(i + 1)
      const v = obj[c.key]
      if (v != null && v !== '') cell.value = cellValue(v)
      if (c.money) cell.numFmt = MONEY
      if (style) Object.assign(cell, style)
    })
  }
  for (const obj of rows) write(obj)
  if (total) write(total, { font: { bold: true }, fill: TOTAL_FILL })

  ws.views = [{ state: 'frozen', ySplit: headRow }]
  if (rows.length) ws.autoFilter = { from: { row: headRow, column: 1 }, to: { row: headRow + rows.length, column: columns.length } }
  return ws
}

const sum = (list, key) => list.reduce((s, x) => s + (Number(x[key]) || 0), 0)

/** 'YYYY-MM-DD HH:mm' (KST) */
const stamp = (date = new Date()) => date.toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 16)

// ---------------------------------------------------------------------------
// 정산 내역
// ---------------------------------------------------------------------------

const SUMMARY_COLUMNS = [
  { header: '판매자', key: 'sellerName', width: 18 },
  { header: '정산 시작일', key: 'periodStart', width: 12 },
  { header: '정산 종료일', key: 'periodEnd', width: 12 },
  { header: '주문 수', key: 'orderCount', width: 8 },
  { header: '판매액(상품+배송비)', key: 'sales', width: 16, money: true },
  { header: '환불', key: 'refunds', width: 12, money: true },
  { header: '정산 대상', key: 'net', width: 14, money: true },
  { header: '수수료율(%)', key: 'commissionRate', width: 10 },
  { header: '판매 수수료', key: 'commission', width: 13, money: true },
  { header: 'PG 수수료', key: 'pgFee', width: 11, money: true },
  { header: '지급액', key: 'payout', width: 14, money: true },
  { header: '상태', key: 'statusLabel', width: 10 },
  { header: '지급 예정일', key: 'payoutDate', width: 12 },
  { header: '지급일', key: 'paidAt', width: 17 },
  { header: '보류 사유', key: 'holdReason', width: 24 },
  { header: '정산 번호', key: 'id', width: 38 },
]

const ITEM_COLUMNS = [
  { header: '판매자', key: 'sellerName', width: 18 },
  { header: '정산 기간', key: 'period', width: 24 },
  { header: '주문번호', key: 'groupId', width: 22 },
  { header: '주문일', key: 'orderedAt', width: 17 },
  { header: '상품', key: 'itemsLabel', width: 34 },
  { header: '주문 금액(상품+배송비)', key: 'orderTotal', width: 16, money: true },
  { header: '환불', key: 'refunded', width: 12, money: true },
  { header: '정산 대상', key: 'amount', width: 13, money: true },
  { header: '판매 수수료', key: 'commission', width: 13, money: true },
  { header: 'PG 수수료', key: 'pgFee', width: 11, money: true },
  { header: '지급 대상', key: 'payout', width: 13, money: true },
  { header: '정산 번호', key: 'settlementId', width: 38 },
  { header: '판매자 주문 번호', key: 'orderId', width: 38 },
]

/**
 * @param {object} p
 * @param {object[]} p.settlements  export.js의 toExportSettlement 모양
 * @param {object[]} p.items        export.js의 toExportItem 모양
 * @param {string[]} p.conditions   조건 설명 줄 (기간·상태 등)
 * @param {string} [p.title]
 */
export async function buildSettlementWorkbook({ settlements, items, conditions = [], title = '윤주 정산 내역' }) {
  const wb = new ExcelJS.Workbook()
  wb.creator = '윤주 로컬마켓'
  wb.created = new Date()

  const rows = settlements.map((s) => ({ ...s, statusLabel: STATUS_LABEL[s.status] ?? s.status }))
  addTableSheet(wb, '요약', {
    title,
    notes: [
      ...conditions,
      `정산 ${rows.length}건 · 만든 시각 ${stamp()} (한국 시간)`,
      '지급액 = 판매액 − 환불 − 판매 수수료 − PG 수수료. 근거가 된 주문은 ‘근거 주문’ 시트에 있습니다.',
    ],
    columns: SUMMARY_COLUMNS,
    rows,
    total: rows.length
      ? {
          sellerName: '합계',
          orderCount: sum(rows, 'orderCount'),
          sales: sum(rows, 'sales'),
          refunds: sum(rows, 'refunds'),
          net: sum(rows, 'net'),
          commission: sum(rows, 'commission'),
          pgFee: sum(rows, 'pgFee'),
          payout: sum(rows, 'payout'),
        }
      : null,
  })

  addTableSheet(wb, '근거 주문', {
    notes: ['정산 대상 = 주문 금액 − 환불(정산 만들 때 기준). 지급 대상 = 정산 대상 − 판매 수수료 − PG 수수료.'],
    columns: ITEM_COLUMNS,
    rows: items,
    total: items.length
      ? {
          sellerName: '합계',
          orderTotal: sum(items, 'orderTotal'),
          refunded: sum(items, 'refunded'),
          amount: sum(items, 'amount'),
          commission: sum(items, 'commission'),
          pgFee: sum(items, 'pgFee'),
          payout: sum(items, 'payout'),
        }
      : null,
  })

  return Buffer.from(await wb.xlsx.writeBuffer())
}

// ---------------------------------------------------------------------------
// 수수료 세금계산서 자료
// ---------------------------------------------------------------------------

export const TAX_BASIS = {
  period_end: '정산 기간 종료일',
  paid: '지급 완료일',
}

const TAX_COLUMNS = [
  { header: '번호', key: 'no', width: 6 },
  { header: '공급받는자 상호', key: 'shopName', width: 18 },
  { header: '사업자등록번호', key: 'bizNumber', width: 15 },
  { header: '대표자', key: 'ceo', width: 10 },
  { header: '주소', key: 'address', width: 34 },
  { header: '이메일', key: 'email', width: 24 },
  { header: '작성일자', key: 'writeDate', width: 12 },
  { header: '품목', key: 'itemName', width: 24 },
  { header: '정산 건수', key: 'settlementCount', width: 9 },
  { header: '수수료 합계', key: 'total', width: 14, money: true },
  { header: '공급가액', key: 'supply', width: 14, money: true },
  { header: '세액', key: 'vat', width: 12, money: true },
  { header: '확인할 것', key: 'warnings', width: 34 },
]

const TAX_DETAIL_COLUMNS = [
  { header: '공급받는자 상호', key: 'shopName', width: 18 },
  { header: '정산 기간', key: 'period', width: 24 },
  { header: '상태', key: 'statusLabel', width: 10 },
  { header: '지급일', key: 'paidAt', width: 17 },
  { header: '정산 대상', key: 'net', width: 14, money: true },
  { header: '수수료율(%)', key: 'commissionRate', width: 10 },
  { header: '판매 수수료', key: 'commission', width: 13, money: true },
  { header: '정산 번호', key: 'id', width: 38 },
]

/** 'YYYY-MM' → 그 달 말일 'YYYY-MM-DD' */
export function monthEnd(month) {
  const [y, m] = month.split('-').map(Number)
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return `${month}-${String(last).padStart(2, '0')}`
}

/** 'YYYY-MM' → 다음 달 10일 'YYYY-MM-DD' (월합계 세금계산서 발급 기한) */
function issueDeadline(month) {
  const [y, m] = month.split('-').map(Number)
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
  return `${next}-10`
}

/**
 * 판매자별로 그 달 수수료를 묶습니다.
 * @param {object[]} settlements  { id, sellerId, period, status, paidAt, net, commissionRate, commission }
 * @param {Record<string, object>} sellers  sellerId → { shopName, bizNumber, ceo, address, email }
 */
export function groupTaxRows(settlements, sellers, month) {
  const bySeller = new Map()
  for (const s of settlements) {
    if (!bySeller.has(s.sellerId)) bySeller.set(s.sellerId, [])
    bySeller.get(s.sellerId).push(s)
  }
  const [y, m] = month.split('-')
  const rows = [...bySeller.entries()].map(([sellerId, list]) => {
    const p = sellers[sellerId] ?? {}
    const total = sum(list, 'commission')
    const warnings = [
      !p.bizNumber && '사업자번호 없음',
      p.bizNumber && String(p.bizNumber).replace(/\D/g, '').length !== 10 && '사업자번호 10자리 아님',
      !p.ceo && '대표자 없음',
      !p.email && '이메일 없음',
      list.some((s) => s.status === 'held') && '보류 정산 포함',
      total <= 0 && '수수료 0원(발행 안 해도 됨)',
    ].filter(Boolean)
    return {
      sellerId,
      shopName: p.shopName ?? '(판매자 정보 없음)',
      bizNumber: formatBizNumber(p.bizNumber),
      ceo: p.ceo ?? '',
      address: p.address ?? '',
      email: p.email ?? '',
      writeDate: monthEnd(month),
      itemName: `판매 중개 수수료 ${y}년 ${Number(m)}월`,
      settlementCount: list.length,
      ...splitVat(total),
      warnings: warnings.join(', '),
    }
  })
  rows.sort((a, b) => a.shopName.localeCompare(b.shopName, 'ko'))
  return rows.map((row, i) => ({ no: i + 1, ...row }))
}

/**
 * @param {object} p
 * @param {string} p.month  'YYYY-MM'
 * @param {'period_end' | 'paid'} p.basis
 * @param {object[]} p.settlements
 * @param {Record<string, object>} p.sellers
 * @param {object} [p.supplier]  공급자(윤주) { name, bizNumber, ceo, address, email }
 */
export async function buildTaxInvoiceWorkbook({ month, basis, settlements, sellers, supplier }) {
  const wb = new ExcelJS.Workbook()
  wb.creator = '윤주 로컬마켓'
  wb.created = new Date()

  const [y, m] = month.split('-')
  const rows = groupTaxRows(settlements, sellers, month)
  const basisNote =
    basis === 'paid'
      ? `기준: 지급 완료일(한국 시간)이 ${month}-01 ~ ${monthEnd(month)}인 정산 (지급 완료된 정산만)`
      : `기준: 정산 기간 종료일이 ${month}-01 ~ ${monthEnd(month)}인 정산 (지급 예정·보류·지급 완료 모두)`
  const vatNote = COMMISSION_INCLUDES_VAT
    ? '가정: 판매 수수료는 부가세 포함 금액으로 봅니다. 공급가액 = 수수료 합계 × 10/11 (원 단위 반올림), 세액 = 수수료 합계 − 공급가액.'
    : '가정: 판매 수수료는 부가세 별도 금액으로 봅니다. 공급가액 = 수수료 합계, 세액 = 공급가액의 10%.'

  addTableSheet(wb, '세금계산서 자료', {
    title: `수수료 세금계산서 자료 — ${y}년 ${Number(m)}월`,
    notes: [
      basisNote,
      vatNote,
      '수수료는 과세(부가세 10%)입니다. 판매자가 파는 농산물이 면세여도 윤주가 받는 수수료는 과세입니다.',
      `작성일자는 그 달 말일(월합계), 발급 기한은 ${issueDeadline(month)}입니다. 실제 발행은 홈택스에서 직접 합니다.`,
      supplier
        ? `공급자(윤주): ${supplier.name ?? ''} · 사업자번호 ${formatBizNumber(supplier.bizNumber)} · 대표 ${supplier.ceo ?? ''} · ${supplier.address ?? ''} · ${supplier.email ?? ''}`
        : '',
      `판매자 ${rows.length}곳 · 정산 ${settlements.length}건 · 만든 시각 ${stamp()} (한국 시간). '확인할 것'이 적힌 줄은 발행 전에 판매자 정보를 확인하세요.`,
    ].filter(Boolean),
    columns: TAX_COLUMNS,
    rows,
    total: rows.length
      ? {
          shopName: '합계',
          settlementCount: sum(rows, 'settlementCount'),
          total: sum(rows, 'total'),
          supply: sum(rows, 'supply'),
          vat: sum(rows, 'vat'),
        }
      : null,
  })

  const detail = [...settlements]
    .map((s) => ({ ...s, shopName: sellers[s.sellerId]?.shopName ?? '(판매자 정보 없음)', statusLabel: STATUS_LABEL[s.status] ?? s.status }))
    .sort((a, b) => a.shopName.localeCompare(b.shopName, 'ko') || String(a.period).localeCompare(String(b.period)))
  addTableSheet(wb, '근거 정산', {
    notes: ['위 수수료 합계에 들어간 정산입니다. 판매자 정보는 지금 판매자 관리에 등록된 값입니다.'],
    columns: TAX_DETAIL_COLUMNS,
    rows: detail,
    total: detail.length ? { shopName: '합계', net: sum(detail, 'net'), commission: sum(detail, 'commission') } : null,
  })

  return Buffer.from(await wb.xlsx.writeBuffer())
}

/** 엑셀 내려받기 응답. 한글 파일 이름은 filename*로 보냅니다. */
export function xlsxResponse(buffer, filename) {
  const ascii = filename.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '')
  return new Response(buffer, {
    headers: {
      'Content-Type': XLSX_TYPE,
      'Content-Disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      'Cache-Control': 'no-store',
    },
  })
}
