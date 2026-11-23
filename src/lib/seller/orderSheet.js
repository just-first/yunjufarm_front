import 'server-only'
import ExcelJS from 'exceljs'
import { buildSheet, cellText } from '../excel/sheet.js'

// 판매자 발송 엑셀의 모양(칸)과 읽기·만들기. DB는 건드리지 않습니다. (DB·발송 처리는 orderExcel.js)
//
// 한 줄 = 주문 상품 하나입니다. 한 주문에 상품이 여럿이면 같은 주문번호 줄이 여러 개 나옵니다.
// 송장번호는 그중 한 줄에만 적어도 되고, 여러 줄에 적으려면 같은 번호를 적어야 합니다. (한 주문 = 송장 하나)

export const SHEET_NAME = '발송할 주문'
export const MAX_ROWS = 1000 // 올리는 파일의 줄 수
export const MAX_ORDERS = 300 // 한 번에 발송 처리할 주문 수

export const SHIP_COLUMNS = [
  { key: 'orderNo', header: '주문번호', width: 24 },
  { key: 'orderedAt', header: '주문일', width: 18 },
  { key: 'product', header: '상품명', width: 28 },
  { key: 'option', header: '옵션', width: 14 },
  { key: 'qty', header: '수량', width: 7 },
  { key: 'name', header: '받는 분', width: 12 },
  { key: 'phone', header: '연락처', width: 16 },
  { key: 'address', header: '주소', width: 48 },
  { key: 'memo', header: '배송 메모', width: 24 },
  { key: 'carrier', header: '택배사', width: 14 },
  { key: 'trackingNo', header: '송장번호', width: 20, text: true },
]

export const CARRIERS = ['CJ대한통운', '우체국택배', '한진택배', '롯데택배', '로젠택배', '경동택배']

const HELP = [
  '송장 엑셀로 한꺼번에 발송 처리하기',
  '',
  '1. ‘발송할 주문’ 시트의 택배사·송장번호 칸만 채워 주세요. 다른 칸은 고치지 않아도 돼요.',
  '2. 한 주문에 상품이 여러 개면 같은 주문번호 줄이 여러 개예요. 송장번호는 그중 한 줄에만 적어도 돼요.',
  '3. 아직 보내지 않은 주문은 송장번호 칸을 비워 두세요. 빈 줄은 건너뛰어요.',
  '4. 판매자 센터 > 주문 확인 > ‘송장 엑셀 올리기’에서 이 파일을 올리면, 먼저 확인 화면이 나오고',
  '   [발송 처리]를 누르면 주문이 한꺼번에 ‘배송 완료’로 바뀌어요.',
  `5. 한 번에 주문 ${MAX_ORDERS}건까지 올릴 수 있어요.`,
]

/**
 * 발송할 주문 엑셀(Buffer)
 * @param {object[]} orders listSellerOrdersToShip()의 결과 (toSellerOrder 모양)
 */
export async function buildShippingSheet(orders) {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = '윤주 로컬마켓'
  const rows = orders.flatMap((o) =>
    (o.items.length ? o.items : [{ name: '', option: '', qty: '' }]).map((i) => ({
      orderNo: o.groupId,
      orderedAt: o.orderedAt ?? '',
      product: i.name,
      option: i.option ?? '',
      qty: i.qty,
      name: o.receiver.name,
      phone: o.receiver.phone,
      address: o.receiver.address,
      memo: o.receiver.memo,
      carrier: '',
      trackingNo: '',
    })),
  )
  const ws = buildSheet(workbook, { sheetName: SHEET_NAME, columns: SHIP_COLUMNS, rows })
  // 택배사는 목록에서 고르게 합니다. (목록에 없는 택배사도 직접 적을 수 있어요)
  const carrierCol = ws.getColumn(SHIP_COLUMNS.findIndex((c) => c.key === 'carrier') + 1).letter
  for (let r = 2; r <= Math.max(rows.length + 1, 2); r++) {
    ws.getCell(`${carrierCol}${r}`).dataValidation = {
      type: 'list',
      allowBlank: true,
      showErrorMessage: false,
      formulae: [`"${CARRIERS.join(',')}"`],
    }
  }
  // 손님 정보가 들어 있는 칸이 넘치지 않게 줄바꿈
  ws.getColumn(SHIP_COLUMNS.findIndex((c) => c.key === 'address') + 1).alignment = { wrapText: true, vertical: 'top' }

  const help = workbook.addWorksheet('사용법')
  help.getColumn(1).width = 100
  HELP.forEach((line, i) => {
    const cell = help.getCell(`A${i + 1}`)
    cell.value = line
    if (i === 0) cell.font = { bold: true, size: 14 }
  })
  return Buffer.from(await workbook.xlsx.writeBuffer())
}

