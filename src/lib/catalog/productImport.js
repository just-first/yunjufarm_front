import 'server-only'
import ExcelJS from 'exceljs'
import {
  CATEGORIES,
  DETAIL_IMAGE_SLOT,
  MAX_OPTIONS,
  PHOTO_SLOTS,
  STORAGE_TYPES,
  detailFields,
  legalFields,
  unitBases,
} from '@/app/seller/productForm.js'
import { checkImageUrl } from './remoteImage.js'
import { toRows } from './sellerProducts.js'

// 엑셀(.xlsx)·CSV로 상품을 한꺼번에 올립니다. (생산자 센터 /seller/import)
//
//   1) 양식 받기   buildTemplate()  — 칸 이름이 정해진 엑셀
//   2) 미리보기    previewImport()  — 파일을 읽어 상품별로 묶고, 저장하지 않고 검사만 합니다
//   3) 올리기      /api/products/import/item — 상품 하나씩 사진을 받아 오고 addSellerProduct로 저장합니다
//
// 한 줄 = 판매 단위 하나입니다. 같은 상품을 3kg·5kg·10kg로 팔면 상품명을 똑같이 적은 줄을 여러 개 씁니다.
// 상품 공통 칸(보관 방법·메모·사진 등)은 그 상품의 줄 중 처음 적힌 값을 씁니다.
// 검사는 상품 등록 폼과 같은 함수(toRows)를 쓰므로 폼에서 안 되는 값은 엑셀로도 안 됩니다.

export const MAX_FILE_BYTES = 2 * 1024 * 1024
const MAX_UNZIPPED_BYTES = 30 * 1024 * 1024 // 압축을 풀면 엄청 커지는 파일(zip bomb) 방어
export const MAX_IMPORT_PRODUCTS = 100
const MAX_ROWS = 1000
const SHEET_NAME = '상품'

const PHOTO_COLUMNS = [
  ...PHOTO_SLOTS.map((p, i) => ({ key: `photo:${p.slot}`, header: `사진${i + 1} (${p.label})`, slot: p.slot, width: 30 })),
  { key: `photo:${DETAIL_IMAGE_SLOT}`, header: '상세 이미지', slot: DETAIL_IMAGE_SLOT, width: 30 },
]

// group: 'option'은 줄마다(판매 단위), 나머지는 상품마다 한 번 적으면 됩니다.
// to: legal·details는 product_facts 컬럼 이름 그대로 폼의 legal·details로 넘깁니다.
export const COLUMNS = [
  { key: 'name', header: '상품명', required: true, width: 18 },
  { key: 'category', header: '종류', required: true, width: 11, choices: CATEGORIES.map((c) => c.label) },
  { key: 'unit', header: '판매 단위', required: true, group: 'option', width: 11 },
  { key: 'note', header: '구성', group: 'option', width: 12 },
  { key: 'price', header: '가격(원)', required: true, group: 'option', width: 11 },
  { key: 'stock', header: '수량', group: 'option', width: 8 },
  { key: 'storage_type', header: '보관 방법', to: 'legal', width: 10, choices: STORAGE_TYPES },
  { key: 'harvest_note', header: '수확·선별 방식', width: 22 },
  { key: 'seller_note', header: '상품 메모', width: 30 },
  { key: 'composition', header: '세트 구성 (선물세트)', to: 'legal', width: 24 },
  { key: 'food_type', header: '식품 종류 (가공식품)', to: 'legal', width: 16 },
  { key: 'item_report_no', header: '품목보고번호 (가공식품)', to: 'legal', width: 20 },
  { key: 'ingredients', header: '원재료 (가공식품)', to: 'legal', width: 24 },
  { key: 'consume_by_rule', header: '소비기한 (가공식품)', to: 'legal', width: 20 },
  { key: 'safety_notice', header: '알레르기·주의 (가공식품)', to: 'legal', width: 22 },
  { key: 'cultivation', header: '재배 방식', to: 'details', width: 12 },
  { key: 'grade', header: '등급', to: 'details', width: 8 },
  { key: 'certification', header: '인증', to: 'details', width: 18 },
  { key: 'storage_temp', header: '보관 온도·방법', to: 'details', width: 18 },
  { key: 'shelf_life_days', header: '드시면 좋은 기간(일)', to: 'details', width: 12 },
  ...PHOTO_COLUMNS,
]

