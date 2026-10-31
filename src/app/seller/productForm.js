// 상품 등록 폼의 항목 정의.
//
// 컬럼 이름과 필수 여부를 docs/db-schema.md의 product_facts에 맞췄습니다.
// 법정 항목(상품정보제공고시·식품 등의 표시·광고에 관한 법률)은 required: true이고,
// 이걸 채우지 않으면 DB의 products_publishable 트리거가 판매 시작을 막습니다.
//
// 화면과 DB가 어긋나지 않도록 항목을 한곳에 모았습니다. 법이 바뀌면 이 파일만 고칩니다.

export const CATEGORIES = [
  { value: 'produce', label: '농산물', hint: '배·사과처럼 손질 없이 그대로 파는 것' },
  { value: 'set', label: '선물세트', hint: '여러 과일을 한 상자에 담아 파는 것' },
  { value: 'base', label: '가공식품', hint: '농축액·배즙처럼 가공해서 파는 것' },
]

export const UNITS = ['1kg', '3kg', '5kg', '7.5kg', '10kg', '1.9kg', '10개']

export const STORAGE_TYPES = ['실온', '냉장', '냉동']

// 1단계 — 판매자가 바로 채우는 것. 여기까지만 쓰면 '작성 중'으로 저장됩니다.
export const BASIC_FIELDS = [
  { key: 'name',   label: '상품 이름', required: true, placeholder: '예) 성환 배' },
  { key: 'price',  label: '가격 (원)', required: true, numeric: true, placeholder: '예) 39000' },
]

// 2단계 — 판매를 시작하려면 반드시 필요한 법정 항목.
// 카테고리에 따라 묶음이 달라집니다.
const COMMON_LEGAL = [
  { key: 'origin',           label: '원산지',            required: true,  placeholder: '예) 충남 천안 성환' },
  { key: 'net_weight',       label: '내용량',            required: true,  placeholder: '예) 5kg' },
  { key: 'producer',         label: '생산자 · 제조원',     required: true,  placeholder: '예) 성환 배 농가' },
  { key: 'producer_address', label: '소재지',            required: false, placeholder: '예) 충남 천안시 서북구…' },
  { key: 'quantity',         label: '수량 · 개수 · 크기',   required: false, placeholder: '예) 8~10과' },
  { key: 'safety_notice',    label: '주의사항',           required: false, textarea: true,
    placeholder: '알레르기 유발 물질, 개봉 후 보관법 등' },
  { key: 'consumer_phone',   label: '소비자상담 전화',      required: false,
    placeholder: '비우면 내 연락처가 쓰입니다' },
]

const PRODUCE_LEGAL = [
  { key: 'storage_type',    label: '보관방법',  required: true,  choices: STORAGE_TYPES },
  { key: 'storage_temp',    label: '보관온도',  required: false, placeholder: '예) 0~4℃ 채소칸' },
  { key: 'production_year', label: '생산연도',  required: false, numeric: true, placeholder: '예) 2026' },
  { key: 'grade',           label: '등급',     required: false, placeholder: '예) 특' },
]

const SET_LEGAL = [
  ...PRODUCE_LEGAL,
  { key: 'composition', label: '상품 구성', required: false, textarea: true,
    placeholder: '예) 배 5kg(8~10과) + 사과 3kg(9~11과)' },
]

// 가공식품은 표시 의무가 가장 많습니다. 하나라도 비면 판매를 시작할 수 없습니다.
const BASE_LEGAL = [
  { key: 'food_type',       label: '식품의 유형',    required: true, placeholder: '예) 과·채가공품' },
  { key: 'item_report_no',  label: '품목보고번호',    required: true, placeholder: '예) 20261234567890' },
  { key: 'ingredients',     label: '원재료명 및 함량', required: true, textarea: true,
    placeholder: '예) 유자 58%, 설탕, 정제수' },
  { key: 'consume_by_rule', label: '소비기한',       required: true,
    placeholder: '예) 제조일로부터 12개월' },
  { key: 'manufactured_on', label: '제조연월일',     required: false, date: true },
  { key: 'gmo',             label: '유전자변형식품',  required: false, placeholder: '예) 해당 없음' },
  { key: 'storage_type',    label: '보관방법',       required: false, choices: STORAGE_TYPES },
]

export const legalFields = (category) => [
  ...COMMON_LEGAL,
  ...(category === 'base' ? BASE_LEGAL : category === 'set' ? SET_LEGAL : PRODUCE_LEGAL),
]

// 비어 있는 필수 항목의 라벨을 돌려줍니다. DB 트리거가 내는 메시지와 같은 기준입니다.
export const missingLegal = (category, values) =>
  legalFields(category)
    .filter((f) => f.required && !String(values[f.key] ?? '').trim())
    .map((f) => f.label)

export const emptyValues = () => ({
  name: '',
  price: '',
  unit: '5kg',
  stock: 10,
  category: 'produce',
  harvest_note: '',
  seller_note: '',
})
