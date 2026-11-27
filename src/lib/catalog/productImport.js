import 'server-only'
import ExcelJS from 'exceljs'
import { CATEGORIES, MAX_OPTIONS, STORAGE_TYPES, detailFields, legalFields, unitBases } from '@/app/seller/productForm.js'
import { COLUMNS, EXAMPLE_SHEET, HELP_SHEET, MAX_IMPORT_PRODUCTS, PHOTO_COLUMNS, SHEET_NAME } from './productTemplate.js'
import { db, must } from '@/lib/db/supabase.js'
import { parseWholeNumber } from './numberText.js'
import { checkImageUrl } from './remoteImage.js'
import { toRows } from './sellerProducts.js'

export { MAX_IMPORT_PRODUCTS }

// 엑셀(.xlsx)·CSV로 상품을 한꺼번에 올립니다. (생산자 센터 /seller/import)
//
//   1) 양식 받기   public/templates/product-upload-template.xlsx (칸 정의·파일 만들기: productTemplate.js)
//   2) 미리보기    previewImport()  — 파일을 읽어 상품별로 묶고, 저장하지 않고 검사만 합니다.
//                  사진은 미리보기 화면에서 상품마다 붙입니다(/api/products/images). 엑셀 사진 칸의 주소도 받습니다.
//   3) 올리기      /api/products/import/item — 상품 하나씩 저장합니다. 사진 주소는 받아 와서 우리 버킷에 다시 올립니다
//
// 한 줄 = 판매 단위 하나입니다. 같은 상품을 3kg·5kg·10kg로 팔면 상품명을 똑같이 적은 줄을 여러 개 씁니다.
// 상품 공통 칸(보관 방법·메모·사진 등)은 그 상품의 줄 중 처음 적힌 값을 씁니다.
// 검사는 상품 등록 폼과 같은 함수(toRows)를 쓰므로 폼에서 안 되는 값은 엑셀로도 안 됩니다.

export const MAX_FILE_BYTES = 2 * 1024 * 1024
const MAX_UNZIPPED_BYTES = 30 * 1024 * 1024 // 압축을 풀면 엄청 커지는 파일(zip bomb) 방어
const MAX_ROWS = 1000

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
// 파일 이름도 함께 읽어, 엑셀 안에 붙여 넣은 사진(xl/media/)이 있는지 봅니다. 목록이 깨졌으면 null.
function zipEntries(buffer) {
  const min = Math.max(0, buffer.length - 65_557)
  for (let i = buffer.length - 22; i >= min; i--) {
    if (buffer.readUInt32LE(i) !== 0x06054b50) continue
    const count = buffer.readUInt16LE(i + 10)
    let p = buffer.readUInt32LE(i + 16)
    const list = []
    for (let n = 0; n < count; n++) {
      if (p + 46 > buffer.length || buffer.readUInt32LE(p) !== 0x02014b50) return null
      const nameLength = buffer.readUInt16LE(p + 28)
      list.push({ name: buffer.toString('utf8', p + 46, p + 46 + nameLength), size: buffer.readUInt32LE(p + 24) })
      p += 46 + nameLength + buffer.readUInt16LE(p + 30) + buffer.readUInt16LE(p + 32)
    }
    return list
  }
  return null
}