const EXAMPLES = [
  { name: '성환 배', category: '농산물', unit: '5kg', note: '8~10과', price: 39000, stock: 20, storage_type: '냉장', harvest_note: '발송 당일 아침 수확', seller_note: '봉지 씌워 키워 껍질이 깨끗해요', grade: '특', 'photo:hero': 'https://example.com/pear.jpg' },
  { name: '성환 배', category: '농산물', unit: '7.5kg', note: '11~13과', price: 52000, stock: 10 },
  { name: '배 사과 세트', category: '선물세트', unit: '1박스', price: 45000, stock: 15, storage_type: '냉장', composition: '배 3kg(5~6과) + 사과 2kg(7~8과)' },
  { name: '유자 농축액', category: '가공식품', unit: '1L', price: 31000, stock: 30, storage_type: '실온', food_type: '과·채가공품', item_report_no: '20261234567890', ingredients: '유자 58%, 설탕, 정제수', consume_by_rule: '만든 날로부터 12개월' },
]

const HELP = [
  '엑셀로 상품 한꺼번에 올리기',
  '',
  '1. ‘상품’ 시트에 한 줄에 판매 단위 하나씩 적어 주세요. ‘작성 예시’ 시트를 참고하세요.',
  '2. 같은 상품을 3kg·5kg·10kg처럼 여러 단위로 팔면, 상품명을 똑같이 적은 줄을 여러 개 쓰세요. (최대 10줄)',
  '   보관 방법·메모·사진처럼 상품마다 한 번만 적으면 되는 칸은 첫 줄에만 적어도 돼요.',
  '3. 꼭 적을 칸: 상품명, 종류(농산물·선물세트·가공식품), 판매 단위(예: 5kg, 10개, 1L), 가격',
  '   판매를 시작하려면 보관 방법과 사진 1장이 더 필요해요. 가공식품은 (가공식품) 칸도 모두 채워야 해요.',
  '4. 사진은 인터넷 사진 주소(https://로 시작)를 넣어 주세요. 사진 위에서 오른쪽 클릭 → ‘이미지 주소 복사’로 얻을 수 있어요.',
  '   사진은 우리 사이트로 복사해 와요. JPG·PNG·WEBP, 5MB 이하만 가져올 수 있어요.',
  '5. 생산자 센터 > 엑셀로 올리기에서 이 파일을 올리면, 저장 전에 미리보기로 확인할 수 있어요.',
  `   한 번에 상품 ${MAX_IMPORT_PRODUCTS}개까지 올릴 수 있어요.`,
]

const required = (c) => (c.required ? `${c.header} *` : c.header)

/** 엑셀 양식 파일(Buffer) */
export async function buildTemplate() {
  const wb = new ExcelJS.Workbook()
  wb.creator = '윤주 로컬마켓'

  const addSheet = (name, rows) => {
    const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] })
    ws.columns = COLUMNS.map((c) => ({ header: required(c), key: c.key, width: c.width }))
    const head = ws.getRow(1)
    head.font = { bold: true }
    head.height = 22
    COLUMNS.forEach((c, i) => {
      head.getCell(i + 1).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: c.required ? 'FFCFE8B4' : c.to === 'legal' && /가공식품|선물세트/.test(c.header) ? 'FFFFF1D6' : 'FFEFF3EA' },
      }
    })
    for (const row of rows) ws.addRow(row)
    return ws
  }

  const sheet = addSheet(SHEET_NAME, [])
  // 고를 수 있는 칸은 목록에서 고르게 합니다. (직접 적어도 미리보기에서 다시 검사합니다)
  COLUMNS.forEach((c, i) => {
    if (!c.choices) return
    const letter = sheet.getColumn(i + 1).letter
    for (let r = 2; r <= 501; r++) {
      sheet.getCell(`${letter}${r}`).dataValidation = {
        type: 'list',
        allowBlank: true,
        formulae: [`"${c.choices.join(',')}"`],
      }
    }
  })
  addSheet('작성 예시', EXAMPLES)
  const help = wb.addWorksheet('도움말')
  help.getColumn(1).width = 110
  HELP.forEach((line, i) => {
    const cell = help.getCell(`A${i + 1}`)
    cell.value = line
    if (i === 0) cell.font = { bold: true, size: 14 }
  })
  return Buffer.from(await wb.xlsx.writeBuffer())
}

