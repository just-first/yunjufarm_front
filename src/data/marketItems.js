// KAMIS 소매 시세를 모을 원물 목록입니다. 상품 상세의 "시세 안내"와 메인의 시세 섹션이 씁니다.
//
// produce   : 우리 쪽 원물 이름. products.produce_item · recipes · market_prices에 같은 값을 씁니다.
// itemName  : KAMIS 품목명. 부류(식량·채소·과일)를 몰라도 되게 이름으로 찾습니다.
// kinds     : 품종이 여러 개면 앞에 있는 것을 먼저 고릅니다(없으면 '상품' 등급 중 첫 번째).
// productIds: src/data/products.js의 상품 id
//
// 원물을 추가하려면 여기에 한 줄 넣으면 다음 수집부터 반영됩니다.
// KAMIS 품목명은 kamis.or.kr → 가격정보 → 소매가격 화면의 이름과 같습니다.

export const MARKET_ITEMS = [
  { produce: '배', itemName: '배', kinds: ['신고'], productIds: ['pear'] },
  { produce: '사과', itemName: '사과', kinds: ['후지', '홍로'], productIds: ['apple'] },
  { produce: '딸기', itemName: '딸기', kinds: [], productIds: ['strawberry'] },
  { produce: '방울토마토', itemName: '방울토마토', kinds: [], productIds: ['cherry-tomato'] },
  { produce: '감자', itemName: '감자', kinds: ['수미'], productIds: ['potato'] },
  { produce: '고구마', itemName: '고구마', kinds: ['밤'], productIds: ['sweet-potato'] },
  { produce: '양파', itemName: '양파', kinds: [], productIds: ['onion'] },
  { produce: '오이', itemName: '오이', kinds: ['다다기', '가시'], productIds: ['cucumber'] },
  { produce: '상추', itemName: '상추', kinds: ['청', '적'], productIds: ['lettuce'] },
  { produce: '깻잎', itemName: '깻잎', kinds: [], productIds: ['perilla'] },
]

// 위 원물이 들어 있는 KAMIS 부류. 100 식량작물 · 200 채소류 · 400 과일류
export const KAMIS_CATEGORIES = ['100', '200', '400']

export const marketItemOf = (productId) => MARKET_ITEMS.find((m) => m.productIds.includes(productId)) ?? null