async function readXlsx(buffer) {
  const entries = zipEntries(buffer)
  if (!entries || entries.reduce((sum, e) => sum + e.size, 0) > MAX_UNZIPPED_BYTES) {
    return { error: '엑셀 파일을 열 수 없어요. 양식 파일에 다시 적어 주세요.' }
  }
  const wb = new ExcelJS.Workbook()
  try {
    await wb.xlsx.load(buffer)
  } catch {
    return { error: '엑셀 파일을 열 수 없어요. 엑셀에서 ‘다른 이름으로 저장 → Excel 통합 문서(.xlsx)’로 저장해 주세요.' }
  }
  const ws = wb.getWorksheet(SHEET_NAME) ?? wb.worksheets.find((w) => w.name !== EXAMPLE_SHEET && w.name !== HELP_SHEET)
  if (!ws) return { error: '‘상품’ 시트를 찾지 못했어요.' }
  const rows = []
  ws.eachRow({ includeEmpty: false }, (row, number) => {
    if (rows.length > MAX_ROWS) return
    const values = []
    for (let i = 1; i <= row.cellCount; i++) values.push(row.getCell(i).value)
    rows.push({ number, values })
  })
  // 엑셀 안에 붙여 넣은 사진(셀 위에 띄운 것·셀 안에 넣은 것 모두 xl/media/에 들어갑니다)은 읽지 않으므로 알려 줍니다.
  const pastedImages = entries.filter((e) => e.name.startsWith('xl/media/') && !e.name.endsWith('/')).length
  return { rows, pastedImages }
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
const TAX_ALIASES = { 면세: 'tax_free', 과세: 'taxable' }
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

  for (const key of ['category', 'storage_type', 'tax_type', 'seller_note']) {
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
    // 숫자만 남기면 '4만5천원'이 45원이 되므로 만·천 단위까지 읽고, 못 읽으면 짐작하지 않고 막습니다.
    const priceNumber = parseWholeNumber(r.price)
    if (!r.price) errors.push(`${where(r)}: 가격이 비었어요. (예: 15000, 1만5천원)`)
    else if (!(priceNumber > 0)) {
      errors.push(`${where(r)}: 가격 ‘${r.price}’를 알아볼 수 없어요. 1원 이상 숫자로 적어 주세요. (예: 15000, 15,000원, 1만5천원)`)
    }
    const stockNumber = r.stock === undefined ? 10 : parseWholeNumber(r.stock)
    if (r.stock !== undefined && Number.isNaN(stockNumber)) {
      errors.push(`${where(r)}: 수량 ‘${r.stock}’를 알아볼 수 없어요. 0 이상 숫자로 적어 주세요. (예: 10, 10개)`)
    }
    const price = Number.isNaN(priceNumber) ? '' : String(priceNumber)
    const stock = Number.isNaN(stockNumber) ? '' : String(stockNumber)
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
  // 부가세 칸은 비우면 미지정입니다. 잘못 적으면 막지 않고 미지정으로 올립니다(관리자가 나중에 정함).
  const taxText = first('tax_type').replace(/\s+/g, '')
  const taxType = TAX_ALIASES[taxText] ?? null
  if (taxText && !taxType) warnings.push(`부가세 ‘${first('tax_type')}’는 쓸 수 없어 비워 뒀어요. 면세·과세 중 하나를 적어 주세요.`)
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
    ...(taxType && { tax_type: taxType }),
  }
  return { rows: rowNumbers, body, photos, errors, warnings }
}

// ── 이미 올린 상품 찾기 ──

const nameKey = (name) => String(name ?? '').replace(/\s+/g, '').toLowerCase()
const unitKey = (amount, unit) => `${Number(amount)}${String(unit ?? '').toLowerCase()}`

// 이 농가에 이미 있는 상품: 이름 → 판매 단위(양+단위) 모음
async function existingProductKeys(account) {
  const rows = must(
    await db()
      .from('products')
      .select('name, options:product_options(amount, amount_unit, is_active)')
      .eq('farmer_id', account.farmer.uuid),
  )
  const map = new Map()
  for (const row of rows) {
    const units = map.get(nameKey(row.name)) ?? new Set()
    for (const o of row.options ?? []) if (o.is_active !== false) units.add(unitKey(o.amount, o.amount_unit))
    map.set(nameKey(row.name), units)
  }
  return map
}

// 이름이 같고, 판매 단위가 하나라도 겹치면(단위가 없는 상품이면 이름만으로) 이미 있는 상품으로 봅니다.
function isExisting(body, existing) {
  const units = existing.get(nameKey(body.name))
  if (!units) return false
  if (!units.size) return true
  return body.options.some((o) => units.has(unitKey(o.amount, o.unit)))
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

  const existing = await existingProductKeys(account)
  const items = groups.map((records, index) => {
    const item = toProduct(records)
    // 같은 파일을 두 번 올리면 상품이 두 벌 생기므로, 이미 있는 상품은 표시만 하고 화면에서 기본으로 빼 둡니다. (막지는 않음)
    item.existing = isExisting(item.body, existing)
    // 위 검사를 통과했으면 등록 폼과 같은 서버 검사(toRows)로 한 번 더 봅니다. (작성 중 기준)
    if (!item.errors.length) {
      const check = toRows({ ...item.body, publish: false }, account)
      if (check.error) item.errors.push(check.error)
    }
    // 바로 판매를 시작하려면 더 필요한 칸 (없으면 작성 중으로 저장됩니다)
    // 사진 1장 조건은 미리보기에서 사진을 붙이면 바뀌므로 화면이 item.photos와 붙인 사진을 보고 셉니다.
    const missing = item.body.category
      ? legalFields(item.body.category)
          .filter((f) => f.required && !item.body.legal[f.key])
          .map((f) => COLUMNS.find((c) => c.key === f.key)?.header ?? f.label)
      : []
    return {
      key: index,
      ...item,
      categoryLabel: categoryLabel(item.body.category ?? ''),
      missing,
    }
  })
  const notice = read.pastedImages
    ? `엑셀 안에 넣은 사진 ${read.pastedImages}장은 가져오지 않아요. 아래 미리보기에서 상품마다 ‘사진 붙이기’로 다시 골라 주세요.`
    : null
  return { items, notice }
}