// ── 파일 읽기 ──

// 엑셀 칸 값은 글자·숫자·날짜·링크·서식 있는 글자·수식 결과 등 여러 모양으로 옵니다.
function cellText(value, { link = false } = {}) {
  if (value == null) return ''
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  if (typeof value === 'object') {
    if (link && value.hyperlink) return String(value.hyperlink)
    if (Array.isArray(value.richText)) return value.richText.map((r) => r.text).join('')
    if ('text' in value) return cellText(value.text)
    if ('result' in value) return cellText(value.result)
    return ''
  }
  return String(value)
}

const normalize = (s) => String(s ?? '').replace(/\([^)]*\)/g, '').replace(/[\s*]/g, '').toLowerCase()
const HEADER_INDEX = new Map(COLUMNS.map((c) => [normalize(c.header), c]))

// xlsx는 zip 파일입니다. 풀기 전에 목록(central directory)에 적힌 원래 크기를 더해 봅니다.
function unzippedSize(buffer) {
  const min = Math.max(0, buffer.length - 65_557)
  for (let i = buffer.length - 22; i >= min; i--) {
    if (buffer.readUInt32LE(i) !== 0x06054b50) continue
    const entries = buffer.readUInt16LE(i + 10)
    let p = buffer.readUInt32LE(i + 16)
    let total = 0
    for (let n = 0; n < entries; n++) {
      if (p + 46 > buffer.length || buffer.readUInt32LE(p) !== 0x02014b50) return Infinity
      total += buffer.readUInt32LE(p + 24)
      p += 46 + buffer.readUInt16LE(p + 28) + buffer.readUInt16LE(p + 30) + buffer.readUInt16LE(p + 32)
    }
    return total
  }
  return Infinity
}

async function readXlsx(buffer) {
  if (unzippedSize(buffer) > MAX_UNZIPPED_BYTES) return { error: '엑셀 파일을 열 수 없어요. 양식 파일에 다시 적어 주세요.' }
  const wb = new ExcelJS.Workbook()
  try {
    await wb.xlsx.load(buffer)
  } catch {
    return { error: '엑셀 파일을 열 수 없어요. 엑셀에서 ‘다른 이름으로 저장 → Excel 통합 문서(.xlsx)’로 저장해 주세요.' }
  }
  const ws = wb.getWorksheet(SHEET_NAME) ?? wb.worksheets.find((w) => w.name !== '작성 예시' && w.name !== '도움말')
  if (!ws) return { error: '‘상품’ 시트를 찾지 못했어요.' }
  const rows = []
  ws.eachRow({ includeEmpty: false }, (row, number) => {
    if (rows.length > MAX_ROWS) return
    const values = []
    for (let i = 1; i <= row.cellCount; i++) values.push(row.getCell(i).value)
    rows.push({ number, values })
  })
  return { rows }
}

// 엑셀이 저장한 CSV는 한글이 CP949(EUC-KR)인 경우가 많아 UTF-8이 아니면 EUC-KR로 읽습니다.
function decodeCsv(buffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer).replace(/^﻿/, '')
  } catch {
    return new TextDecoder('euc-kr').decode(buffer)
  }
}

function readCsv(buffer) {
  const text = decodeCsv(buffer)
  const rows = []
  let row = []
  let field = ''
  let quoted = false
  let number = 1
  const pushRow = () => {
    row.push(field)
    if (row.some((v) => v.trim())) rows.push({ number, values: row })
    row = []
    field = ''
    number++
  }
  for (let i = 0; i < text.length && rows.length <= MAX_ROWS; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"'
        i++
      } else if (ch === '"') quoted = false
      else field += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\n') pushRow()
    else if (ch !== '\r') field += ch
  }
  if (field || row.length) pushRow()
  return { rows }
}

// ── 줄 → 상품 ──

const CATEGORY_ALIASES = { 농산물: 'produce', 선물세트: 'set', 세트: 'set', 가공식품: 'base', 가공품: 'base', 가공: 'base' }
const UNIT_ALIASES = { kg: 'kg', 키로: 'kg', 킬로: 'kg', 킬로그램: 'kg', g: 'g', 그램: 'g', l: 'L', 리터: 'L', ml: 'ml', 미리: 'ml', 밀리리터: 'ml' }

