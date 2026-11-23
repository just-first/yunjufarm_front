import 'server-only'
import ExcelJS from 'exceljs'

// 주문 엑셀(판매자 발송 목록·송장 일괄 등록, 관리자 주문 목록)이 같이 쓰는 엑셀 도우미입니다.
// 상품 엑셀 등록(src/lib/catalog/productImport.js)과 같은 방식으로 파일을 읽고 막습니다.
//
//   safeCell()     엑셀을 열 때 수식으로 실행되지 않게 = + - @ 로 시작하는 글자 앞에 ' 를 붙입니다.
//   cellText()     엑셀 칸 값(글자·숫자·날짜·서식 있는 글자·수식 결과)을 글자로 바꿉니다.
//   loadXlsx()     올린 파일을 크기·압축 크기를 확인한 뒤 엽니다.
//   xlsxResponse() 만든 엑셀을 내려받기 응답으로 돌려줍니다.

export const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024
const MAX_UNZIPPED_BYTES = 30 * 1024 * 1024 // 압축을 풀면 엄청 커지는 파일(zip bomb) 방어

// 수식 주입(CSV/Formula injection) 방지. 손님이 적은 배송 메모 같은 글자가 '=HYPERLINK(...)'여도
// 엑셀이 수식으로 실행하지 않고 글자 그대로 보여 줍니다. 탭·줄바꿈으로 시작하는 경우도 같이 막습니다.
export function safeCell(value) {
  if (typeof value !== 'string') return value
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
}

/** 엑셀 칸 값 → 글자 (앞뒤 공백 제거) */
export function cellText(value) {
  if (value == null) return ''
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  if (typeof value === 'object') {
    if (Array.isArray(value.richText)) return value.richText.map((r) => r.text).join('').trim()
    if ('text' in value) return cellText(value.text)
    if ('result' in value) return cellText(value.result)
    return ''
  }
  return String(value).trim()
}

// xlsx는 zip 파일입니다. 풀기 전에 목록(central directory)에 적힌 원래 크기를 더해 봅니다. 목록이 깨졌으면 null.
function unzippedSize(buffer) {
  const min = Math.max(0, buffer.length - 65_557)
  for (let i = buffer.length - 22; i >= min; i--) {
    if (buffer.readUInt32LE(i) !== 0x06054b50) continue
    const count = buffer.readUInt16LE(i + 10)
    let p = buffer.readUInt32LE(i + 16)
    let total = 0
    for (let n = 0; n < count; n++) {
      if (p + 46 > buffer.length || buffer.readUInt32LE(p) !== 0x02014b50) return null
      total += buffer.readUInt32LE(p + 24)
      p += 46 + buffer.readUInt16LE(p + 28) + buffer.readUInt16LE(p + 30) + buffer.readUInt16LE(p + 32)
    }
    return total
  }
  return null
}

/**
 * 올린 .xlsx 파일을 엽니다.
 * @param {File} file
 * @returns {Promise<{ workbook: ExcelJS.Workbook } | { error: string }>}
 */
export async function loadXlsx(file) {
  if (!String(file?.name ?? '').toLowerCase().endsWith('.xlsx')) {
    return { error: '엑셀(.xlsx) 파일만 올릴 수 있어요. 이 화면에서 받은 엑셀 파일에 적어 올려 주세요.' }
  }
  if (file.size > MAX_UPLOAD_BYTES) return { error: '파일이 너무 커요. 2MB 이하로 올려 주세요.' }
  const buffer = Buffer.from(await file.arrayBuffer())
  return loadXlsxBuffer(buffer)
}

/** @param {Buffer} buffer */
export async function loadXlsxBuffer(buffer) {
  const size = unzippedSize(buffer)
  if (size == null || size > MAX_UNZIPPED_BYTES) return { error: '엑셀 파일을 열 수 없어요. 이 화면에서 받은 엑셀 파일에 다시 적어 주세요.' }
  const workbook = new ExcelJS.Workbook()
  try {
    await workbook.xlsx.load(buffer)
  } catch {
    return { error: '엑셀 파일을 열 수 없어요. 엑셀에서 ‘다른 이름으로 저장 → Excel 통합 문서(.xlsx)’로 저장해 주세요.' }
  }
  return { workbook }
}

/**
 * 표 하나짜리 엑셀을 만듭니다. 머리줄은 굵게·고정, 모든 글자 칸은 safeCell을 거칩니다.
 * @param {{ sheetName: string, columns: { header: string, key: string, width?: number, text?: boolean }[], rows: object[] }} spec
 *   text: true인 칸은 엑셀 '텍스트' 서식으로 둡니다. (송장번호처럼 긴 숫자가 1.23E+12로 바뀌지 않게)
 */
export function buildSheet(workbook, { sheetName, columns, rows }) {
  const ws = workbook.addWorksheet(sheetName, { views: [{ state: 'frozen', ySplit: 1 }] })
  ws.columns = columns.map((c) => ({ header: c.header, key: c.key, width: c.width ?? 14 }))
  const head = ws.getRow(1)
  head.font = { bold: true }
  head.height = 22
  head.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF3EA' } }
  })
  for (const row of rows) {
    ws.addRow(Object.fromEntries(columns.map((c) => [c.key, safeCell(row[c.key] ?? '')])))
  }
  columns.forEach((c, i) => {
    if (c.text) ws.getColumn(i + 1).numFmt = '@'
  })
  return ws
}

/** Buffer → 내려받기 응답. 파일 이름은 한글이라 filename*(UTF-8)도 같이 적습니다. */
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

/** KST 'YYYYMMDD' (파일 이름용) */
export const kstStamp = (date = new Date()) => date.toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }).replaceAll('-', '')
