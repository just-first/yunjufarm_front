// 윤주 프리미엄 과일 농축액 베이스 (출처: 윤주 홈페이지 '프리미엄 과일 농축액 베이스' 상품 목록, 사진은 윤주 제공)
// 가격(개당 31,000원)과 1~10개 구매 제한은 팀 결정값입니다. 맛·보관법·소비기한 등 나머지는 화면 구성을 위한 예시입니다.
export const CONCENTRATE_DESC = '과육 함량과 천연 향료 사용으로 과일 본연의 풍미가 풍부하며, 대용량 제조가 가능해요.'

const MAKER = '윤주(주)농업회사법인 — 직접 만드는 과일 음료 베이스'

const base = (id, name, image, summary, taste, dishes) => ({
  product: {
    id,
    name: `${name} 1.9kg`,
    image,
    category: '가공품',
    maker: MAKER,
    stamp: '윤주 직접 제조',
    origin: '충남 천안 · 윤주 제조',
    season: '연중',
    price: 31000,
    unit: '1개',
    options: ['1개'],
    summary,
    description: `${CONCENTRATE_DESC} 물이나 탄산수에 섞어 에이드·아이스티로 즐겨 보세요.`,
    storage: '개봉 전에는 서늘한 실온에, 개봉 후에는 뚜껑을 닫아 냉장 보관하세요.',
    tags: ['과일 농축액', '카페용', '에이드', '대용량'],
  },
  detail: {
    harvest: '주문 후 출고 (제조일자는 용기에 표기)',
    taste,
    cultivation: '과일 농축액 가공품',
    storageType: '냉장',
    storageTemp: '개봉 후 0~10℃',
    shelfLifeDays: 180,
    dishes,
    stock: 50,
    maxQty: 10, // 한 번에 1~10개까지 주문
    priceUpdatedAt: '2026-10-31',
  },
})

const items = [
  base('toktok-peach', '[윤주톡톡] 복숭아베이스', '/images/toktok-peach.jpg', '달콤한 복숭아 향이 가득한 음료 베이스', '복숭아 과육의 진한 단맛', ['복숭아 아이스티', '복숭아 에이드', '스무디']),
  base('toktok-grapefruit', '[윤주톡톡] 자몽베이스', '/images/toktok-grapefruit.jpg', '쌉싸름하고 상큼한 자몽 음료 베이스', '자몽 특유의 산뜻한 쌉쌀함', ['자몽 에이드', '자몽 허니 블랙티', '자몽 소다']),
  base('toktok-yuza', '[윤주톡톡] 유자베이스', '/images/toktok-yuza.jpg', '향긋한 유자 음료 베이스', '유자 껍질의 향긋함과 새콤함', ['유자차', '유자 에이드', '유자 소다']),
  base('toktok-lemon', '[윤주톡톡] 레몬베이스', '/images/toktok-lemon.jpg', '깔끔하게 상큼한 레몬 음료 베이스', '레몬의 깔끔한 산미', ['레모네이드', '레몬티', '레몬 하이볼']),
  base('toktok-passionfruit', '[윤주톡톡] 패션후르츠베이스', '/images/toktok-passionfruit.jpg', '씨까지 톡톡 씹히는 패션후르츠 베이스', '열대과일의 새콤달콤함', ['패션후르츠 에이드', '요거트 스무디', '빙수 토핑']),
  base('base-green-grape', '청포도베이스', '/images/base-green-grape.jpg', '청량한 청포도 음료 베이스', '청포도의 청량한 단맛', ['청포도 에이드', '청포도 스무디', '청포도 소다']),
  base('base-strawberry', '딸기베이스', '/images/base-strawberry.jpg', '진한 딸기 과육 음료 베이스', '딸기 과육의 진한 단맛', ['딸기 라떼', '딸기 에이드', '딸기 스무디']),
]

export const concentrates = items.map((i) => i.product)

export const concentrateDetails = Object.fromEntries(items.map((i) => [i.product.id, i.detail]))
