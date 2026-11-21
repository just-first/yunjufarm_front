// KAMIS 소매 시세를 모을 원물 목록입니다. 상품 상세의 "시장 소매가 참고"와 생산자 센터의 '시세 비교할 농산물'이 씁니다.
//
// produce   : 우리 쪽 원물 이름. products.produce_item · recipes · market_prices에 같은 값을 씁니다.
// group     : 생산자 센터에서 원물을 고를 때 묶어 보여 주는 종류
// itemName  : KAMIS 품목명 (kamis.or.kr → 가격정보 → 소매가격 화면의 이름, 응답의 item_name)
// kinds     : 품종이 여러 개면 앞에 있는 것을 먼저 고릅니다(없으면 '상품' 등급 중 첫 번째).
//             KAMIS 품종 이름에는 포장 단위가 붙어 옵니다. 예: '20kg(햅쌀)(20kg)', '수미(노지)(100g)'
// strict    : true면 kinds의 품종만 씁니다. 국산만 비교해야 하거나(콩·땅콩·생강…) 한 KAMIS 품목을
//             여러 원물로 나눌 때(파 → 대파·쪽파, 풋고추 → 청양고추·꽈리고추) 다른 품종이 섞이지 않게.
//
// 2026-11 KAMIS 소매가(부류 100 식량 · 200 채소 · 300 특용 · 400 과일)에서 국산 비교가 되는 품목을 넣었습니다.
// 수입산만 있는 품목(바나나·파인애플·오렌지·레몬·망고·블루베리·아보카도·호두·아몬드)은 국산 농가 상품과
// 비교하면 오해가 생겨 넣지 않았습니다. 제철에만 조사되는 품목(딸기·참외·복숭아 등)은 자료가 없는 날 건너뜁니다.
// 원물을 추가하려면 여기에 한 줄 넣으면 다음 수집부터 반영됩니다.

export const MARKET_GROUPS = ['과일', '채소', '버섯', '쌀·잡곡', '견과·깨']

const item = (group, produce, itemName = produce, kinds = [], strict = false) => ({ group, produce, itemName, kinds, strict })

export const MARKET_ITEMS = [
  // 과일 (400)
  item('과일', '사과', '사과', ['후지', '홍로', '시나노골드']),
  item('과일', '배', '배', ['신고']),
  item('과일', '단감', '단감', ['부유']),
  item('과일', '감귤', '감귤', ['노지', '시설']),
  item('과일', '포도', '포도', ['캠벨얼리', '거봉'], true),
  item('과일', '샤인머스켓', '포도', ['샤인머스켓'], true),
  item('과일', '키위', '키위'),
  item('과일', '딸기'),
  item('과일', '참외'),
  item('과일', '복숭아'),
  item('과일', '수박'),
  item('과일', '멜론'),
  // 채소 (200)
  item('채소', '배추', '배추', ['가을', '봄', '여름', '월동']),
  item('채소', '알배기배추'),
  item('채소', '얼갈이배추'),
  item('채소', '양배추'),
  item('채소', '시금치'),
  item('채소', '상추', '상추', ['청', '적']),
  item('채소', '깻잎'),
  item('채소', '부추'),
  item('채소', '미나리'),
  item('채소', '갓'),
  item('채소', '열무'),
  item('채소', '무', '무', ['가을', '봄', '고랭지', '월동']),
  item('채소', '당근', '당근', ['국산'], true),
  item('채소', '감자', '감자', ['수미']),
  item('채소', '고구마', '고구마', ['밤']),
  item('채소', '양파'),
  item('채소', '대파', '파', ['대파'], true),
  item('채소', '쪽파', '파', ['쪽파'], true),
  item('채소', '마늘', '깐마늘(국산)'),
  item('채소', '생강', '생강', ['국산'], true),
  item('채소', '오이', '오이', ['다다기', '가시', '취청']),
  item('채소', '애호박', '호박', ['애호박'], true),
  item('채소', '가지'),
  item('채소', '토마토'),
  item('채소', '방울토마토', '방울토마토', ['방울토마토']),
  item('채소', '풋고추', '풋고추', ['풋고추(녹광'], true),
  item('채소', '청양고추', '풋고추', ['청양고추'], true),
  item('채소', '꽈리고추', '풋고추', ['꽈리고추'], true),
  item('채소', '붉은고추'),
  item('채소', '건고추', '건고추', ['화건', '양건']),
  item('채소', '고춧가루', '고춧가루', ['국산'], true),
  item('채소', '피망'),
  item('채소', '파프리카'),
  item('채소', '브로콜리', '브로콜리', ['국산'], true),
  // 버섯 (300)
  item('버섯', '느타리버섯', '느타리버섯', ['느타리버섯']),
  item('버섯', '팽이버섯'),
  item('버섯', '새송이버섯'),
  // 쌀·잡곡 (100)
  item('쌀·잡곡', '쌀', '쌀', ['20kg(20kg)', '10kg(10kg)', '햅쌀']),
  item('쌀·잡곡', '찹쌀', '찹쌀', ['일반계']),
  item('쌀·잡곡', '현미', '현미', ['찰현미']),
  item('쌀·잡곡', '보리쌀', '보리쌀', ['찰보리']),
  item('쌀·잡곡', '잡곡', '혼식곡', ['국산'], true),
  item('쌀·잡곡', '콩', '콩', ['흰 콩(국산)'], true),
  item('쌀·잡곡', '팥', '팥', ['붉은 팥(국산)'], true),
  item('쌀·잡곡', '녹두', '녹두', ['국산'], true),
  // 견과·깨 (300)
  item('견과·깨', '땅콩', '땅콩', ['국산'], true),
  item('견과·깨', '참깨', '참깨', ['국산'], true),
]

// 위 원물이 들어 있는 KAMIS 부류. 100 식량작물 · 200 채소류 · 300 특용작물 · 400 과일류
export const KAMIS_CATEGORIES = ['100', '200', '300', '400']

// 손님 화면의 큰 종류: 메인 '종류별로 둘러보기'와 상품 목록 필터가 씁니다.
// 원물(produce_item)의 group으로 나눕니다. 버섯은 채소, 견과·깨는 곡류로 봅니다.
export const PRODUCE_KINDS = [
  { id: 'fruit', label: '과일', groups: ['과일'] },
  { id: 'veg', label: '채소', groups: ['채소', '버섯'] },
  { id: 'grain', label: '곡류', groups: ['쌀·잡곡', '견과·깨'] },
]

/** 원물 이름 → 'fruit' | 'veg' | 'grain'. 목록에 없는 원물이면 null (농산물 전체에만 보입니다). */
export function produceKind(produceItem) {
  const group = MARKET_ITEMS.find((i) => i.produce === produceItem)?.group
  return PRODUCE_KINDS.find((k) => k.groups.includes(group))?.id ?? null
}

/** 상품이 ?category= 값에 들어가는지. produce·set·base는 상품 분류, fruit·veg·grain은 농산물의 원물 종류입니다. */
export function inCategory(product, id) {
  // 생산자가 등록할 때 고른 종류(product.kind)가 먼저, 없으면 원물로 짐작합니다.
  if (PRODUCE_KINDS.some((k) => k.id === id)) return product.category === 'produce' && (product.kind || produceKind(product.produceItem)) === id
  return product.category === id
}
