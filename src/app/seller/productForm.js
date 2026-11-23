// 상품 등록 폼의 항목 정의.
//
// 컬럼 이름은 docs/db-schema.md의 product_facts에 맞췄습니다.
// required: true인 항목은 법정 표시 항목(상품정보제공고시·식품 등의 표시·광고에 관한 법률)이고,
// 비우면 DB의 products_publishable 트리거가 판매 시작을 막습니다.
//
// 설계 기준은 "농사짓는 어르신이 혼자 올릴 수 있는가"입니다. 그래서
//   1) 상품마다 안 바뀌는 항목은 판매자 정보(DB seller_profiles·farmers)에서 가져옵니다
//   2) 이미 받은 값으로 채울 수 있으면 다시 묻지 않습니다 (내용량 = 한 상자 무게)
//   3) 법률 용어 대신 쉬운 말로 묻고, 어디를 보면 되는지 hint로 알려줍니다
//   4) 자주 쓰는 값은 버튼으로, 그 밖의 값은 직접 입력으로 받습니다
//
// 상품 상세 페이지(/products/[id])는 여기서 저장한 값만 보여 줍니다. 비운 칸은 상세에서 빠집니다.

export const CATEGORIES = [
  { value: 'produce', label: '농산물', hint: '배·사과처럼 밭에서 거둔 그대로 파는 것' },
  { value: 'set', label: '선물세트', hint: '여러 가지를 한 상자에 담아 파는 것' },
  { value: 'base', label: '가공식품', hint: '배즙·농축액처럼 만들어서 파는 것' },
]

// 부가세 구분(products.tax_type). 손질하지 않은 농산물은 면세, 주스·농축액 같은 가공품은 과세입니다.
// 틀린 기본값은 신고 자료를 조용히 틀리게 하므로 미리 고르지 않습니다. 모르면 비워 두고(미지정) 관리자가 정합니다.
export const TAX_TYPES = [
  { value: 'tax_free', label: '면세' },
  { value: 'taxable', label: '과세' },
  { value: '', label: '잘 모르겠어요' },
]
const TAX_HINTS = {
  produce: '거둔 그대로이거나 말리기·썰기·냉동처럼 간단히 손질만 한 농산물은 보통 면세예요.',
  set: '면세 농산물만 담았으면 보통 면세예요. 가공식품이 섞였으면 과세일 수 있어요.',
  base: '배즙·농축액·잼처럼 만든 식품은 보통 과세예요.',
}
export const taxHint = (category) => `${TAX_HINTS[category] ?? ''} 모르면 비워 두세요. 관리자가 확인해 정해요.`.trim()
/** 'taxable' | 'tax_free' 말고는 모두 미지정(null)입니다. */
export const toTaxType = (value) => (value === 'taxable' || value === 'tax_free' ? value : null)

// 판매 단위(product_options). 한 상품을 3kg·5kg·10kg처럼 여러 단위로, 단위마다 가격·수량을 따로 팝니다.
// 상품마다 기준은 하나(무게·개수·용량)만 고릅니다. 그래야 kg당·개당 가격을 비교할 수 있습니다.
// 섞어 팔려면 상품을 따로 올립니다.
export const UNIT_BASES = [
  { value: 'weight', label: '무게로 팔기', units: ['kg', 'g'], quick: ['3kg', '5kg', '10kg'] },
  { value: 'count', label: '개수로 팔기', units: ['개', '과', '봉', '팩', '단', '병', '포', '박스'], quick: ['10개', '20개', '30개'] },
  { value: 'volume', label: '용량으로 팔기', units: ['ml', 'L'], quick: ['500ml', '1L'], baseOnly: true },
]
/** 자주 쓰는 단위 버튼. 곡류는 무게 단위가 다릅니다. */
export const quickUnits = (base, kind) => (base === 'weight' && kind === 'grain' ? GRAIN_QUICK : UNIT_BASES.find((b) => b.value === base)?.quick ?? [])
export const unitBases = (category) => UNIT_BASES.filter((b) => !b.baseOnly || category === 'base')
export const baseOfUnit = (unit) => UNIT_BASES.find((b) => b.units.includes(unit))?.value ?? null
export const MAX_OPTIONS = 10
export const MAX_AMOUNT = 100_000
export const NOTE_MAX = 30

