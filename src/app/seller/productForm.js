// 상품 등록 폼의 항목 정의.
//
// 컬럼 이름은 docs/db-schema.md의 product_facts에 맞췄습니다.
// required: true인 항목은 법정 표시 항목(상품정보제공고시·식품 등의 표시·광고에 관한 법률)이고,
// 비우면 DB의 products_publishable 트리거가 판매 시작을 막습니다.
//
// 설계 기준은 "농사짓는 어르신이 혼자 올릴 수 있는가"입니다. 그래서
//   1) 상품마다 안 바뀌는 항목은 판매자 설정에서 가져옵니다 (src/data/sellerProfile.js)
//   2) 이미 받은 값으로 채울 수 있으면 다시 묻지 않습니다 (내용량 = 한 상자 무게)
//   3) 법률 용어 대신 쉬운 말로 묻고, 어디를 보면 되는지 hint로 알려줍니다
//   4) 자유 입력보다 버튼 선택을 씁니다

export const CATEGORIES = [
  { value: 'produce', label: '농산물', hint: '배·사과처럼 밭에서 거둔 그대로 파는 것' },
  { value: 'set', label: '선물세트', hint: '여러 가지를 한 상자에 담아 파는 것' },
  { value: 'base', label: '가공식품', hint: '배즙·농축액처럼 만들어서 파는 것' },
]

export const UNITS = ['1kg', '3kg', '5kg', '7.5kg', '10kg', '1.9kg', '10개']

export const STORAGE_TYPES = ['실온', '냉장', '냉동']

// 농산물·선물세트 — 어르신이 직접 올리는 경로입니다. 추가로 묻는 건 보관법 하나뿐입니다.
const PRODUCE_LEGAL = [
  {
    key: 'storage_type',
    label: '어떻게 보관하나요?',
    required: true,
    choices: STORAGE_TYPES,
    hint: '손님에게 보관법을 알려줘야 해요.',
  },
  {
    key: 'safety_notice',
    label: '알려줄 점',
    required: false,
    textarea: true,
    placeholder: '예) 받으시면 바로 냉장고에 넣어 주세요',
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
    key: 'safety_notice',
    label: '알려줄 점',
    required: false,
    textarea: true,
    placeholder: '예) 대두 들어감 / 딴 뒤에는 냉장 보관',
  },
]

export const legalFields = (category) =>
  category === 'base' ? BASE_LEGAL : category === 'set' ? SET_LEGAL : PRODUCE_LEGAL

// 비어 있는 필수 항목의 라벨을 돌려줍니다. DB 트리거와 같은 기준입니다.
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

// 법정 항목인 '내용량'은 이미 받은 '한 상자 무게'와 같은 값이라 따로 묻지 않습니다.
export const toFacts = (form, legal, inherited) => ({
  ...inherited,
  ...legal,
  net_weight: form.unit,
  harvest_note: form.harvest_note,
  seller_note: form.seller_note,
})
