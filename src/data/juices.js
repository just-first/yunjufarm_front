// 윤주 과일즙 (출처: 윤주 '배즙 세트' 상품 소개 — 상품명·구성·설명·태그)
// 구성별 가격·재고·소비기한·맛 등은 화면 구성을 위한 예시 값입니다. 실제 판매 정보로 교체해주세요.
export const JUICE_DESC = '천안 성환에서 자란 명품 배로 만든 100% 배즙 그대로의 건강한 맛'

export const juices = [
  {
    id: 'juice-pear',
    name: '프리미엄 도라지 배즙 선물 세트',
    image: '/images/juice-pear-glass.png',
    // 상세 페이지에서 5초마다 넘어가는 사진들
    gallery: [
      { src: '/images/juice-pear-glass.png', label: '배즙 한 잔' },
      { src: '/images/juice-pear.png', label: '도라지 배즙 파우치' },
      { src: '/images/pear.jpg', label: '성환 배' },
    ],
    detailImage: '/images/juice-pear-detail.png',
    category: '가공품',
    maker: '윤주(주)농업회사법인 — 성환 배로 직접 만드는 배즙',
    stamp: '윤주 직접 제조',
    origin: '충남 천안 성환 · 윤주 제조',
    season: '연중',
    price: 29000, // 25개 기준 (예시)
    unit: '25개',
    options: ['25개', '50개', '100개'],
    summary: '성환 배로 만든 100% 배즙에 친환경 도라지를 더했어요',
    description:
      '천안 성환에서 자란 명품 배로 만든 100% 배즙 그대로의 건강한 맛. 황토질 토양과 깨끗한 해풍, 큰 일교차 속에서 자란 당도 높은 성환 배로 착즙하여 만들었습니다. 친환경 도라지 제품이 첨가되어 무색소, 인공 감미료 없이 자연 그대로의 달콤함과 신선함을 담았습니다.',
    storage: '직사광선을 피해 서늘한 실온에 보관하고, 개봉한 포는 바로 드세요.',
    tags: ['명품배즙', '성환배', '도라지즙', '친환경도라지', '선물세트', '명절선물세트', '천안선물세트', '과일즙'],
  },
]

export const juiceDetails = {
  'juice-pear': {
    harvest: '성환 배 수확 후 착즙 (제조일자는 상자에 표기)',
    taste: '성환 배의 높은 당도와 도라지의 은은한 쌉싸름함',
    cultivation: '과일즙 가공품 · 무색소 · 인공 감미료 무첨가',
    storageType: '실온',
    storageTemp: '서늘하고 그늘진 곳',
    shelfLifeDays: 365,
    dishes: ['따뜻하게 데워 마시기', '배즙 젤리', '배즙 얼음'],
    optionPrices: { '50개': 52000, '100개': 98000 }, // 예시
    stock: 40,
    maxQty: 10, // 한 번에 1~10세트까지 주문
    priceUpdatedAt: '2026-10-31',
  },
}