const normalize = (s) => String(s ?? '').replace(/[\s*]/g, '')
const HEADER_KEYS = new Map(SHIP_COLUMNS.map((c) => [normalize(c.header), c.key]))

// 송장번호 칸 값. 엑셀이 긴 숫자를 숫자로 바꿔 저장했으면 정확한 정수일 때만 받습니다.
function trackingText(value) {
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) return { error: '송장번호가 숫자로 바뀌어 끝자리가 달라졌을 수 있어요. 송장번호 칸을 ‘텍스트’ 서식으로 바꿔 다시 적어 주세요.' }
    return { text: String(value) }
  }
  const text = cellText(value).replace(/^'/, '').replace(/\s+/g, '')
  if (!text) return { text: '' }
  if (!/^[0-9A-Za-z-]{4,30}$/.test(text)) return { error: `송장번호 ‘${text.slice(0, 30)}’를 확인해 주세요. 숫자·영문·하이픈만 4~30자로 적어요.` }
  return { text }
}

/**
 * 올린 엑셀을 읽어 주문번호별로 묶습니다. DB는 보지 않습니다.
 * @param {ExcelJS.Workbook} workbook
 * @returns {{ error: string } | { orders: { orderNo: string, rows: number[], carrier: string, trackingNo: string, error?: string }[], blankRows: number }}
 *   trackingNo가 빈 주문도 함께 돌려줍니다. (화면에서 ‘송장번호가 비어 건너뜀’으로 보여 줍니다)
 */
export function parseShippingSheet(workbook) {
  const ws = workbook.getWorksheet(SHEET_NAME) ?? workbook.worksheets.find((w) => w.name !== '사용법')
  if (!ws) return { error: `‘${SHEET_NAME}’ 시트를 찾지 못했어요.` }
  if (ws.actualRowCount > MAX_ROWS + 1) return { error: `한 번에 ${MAX_ROWS}줄까지 올릴 수 있어요. 파일을 나눠서 올려 주세요.` }

  const head = ws.getRow(1)
  const index = {}
  for (let i = 1; i <= head.cellCount; i++) {
    const key = HEADER_KEYS.get(normalize(cellText(head.getCell(i).value)))
    if (key && !index[key]) index[key] = i
  }
  const missing = ['orderNo', 'carrier', 'trackingNo'].filter((k) => !index[k]).map((k) => SHIP_COLUMNS.find((c) => c.key === k).header)
  if (missing.length) return { error: `첫 줄에 칸 이름이 없어요: ${missing.join(', ')}. 이 화면에서 받은 엑셀 파일에 적어 주세요.` }

  const byOrder = new Map()
  let blankRows = 0
  ws.eachRow({ includeEmpty: false }, (row, number) => {
    if (number === 1) return
    const orderNo = cellText(row.getCell(index.orderNo).value).replace(/^'/, '').toUpperCase()
    const carrier = cellText(row.getCell(index.carrier).value).replace(/^'/, '').slice(0, 30)
    const tracking = trackingText(row.getCell(index.trackingNo).value)
    if (!orderNo) {
      // 주문번호 없이 송장만 적힌 줄은 알려 주고, 완전히 빈 줄은 조용히 건너뜁니다.
      if (tracking.text || tracking.error) blankRows++
      return
    }
    if (!byOrder.has(orderNo)) byOrder.set(orderNo, { orderNo, rows: [], carrier: '', trackingNo: '', trackings: new Set(), errors: [] })
    const o = byOrder.get(orderNo)
    o.rows.push(number)
    if (!o.carrier && carrier) o.carrier = carrier
    if (tracking.error) o.errors.push(`${number}번째 줄: ${tracking.error}`)
    else if (tracking.text) o.trackings.add(tracking.text)
  })

  const orders = [...byOrder.values()].map(({ trackings, errors, ...o }) => {
    if (trackings.size > 1) errors.push(`같은 주문에 송장번호가 서로 달라요 (${[...trackings].join(', ')}). 한 주문에는 송장 하나만 적어 주세요.`)
    return { ...o, trackingNo: trackings.size === 1 ? [...trackings][0] : '', ...(errors.length && { error: errors.join(' ') }) }
  })
  if (!orders.length) return { error: '엑셀에 주문이 없어요. (첫 줄은 칸 이름이에요)' }
  const filled = orders.filter((o) => o.trackingNo || o.error).length
  if (filled > MAX_ORDERS) return { error: `한 번에 주문 ${MAX_ORDERS}건까지 발송 처리할 수 있어요. 지금 ${filled}건이에요. 파일을 나눠서 올려 주세요.` }
  return { orders, blankRows }
}
