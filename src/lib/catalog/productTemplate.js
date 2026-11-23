import ExcelJS from 'exceljs'
import { CATEGORIES, DETAIL_IMAGE_SLOT, PHOTO_SLOTS, STORAGE_TYPES } from '@/app/seller/productForm.js'

// 엑셀로 상품 올리기 양식의 칸 정의와 양식 파일 만들기. (읽기·검사는 productImport.js)
//
// 양식 파일은 저장소에 그대로 보관합니다 → public/templates/product-upload-template.xlsx
// 판매자 센터의 '양식 엑셀 받기'가 이 파일을 내려받습니다.
// ⚠️ 아래 칸(COLUMNS)·예시·도움말을 바꾸면 `npm run template:build`로 파일을 다시 만들어 함께 커밋하세요.
//
// 서버 전용(server-only)이 아닌 건 위 스크립트가 Node에서 바로 불러 쓰기 때문입니다.

export const TEMPLATE_PATH = '/templates/product-upload-template.xlsx'
export const TEMPLATE_DOWNLOAD_NAME = '윤주_상품_올리기_양식.xlsx'

export const MAX_IMPORT_PRODUCTS = 100
export const SHEET_NAME = '상품'
export const EXAMPLE_SHEET = '작성 예시'
export const HELP_SHEET = '도움말'

export const PHOTO_COLUMNS = [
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
  // 비워 두면 미지정입니다. 관리자가 확인해 정합니다. (src/app/seller/productForm.js TAX_TYPES)
  { key: 'tax_type', header: '부가세 (면세·과세)', width: 12, choices: ['면세', '과세'] },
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

// 사진 칸은 비워 둡니다. 사진은 미리보기 화면에서 붙이는 게 기본이라, 예시가 주소 쓰기를 권하지 않게 합니다.
const EXAMPLES = [
  { name: '성환 배', category: '농산물', unit: '5kg', note: '8~10과', price: 39000, stock: 20, storage_type: '냉장', tax_type: '면세', harvest_note: '발송 당일 아침 수확', seller_note: '봉지 씌워 키워 껍질이 깨끗해요', grade: '특' },
  { name: '성환 배', category: '농산물', unit: '7.5kg', note: '11~13과', price: 52000, stock: 10 },
  { name: '배 사과 세트', category: '선물세트', unit: '1박스', price: 45000, stock: 15, storage_type: '냉장', composition: '배 3kg(5~6과) + 사과 2kg(7~8과)' },
  { name: '유자 농축액', category: '가공식품', unit: '1L', price: 31000, stock: 30, storage_type: '실온', tax_type: '과세', food_type: '과·채가공품', item_report_no: '20261234567890', ingredients: '유자 58%, 설탕, 정제수', consume_by_rule: '만든 날로부터 12개월' },
]

const HELP = [
  '엑셀로 상품 한꺼번에 올리기',
  '',
  '1. ‘상품’ 시트에 한 줄에 판매 단위 하나씩 적어 주세요. ‘작성 예시’ 시트를 참고하세요.',
  '2. 같은 상품을 3kg·5kg·10kg처럼 여러 단위로 팔면, 상품명을 똑같이 적은 줄을 여러 개 쓰세요. (최대 10줄)',
  '   보관 방법·메모·사진처럼 상품마다 한 번만 적으면 되는 칸은 첫 줄에만 적어도 돼요.',
  '3. 꼭 적을 칸: 상품명, 종류(농산물·선물세트·가공식품), 판매 단위(예: 5kg, 10개, 1L), 가격',
  '   판매를 시작하려면 보관 방법과 사진 1장이 더 필요해요. 가공식품은 (가공식품) 칸도 모두 채워야 해요.',
  '   부가세 칸: 거둔 그대로이거나 간단히 손질한 농산물은 보통 면세, 배즙·농축액 같은 가공식품은 보통 과세예요. 모르면 비워 두세요.',
  '4. 사진은 엑셀에 넣지 않아도 돼요. 파일을 올리면 나오는 미리보기 화면에서 상품마다 사진을 붙일 수 있어요.',
  '   엑셀 안에 붙여 넣은 사진은 가져오지 않아요.',
  '   이미 다른 쇼핑몰·블로그에 올려 둔 내 사진이 있으면, 그 사진 주소(https://로 시작)를 사진 칸에 적어도 가져와요.',
  '   (JPG·PNG·WEBP, 5MB 이하) 다른 사람이 찍은 사진은 쓰면 안 돼요.',
  '5. 판매자 센터 > 엑셀로 올리기에서 이 파일을 올리면, 저장 전에 미리보기로 확인할 수 있어요.',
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
  addSheet(EXAMPLE_SHEET, EXAMPLES)
  const help = wb.addWorksheet(HELP_SHEET)
  help.getColumn(1).width = 110
  HELP.forEach((line, i) => {
    const cell = help.getCell(`A${i + 1}`)
    cell.value = line
    if (i === 0) cell.font = { bold: true, size: 14 }
  })
  return Buffer.from(await wb.xlsx.writeBuffer())
}