// '5kg' '7.5 키로' '10개' → { amount, unit }
function parseUnit(text) {
  const m = String(text).trim().match(/^(\d+(?:\.\d+)?)\s*([^\d\s]+)$/)
  if (!m) return null
  const raw = m[2]
  return { amount: m[1], unit: UNIT_ALIASES[raw.toLowerCase()] ?? raw }
}

const categoryLabel = (value) => CATEGORIES.find((c) => c.value === value)?.label ?? value

function toRecords(rows) {
  if (!rows.length) return { error: '파일에 내용이 없어요.' }
  const [head, ...body] = rows
  const columns = head.values.map((h) => HEADER_INDEX.get(normalize(cellText(h))) ?? null)
  const missing = COLUMNS.filter((c) => c.required && !columns.includes(c)).map((c) => c.header)
  if (missing.length) {
    return { error: `첫 줄에 칸 이름이 없어요: ${missing.join(', ')}. 이 화면에서 받은 양식 파일에 적어 주세요.` }
  }
  if (body.length > MAX_ROWS) return { error: `한 번에 ${MAX_ROWS}줄까지 올릴 수 있어요.` }
  const records = []
  for (const { number, values } of body) {
    const record = { row: number }
    columns.forEach((c, i) => {
      if (!c) return
      const text = cellText(values[i], { link: c.key.startsWith('photo:') }).trim()
      if (text) record[c.key] = text
    })
    if (Object.keys(record).length > 1) records.push(record)
  }
  if (!records.length) return { error: '‘상품’ 시트에 적힌 상품이 없어요. (첫 줄은 칸 이름이에요)' }
  return { records }
}

// 상품명이 같은 줄을 한 상품으로 묶습니다. 줄 순서는 그대로 둡니다.
function groupRecords(records) {
  const groups = new Map()
  for (const r of records) {
    const key = (r.name ?? '').replace(/\s+/g, ' ')
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(r)
  }
  return [...groups.values()]
}

// 한 상품의 줄들을 상품 등록 폼과 같은 모양(body)으로 바꾸고, 줄 번호를 붙여 문제를 모읍니다.
function toProduct(records) {
  const rowNumbers = records.map((r) => r.row)
  const where = (r) => `${r.row}번째 줄`
  const errors = []
  const warnings = []
  const first = (key) => records.find((r) => r[key])?.[key] ?? ''

  const name = first('name')
  if (!name) errors.push(`${rowNumbers.join(', ')}번째 줄: 상품명이 비었어요.`)
  const categoryText = first('category')
  const category = CATEGORY_ALIASES[categoryText.replace(/\s+/g, '')] ?? null
  if (!categoryText) errors.push('종류가 비었어요. 농산물·선물세트·가공식품 중 하나를 적어 주세요.')
  else if (!category) errors.push(`종류 ‘${categoryText}’는 쓸 수 없어요. 농산물·선물세트·가공식품 중 하나를 적어 주세요.`)

  for (const key of ['category', 'storage_type', 'seller_note']) {
    const values = new Set(records.map((r) => r[key]).filter(Boolean))
    if (values.size > 1) {
      const label = COLUMNS.find((c) => c.key === key).header
      warnings.push(`‘${label}’ 칸이 줄마다 달라요. 처음 적힌 ‘${first(key)}’를 썼어요.`)
    }
  }

  if (records.length > MAX_OPTIONS) errors.push(`판매 단위(줄)는 상품마다 ${MAX_OPTIONS}개까지예요. 지금 ${records.length}줄이에요.`)
  const units = category ? unitBases(category).flatMap((b) => b.units) : []
  const options = records.map((r) => {
    const parsed = r.unit ? parseUnit(r.unit) : null
    if (!r.unit) errors.push(`${where(r)}: 판매 단위가 비었어요. (예: 5kg, 10개)`)
    else if (!parsed) errors.push(`${where(r)}: 판매 단위 ‘${r.unit}’를 숫자+단위로 적어 주세요. (예: 5kg, 10개, 1L)`)
    else if (category && !units.includes(parsed.unit)) {
      errors.push(`${where(r)}: 단위 ‘${parsed.unit}’는 쓸 수 없어요. ${units.join(', ')} 중에서 골라 주세요.`)
    }
    const price = String(r.price ?? '').replace(/[^0-9]/g, '')
    if (!price || !(Number(price) > 0)) errors.push(`${where(r)}: 가격을 숫자로 적어 주세요.`)
    const stock = r.stock === undefined ? 10 : String(r.stock).replace(/[^0-9]/g, '')
    if (r.stock !== undefined && stock === '') errors.push(`${where(r)}: 수량을 숫자로 적어 주세요.`)
    return { amount: parsed?.amount ?? '', unit: parsed?.unit ?? '', note: r.note ?? '', price, stock }
  })

  const pick = (to) =>
    Object.fromEntries(COLUMNS.filter((c) => c.to === to && first(c.key)).map((c) => [c.key, first(c.key)]))
  const legal = pick('legal')
  const details = pick('details')
  if (category) {
    const used = [...legalFields(category), ...detailFields(category)].map((f) => f.key)
    const ignored = COLUMNS.filter((c) => (c.to === 'legal' || c.to === 'details') && first(c.key) && !used.includes(c.key))
    if (ignored.length) {
      warnings.push(`${categoryLabel(category)}에는 쓰지 않는 칸이라 뺐어요: ${ignored.map((c) => c.header).join(', ')}`)
    }
  }
  if (legal.storage_type && !STORAGE_TYPES.includes(legal.storage_type)) {
    errors.push(`보관 방법 ‘${legal.storage_type}’는 쓸 수 없어요. ${STORAGE_TYPES.join(', ')} 중 하나를 적어 주세요.`)
  }

  const photos = []
  for (const c of PHOTO_COLUMNS) {
    const url = first(c.key)
    if (!url) continue
    const problem = checkImageUrl(url)
    if (problem) warnings.push(`${c.header}: ${problem} 이 사진은 빼고 올려요.`)
    else photos.push({ slot: c.slot, url })
  }

  const body = {
    name,
    category,
    options,
    legal,
    details,
    harvest_note: first('harvest_note'),
    seller_note: first('seller_note'),
  }
  return { rows: rowNumbers, body, photos, errors, warnings }
}

