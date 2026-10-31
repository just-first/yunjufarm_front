// 상품 상세 페이지의 규격화된 고정 항목입니다. (docs/PRD.md 화면 2 · 상품 상세)
// 모든 값은 화면 구성을 위한 예시 데이터입니다. 실제 판매 정보로 교체해주세요.
// 값이 null인 항목은 화면에 '입력 예정' 자리로 표시됩니다.

import { concentrateDetails } from './concentrates.js'
import { juiceDetails } from './juices.js'

const DEFAULT_DETAIL = {
  priceUpdatedAt: '2026-10-27', // 판매자가 가격을 마지막으로 바꾼 날
  stock: 20, // 0이면 품절 표시 + 구매 버튼 비활성화
  grade: null, // 등급 (예: 특, 상)
  certification: null, // 인증 정보 (예: GAP 인증번호)
  packaging: '친환경 종이 박스 + 완충재',
  optionPrices: {}, // { '5kg': 19900 } 처럼 옵션별 가격. 없으면 기준 규격 가격만 보입니다.
}

const details = {
  potato: {
    harvest: '수확 후 저온 저장고 보관, 주문 시 선별',
    taste: '분이 많아 포슬포슬하고 담백함',
    cultivation: '노지 재배 · 해풍',
    storageType: '실온',
    storageTemp: '7~10℃ 서늘하고 어두운 곳',
    shelfLifeDays: 30,
    dishes: ['찐감자', '감자조림', '감자전'],
    stock: 42,
  },
  'sweet-potato': {
    harvest: '수확 후 2주 숙성, 주문 시 선별',
    taste: '당도가 높고 속이 촉촉함',
    cultivation: '노지 재배 · 황토밭',
    storageType: '실온',
    storageTemp: '12~15℃ (냉장 보관 금지)',
    shelfLifeDays: 30,
    dishes: ['군고구마', '고구마맛탕', '고구마라떼'],
    stock: 35,
  },
  lettuce: {
    harvest: '발송 당일 아침 수확',
    taste: '아삭하고 쌉싸름한 맛이 적음',
    cultivation: '시설 재배 · 천적 방제',
    storageType: '냉장',
    storageTemp: '0~4℃ 채소칸',
    shelfLifeDays: 4,
    dishes: ['쌈', '겉절이', '샐러드'],
  },
  perilla: {
    harvest: '발송 당일 아침 수확',
    taste: '향이 진하고 잎이 부드러움',
    cultivation: '시설 재배',
    storageType: '냉장',
    storageTemp: '0~4℃ 채소칸, 세워서 보관',
    shelfLifeDays: 5,
    dishes: ['깻잎쌈', '깻잎장아찌', '깻잎전'],
  },
  pear: {
    harvest: '수확 후 저온 저장, 주문 시 선별',
    taste: '과즙이 풍부하고 육질이 단단함',
    cultivation: '노지 재배 · 봉지 씌움',
    storageType: '냉장',
    storageTemp: '0~4℃, 하나씩 감싸서 보관',
    shelfLifeDays: 30,
    dishes: ['생과', '배숙', '배즙'],
    optionPrices: { '5kg': 39000 },
    stock: 12,
  },
  apple: {
    harvest: '완숙 후 수확, 주문 시 선별',
    taste: '새콤달콤하고 아삭함',
    cultivation: '노지 재배',
    storageType: '냉장',
    storageTemp: '0~4℃, 다른 과일과 분리',
    shelfLifeDays: 30,
    dishes: ['생과', '사과잼', '샐러드'],
    stock: 3,
  },
  strawberry: {
    harvest: '발송 당일 새벽 수확',
    taste: '향이 진하고 과육이 단단함',
    cultivation: '시설 재배 · 수경',
    storageType: '냉장',
    storageTemp: '0~4℃, 씻지 않은 상태로',
    shelfLifeDays: 3,
    dishes: ['생과', '딸기청', '딸기라떼'],
    stock: 0, // 제철(12월~) 전이라 품절 예시
  },
  'cherry-tomato': {
    harvest: '완숙 직전 수확',
    taste: '단맛과 산미가 조화로움',
    cultivation: '시설 재배',
    storageType: '냉장',
    storageTemp: '후숙 후 4~8℃',
    shelfLifeDays: 7,
    dishes: ['생과', '카프레제', '토마토 마리네이드'],
  },
  onion: {
    harvest: '수확 후 건조, 주문 시 선별',
    taste: '매운맛이 적고 단맛이 좋음',
    cultivation: '노지 재배 · 해풍',
    storageType: '실온',
    storageTemp: '통풍이 잘 되는 그늘',
    shelfLifeDays: 30,
    dishes: ['양파볶음', '양파장아찌', '카레'],
  },
  cucumber: {
    harvest: '발송 전날 수확',
    taste: '껍질이 얇고 아삭함',
    cultivation: '시설 재배',
    storageType: '냉장',
    storageTemp: '10℃ 안팎 채소칸, 세워서 보관',
    shelfLifeDays: 7,
    dishes: ['오이무침', '오이냉국', '오이소박이'],
  },
}

export const getProductDetail = (id) => ({ ...DEFAULT_DETAIL, ...(details[id] ?? concentrateDetails[id] ?? juiceDetails[id]) })