/** '7.5', 'kg' → '7.5kg' (화면·주문 기록에 남는 이름) */
export const optionLabel = ({ amount, unit }) => `${Number(amount)}${unit}`
/** '5kg' → { amount: '5', unit: 'kg' } */
export const parseLabel = (label) => {
  const m = String(label ?? '').match(/^\s*(\d+(?:\.\d+)?)\s*([^\d\s(]+)/)
  return m ? { amount: m[1], unit: m[2] } : { amount: '', unit: '' }
}
export const emptyOption = (base = 'weight', amount = '') => ({
  id: null,
  amount,
  unit: UNIT_BASES.find((b) => b.value === base).units[0],
  note: '',
  price: '',
  stock: 10,
})

// 화면 검사용. 서버(sellerProducts.toOptions)도 같은 기준으로 다시 봅니다.
export const amountError = (o) =>
  !/^\d+(\.\d{1,3})?$/.test(String(o.amount).trim()) || !(Number(o.amount) > 0) ? '양을 숫자로 적어 주세요' : ''
export const priceError = (o) => (!(Number(String(o.price).replace(/[^0-9]/g, '')) > 0) ? '가격을 적어 주세요' : '')
export const optionsValid = (options) => options.length > 0 && options.every((o) => !amountError(o) && !priceError(o))

const won = (n) => `${Math.round(n).toLocaleString('ko-KR')}원`

// 무게 상품의 단위당 가격 기준. 판매자가 상품마다 고릅니다(깻잎·견과처럼 가벼운 상품은 100g당이 읽기 쉬움).
// product_facts.extra.price_basis에 저장하고, 없으면 kg당입니다.
export const WEIGHT_PRICE_BASES = [
  { value: 'kg', label: 'kg당' },
  { value: '100g', label: '100g당' },
]
export const DEFAULT_PRICE_BASIS = 'kg'
export const toPriceBasis = (value) => (WEIGHT_PRICE_BASES.some((b) => b.value === value) ? value : DEFAULT_PRICE_BASIS)

/**
 * 기준 단위당 가격. 무게는 kg당(판매자가 고르면 100g당), 용량은 100ml당, 개수는 개(과·봉…)당.
 * 이미 기준 단위(1kg·100g, 1개)면 가격과 같아 null을 돌려줍니다.
 */
export function perUnitPrice({ amount, unit, price, basis }) {
  const a = Number(amount)
  const p = Number(price)
  if (!(a > 0 && p > 0)) return null
  const base = baseOfUnit(unit)
  if (base === 'weight') {
    const g = unit === 'g' ? a : a * 1000
    if (toPriceBasis(basis) === '100g') return g === 100 ? null : `100g당 ${won((p / g) * 100)}`
    return g === 1000 ? null : `kg당 ${won((p / g) * 1000)}`
  }
  if (base === 'volume') {
    const ml = unit === 'L' ? a * 1000 : a
    return ml === 100 ? null : `100ml당 ${won((p / ml) * 100)}`
  }
  if (base === 'count') return a === 1 ? null : `${unit}당 ${won(p / a)}`
  return null
}

export const STORAGE_TYPES = ['실온', '냉장', '냉동']

// 상세 페이지 사진 자리. 판매하려면 어느 칸이든 1장은 있어야 하고, 넣은 사진만 이 순서로 갤러리에 나옵니다.
// slot은 DB enum image_slot 값입니다.
export const PHOTO_SLOTS = [
  { slot: 'hero', label: '대표 사진' },
  { slot: 'texture', label: '단면·속살' },
  { slot: 'contents', label: '상자 구성' },
  { slot: 'farm', label: '농장·밭' },
  { slot: 'usage', label: '먹는 모습' },
]
// 상품 설명 맨 위에 통으로 보이는 세로로 긴 상세 이미지(0018). 갤러리에는 넣지 않고, 선택 항목입니다.
export const DETAIL_IMAGE_SLOT = 'detail'
export const PHOTO_LABELS = Object.fromEntries([...PHOTO_SLOTS.map((p) => [p.slot, p.label]), [DETAIL_IMAGE_SLOT, '상세 이미지']])

// AI가 붙이는 태그는 상품 종류(과일·채소·선물세트·가공식품)별 목록에서만 고릅니다. 목록: src/data/tags.js
export { tagsFor } from '@/data/tags.js'

// 농산물·선물세트 — 어르신이 직접 올리는 경로입니다. 법으로 더 묻는 건 보관법 하나뿐입니다.
// '알려줄 점'은 상품 메모와 겹쳐 메모 한 칸으로 합쳤습니다.
const PRODUCE_LEGAL = [
  {
    key: 'storage_type',
    label: '어떻게 보관하나요?',
    required: true,
    choices: STORAGE_TYPES,
    hint: '손님에게 보관법을 알려줘야 해요.',
  },
]

const SET_LEGAL = [
  ...PRODUCE_LEGAL,
  {
    key: 'composition',
    label: '무엇이 들었나요?',
    required: false,
    textarea: true,
    placeholder: '예) 배 5kg(8~10과) + 사과 3kg(9~11과)',
  },
]

// 가공식품은 법으로 적어야 할 것이 더 많습니다.
// 다만 품목보고번호가 있다는 건 이미 제조 신고를 한 사업자라는 뜻이라,
// 농산물 경로만큼 단순하게 만들 수는 없습니다. 대신 어디를 보면 되는지 알려줍니다.
const BASE_LEGAL = [
  {
    key: 'food_type',
    label: '식품 종류',
    required: true,
    placeholder: '예) 과·채가공품',
    hint: '제품 포장 뒷면 표시사항에 적혀 있어요.',
  },
  {
    key: 'item_report_no',
    label: '품목보고번호',
    required: true,
    placeholder: '예) 20261234567890',
    hint: '포장 뒷면에 있는 긴 숫자예요.',
  },
  {
    key: 'ingredients',
    label: '무엇으로 만들었나요?',
    required: true,
    textarea: true,
    placeholder: '예) 유자 58%, 설탕, 정제수',
    hint: '많이 들어간 순서대로 적어 주세요.',
  },
  {
    key: 'consume_by_rule',
    label: '얼마나 두고 먹을 수 있나요?',
    required: true,
    placeholder: '예) 만든 날로부터 12개월',
    hint: '예전에 쓰던 유통기한이 아니라 소비기한이에요.',
  },
  {
    key: 'storage_type',
    label: '어떻게 보관하나요?',
    required: false,
    choices: STORAGE_TYPES,
  },
  {
    // 가공식품의 알레르기 표시는 법정 표시라 메모와 따로 받습니다. 포장에 적힌 그대로 옮깁니다.
    key: 'safety_notice',
    label: '알레르기·주의 표시',
    required: false,
    textarea: true,
    placeholder: '예) 대두 함유 / 개봉 후 냉장 보관',
    hint: '포장에 적힌 그대로 옮겨 주세요.',
  },
]

export const legalFields = (category) =>
  category === 'base' ? BASE_LEGAL : category === 'set' ? SET_LEGAL : PRODUCE_LEGAL

// 비어 있는 필수 항목의 라벨을 돌려줍니다. DB 트리거와 같은 기준입니다.
export const missingLegal = (category, values) =>
  legalFields(category)
    .filter((f) => f.required && !String(values[f.key] ?? '').trim())
    .map((f) => f.label)

// 상세 페이지에 보이는 선택 항목. 비워도 판매할 수 있고, 비운 칸은 상세에서 빠집니다.
// 키가 곧 product_facts 컬럼 이름입니다.
export const DETAIL_FIELDS = [
  {
    key: 'cultivation',
    label: '어떻게 키웠나요?',
    choices: ['노지 재배', '시설 재배', '수경 재배'],
    placeholder: '직접 적기 예) 노지 재배 · 해풍',
    produceOnly: true,
  },
  {
    key: 'shelf_life_days',
    label: '받고 며칠 안에 드시면 좋나요?',
    choices: ['3', '7', '14', '30'],
    suffix: '일',
    numeric: true,
    placeholder: '직접 적기 (숫자만)',
    produceOnly: true,
  },
  {
    key: 'storage_temp',
    label: '보관 온도·방법',
    placeholder: '예) 0~4℃, 하나씩 신문지에 싸서',
  },
  {
    key: 'grade',
    label: '등급',
    choices: ['특', '상', '보통'],
    placeholder: '직접 적기',
    produceOnly: true,
  },
  {
    key: 'certification',
    label: '인증',
    placeholder: '예) GAP 인증 제12345호 / 무농약 인증',
    hint: '인증서가 있을 때만 적어 주세요. 소개 문구에 유기농·무농약 같은 말은 여기 적은 인증이 있어야 쓸 수 있어요.',
  },
]
export const detailFields = (category) => DETAIL_FIELDS.filter((f) => !(f.produceOnly && category === 'base'))

// ── 농산물 안의 종류(과일·채소·곡류) ──
// DB 분류(product_category)는 그대로 두고 product_facts.extra.kind에 저장합니다. 손님 목록의 과일·채소·곡류 필터가 씁니다.
// 종류마다 묻는 것이 조금 다릅니다: 과일은 당도, 곡류는 생산연도·도정일(양곡 표시 항목).
export const PRODUCE_KINDS = [
  { value: 'fruit', label: '과일', hint: '배·사과·딸기처럼' },
  { value: 'veg', label: '채소', hint: '배추·고추·버섯처럼' },
  { value: 'grain', label: '곡류', hint: '쌀·현미·콩·잡곡처럼' },
]
export const toKind = (value) => (PRODUCE_KINDS.some((k) => k.value === value) ? value : '')
// 곡류는 10kg·20kg 포대로 많이 팝니다.
export const GRAIN_QUICK = ['1kg', '4kg', '10kg', '20kg']

// 종류에 따라 사진 칸 이름을 바꿔 무엇을 찍을지 알려 줍니다. (저장 자리 slot은 같습니다)
const KIND_PHOTO_LABELS = {
  grain: { texture: '낟알 가까이', farm: '논·도정하는 곳', contents: '포대·포장' },
}
export const photoSlotsFor = (kind) => PHOTO_SLOTS.map((p) => ({ ...p, label: KIND_PHOTO_LABELS[kind]?.[p.slot] ?? p.label }))

// 쌀은 도정한 날을 꼭 알려야 합니다(양곡관리법 표시 사항). 콩·팥 같은 잡곡은 생산연도만 묻습니다.
const RICE_NAME = /쌀|백미|현미|흑미|미곡/
export const isRice = (name) => RICE_NAME.test(String(name ?? ''))
export const MILLED_ON_ORDER = '주문받고 도정'
export const thisYear = () => new Date().getFullYear()
export const yearChoices = () => [String(thisYear()), String(thisYear() - 1)]
export const BRIX_MAX = 40

// 종류별 칸. 화면(SellerWizard)과 서버(sellerProducts.toRows)가 같이 봅니다.
export const KIND_FIELDS_MAX = { variety: 30, milled_on: 20 }

/** 종류별로 판매 전에 꼭 채울 칸. 비어 있는 칸 이름을 돌려줍니다. (서버도 같은 기준) */
export function missingKindFields({ category, kind, name, production_year: year, milled_on: milled }) {
  if (category !== 'produce' || kind !== 'grain') return []
  const missing = []
  if (!String(year ?? '').trim()) missing.push('생산연도')
  if (isRice(name) && !String(milled ?? '').trim()) missing.push('도정일')
  return missing
}

// ── 사진·글 블록 ──
// 상세 페이지 소개 글 아래에 사진 1장 + 글을 번갈아 보여 줍니다(지그재그). product_facts.extra.blocks에 저장합니다.
export const MAX_BLOCKS = 5
export const BLOCK_TITLE_MAX = 30
export const BLOCK_TEXT_MAX = 400
export const BLOCK_TOPICS = ['이렇게 키웠어요', '이렇게 골라 보내요', '이렇게 드세요']
export const emptyBlock = (title = '') => ({ image: '', title, text: '' })
/** 화면 값 → 저장할 블록. 사진도 글도 없는 블록은 뺍니다. */
export const cleanBlocks = (blocks) =>
  (Array.isArray(blocks) ? blocks : [])
    .map((b) => ({
      image: String(b?.image ?? '').trim(),
      title: String(b?.title ?? '').trim().slice(0, BLOCK_TITLE_MAX),
      text: String(b?.text ?? '').trim().slice(0, BLOCK_TEXT_MAX),
    }))
    .filter((b) => b.image || b.text)
    .slice(0, MAX_BLOCKS)

export const emptyValues = () => ({
  name: '',
  category: 'produce',
  kind: '',
  options: [emptyOption('weight', '5')],
  price_basis: DEFAULT_PRICE_BASIS,
  harvest_note: '',
  seller_note: '',
  tax_type: '',
  variety: '',
  brix: '',
  production_year: '',
  milled_on: '',
  blocks: [],
})

/**
 * 저장할 extra(product_facts.extra). 서버 저장과 미리보기가 같이 씁니다.
 * 블록 사진 주소는 서버에서 따로 검사합니다(우리 버킷 주소만).
 */
export function kindExtra(form) {
  const produce = form.category === 'produce'
  const kind = produce ? toKind(form.kind) : ''
  const brix = Number(String(form.brix ?? '').replace(/[^0-9.]/g, ''))
  const extra = {
    kind: kind || undefined,
    variety: produce ? String(form.variety ?? '').trim().slice(0, KIND_FIELDS_MAX.variety) || undefined : undefined,
    brix: kind === 'fruit' && brix > 0 && brix <= BRIX_MAX ? Math.round(brix * 10) / 10 : undefined,
    milled_on: kind === 'grain' ? String(form.milled_on ?? '').trim().slice(0, KIND_FIELDS_MAX.milled_on) || undefined : undefined,
  }
  const blocks = cleanBlocks(form.blocks)
  if (blocks.length) extra.blocks = blocks
  return Object.fromEntries(Object.entries(extra).filter(([, v]) => v !== undefined))
}

/** 곡류 생산연도 (product_facts.production_year 컬럼). 올해·작년 근처만 받습니다. */
export function toProductionYear(form) {
  if (form.category !== 'produce' || toKind(form.kind) !== 'grain') return null
  const y = Number(String(form.production_year ?? '').replace(/[^0-9]/g, ''))
  return y >= 2000 && y <= thisYear() + 1 ? y : null
}