/**
 * 파일을 읽어 상품별로 검사합니다. 저장은 하지 않습니다.
 * @param {File} file
 * @param {{farmer: object, profile: object}} account 로그인한 판매자 농가 (toRows가 공통 정보를 채웁니다)
 */
export async function previewImport(file, account) {
  const name = String(file.name ?? '').toLowerCase()
  const isCsv = name.endsWith('.csv') || file.type === 'text/csv'
  if (!isCsv && !name.endsWith('.xlsx')) return { error: '엑셀(.xlsx)이나 CSV(.csv) 파일만 올릴 수 있어요.' }
  if (file.size > MAX_FILE_BYTES) return { error: '파일이 너무 커요. 2MB 이하로 올려 주세요.' }

  const buffer = Buffer.from(await file.arrayBuffer())
  const read = isCsv ? readCsv(buffer) : await readXlsx(buffer)
  if (read.error) return read
  const parsed = toRecords(read.rows)
  if (parsed.error) return parsed

  const groups = groupRecords(parsed.records)
  if (groups.length > MAX_IMPORT_PRODUCTS) {
    return { error: `한 번에 상품 ${MAX_IMPORT_PRODUCTS}개까지 올릴 수 있어요. 지금 ${groups.length}개예요. 파일을 나눠서 올려 주세요.` }
  }

  const items = groups.map((records, index) => {
    const item = toProduct(records)
    // 위 검사를 통과했으면 등록 폼과 같은 서버 검사(toRows)로 한 번 더 봅니다. (작성 중 기준)
    if (!item.errors.length) {
      const check = toRows({ ...item.body, publish: false }, account)
      if (check.error) item.errors.push(check.error)
    }
    // 바로 판매를 시작하려면 더 필요한 것 (없으면 작성 중으로 저장됩니다)
    const missing = item.body.category
      ? legalFields(item.body.category)
          .filter((f) => f.required && !item.body.legal[f.key])
          .map((f) => COLUMNS.find((c) => c.key === f.key)?.header ?? f.label)
      : []
    if (!item.photos.some((p) => p.slot !== DETAIL_IMAGE_SLOT)) missing.push('사진 1장')
    return {
      key: index,
      ...item,
      categoryLabel: categoryLabel(item.body.category ?? ''),
      missing,
    }
  })
  return { items }
}
