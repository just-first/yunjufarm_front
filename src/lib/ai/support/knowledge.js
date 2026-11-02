import { company } from '@/data/company.js'
import { farmers } from '@/data/farmers.js'
import { farmerNo } from '@/lib/db/ids.js'
import { getProductDetail } from '@/data/productDetails.js'
import { allProducts, formatPrice } from '@/data/products.js'
import { isInSeason } from '@/data/season.js'
import { SHIPPING_RULES, addDays, formatDay, getShippingSchedule } from '@/data/shipping.js'

// 상추봇이 답변 근거로 삼는 "사이트 정보"를 글로 만듭니다.
//
// 평소에는 retrieval.js가 질문과 관련된 블록만 골라 프롬프트에 넣습니다(RAG).
// 검색을 못 쓸 때(DB·임베딩 키 없음, 색인 전)만 buildKnowledge()로 전부 넣습니다.
//
// 화면과 같은 src/data를 읽으므로 가격·재고를 고치면 상추봇 답도 같이 바뀝니다.
// 생산자 센터(/seller)에서 올린 상품은 sellerProducts로 받아 함께 넣습니다.
// 제철·품절·발송일은 요청 시각 기준이라 호출할 때마다 새로 만듭니다.

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

const farmerOf = (id) => farmers.find((f) => f.crops.includes(id))

function priceLine(product, detail) {
  // optionPrices에 없는 옵션은 가격을 모릅니다. 기준 규격 가격으로 추정하면 틀린 금액을
  // 안내하게 되므로 상세 페이지처럼 "미정"으로 둡니다.
  const prices = product.options.map((opt) => {
    const price = opt === product.unit ? product.price : detail.optionPrices?.[opt]
    return `${opt} ${price ? formatPrice(price) : '가격 미정'}`
  })
  return prices.join(' / ')
}

function stockLine(detail) {
  if (detail.stock === 0) return '품절'
  if (detail.stock <= 5) return `남은 수량 ${detail.stock}개 (품절 임박)`
  return '구매 가능'
}

// 상세 페이지 "배송·소비기한" 카드와 같은 내용입니다. "깻잎 언제 와요?"처럼 상품을 콕 집은
// 배송 질문에 모델이 발송일·수확 방식·소비기한을 따로 조합하지 않고 그대로 답하게 묶어 둡니다.
function deliveryLine(detail, schedule) {
  const { canShipToday, ship, arrive } = schedule
  const bestBefore = addDays(arrive, detail.shelfLifeDays)
  return `- 지금 주문하면: ${canShipToday ? '오늘' : formatDay(ship)} 발송 (${detail.harvest}) → ${formatDay(arrive)} 도착 예정 → 받은 뒤 ${detail.storageType} 보관으로 ${formatDay(bestBefore)}까지 드시기 좋아요`
}

export function productBlock(product, month, schedule) {
  const d = getProductDetail(product.id)
  const farmer = farmerOf(product.id)
  const lines = [
    `### ${product.name} (상세 페이지: /products/${product.id})`,
    `- 구분: ${product.category ?? '농산물'}${product.maker ? ` · ${product.maker}` : ''}`,
    `- 산지: ${product.origin}${farmer ? ` · 생산자: ${farmer.name} (${farmer.years}년째 재배)` : ''}`,
    `- 가격: ${priceLine(product, d)} (가격 갱신일 ${d.priceUpdatedAt})`,
    `- 재고: ${stockLine(d)}${d.maxQty ? ` · 한 번에 최대 ${d.maxQty}개까지 주문` : ''}`,
    `- 제철: ${product.season} (지금 ${month}월은 ${isInSeason(product, month) ? '제철' : '제철 아님'})`,
    `- 한 줄 소개: ${product.summary}`,
    `- 설명: ${product.description}`,
    `- 맛: ${d.taste}`,
    `- 수확·출고: ${d.harvest}`,
    deliveryLine(d, schedule),
    `- 재배·가공: ${d.cultivation}`,
    `- 보관: ${d.storageType}, ${d.storageTemp}. ${product.storage}`,
    `- 받은 날부터 드시기 좋은 기간: 약 ${d.shelfLifeDays}일`,
    `- 어울리는 요리: ${d.dishes?.join(', ') ?? '정보 없음'}`,
    `- 포장: ${d.packaging}`,
    `- 태그: ${product.tags.join(', ')}`,
  ]
  if (d.grade) lines.push(`- 등급: ${d.grade}`)
  if (d.certification) lines.push(`- 인증: ${d.certification}`)
  return lines.join('\n')
}

const CATEGORY_LABELS = { produce: '농산물', set: '선물세트', base: '가공식품' }

// 생산자가 /seller에서 직접 올린 상품입니다. products 행에 options·facts가 붙어 옵니다.
// (src/lib/catalog/sellerProducts.js, 컬럼은 0003_catalog.sql과 같음)
//
// 위 productBlock과 달리 상세 페이지·맛 같은 정리된 정보가 없으므로 생산자가 적은
// 사실(product_facts)만 보여 줍니다. 비어 있는 핵심 항목은 "정보 없음"으로 남겨 두어야
// 모델이 빈칸을 지어내지 않습니다.
export function sellerProductBlock(product, month) {
  const no = farmerNo(product.farmer_id)
  const farmer = farmers.find((f) => f.id === no)
  const f = product.facts
  const prices = product.options.length
    ? product.options.map((o) => `${o.label} ${formatPrice(o.price)}${o.stock === 0 ? ' (품절)' : ''}`).join(' / ')
    : `${product.unit} ${formatPrice(product.price)}`
  const stock = product.status === 'soldout' ? '품절' : stockLine(product)

  const lines = [
    `### ${product.name} ${product.unit} (생산자 직접 등록 · 상세 페이지 준비 중이라 링크 대신 ${farmer ? `생산자 소개 /people/${farmer.id}` : '상품 목록 /products'} 안내)`,
    `- 구분: ${CATEGORY_LABELS[product.category] ?? '농산물'}`,
    `- 산지: ${f.origin ?? farmer?.region ?? '정보 없음'} · 생산자: ${f.producer ?? farmer?.name ?? '정보 없음'}`,
    `- 가격: ${prices} (가격 갱신일 ${product.price_updated_at.slice(0, 10)})`,
    `- 재고: ${stock}`,
    `- 수확·출고: ${f.harvest_note ?? '정보 없음'}`,
    `- 보관: ${[f.storage_type, f.storage_temp].filter(Boolean).join(', ') || '정보 없음'}`,
  ]
  if (f.season) lines.push(`- 제철: ${f.season} (지금 ${month}월)`)
  if (f.net_weight || f.quantity) lines.push(`- 내용량: ${[f.net_weight, f.quantity].filter(Boolean).join(', ')}`)
  if (f.shelf_life_days) lines.push(`- 받은 날부터 드시기 좋은 기간: 약 ${f.shelf_life_days}일`)
  if (f.composition) lines.push(`- 구성: ${f.composition}`)
  if (f.cultivation) lines.push(`- 재배 방식: ${f.cultivation}`)
  if (f.grade) lines.push(`- 등급: ${f.grade}`)
  if (f.certification) lines.push(`- 인증: ${f.certification}`)
  if (f.packaging) lines.push(`- 포장: ${f.packaging}`)
  if (f.food_type) lines.push(`- 식품 유형: ${f.food_type}`)
  if (f.ingredients) lines.push(`- 원재료명 및 함량: ${f.ingredients}`)
  if (f.consume_by_rule) lines.push(`- 소비기한: ${f.consume_by_rule}`)
  if (f.safety_notice) lines.push(`- 주의사항: ${f.safety_notice}`)
  // 생산자가 자유롭게 쓴 글입니다. 효능 문구가 섞여 있어도 답변 원칙 4번이 우선합니다.
  if (f.seller_note) lines.push(`- 생산자 소개글: ${f.seller_note}`)
  return lines.join('\n')
}

export function shippingBlock(now) {
  const { cutoffHour, shipWeekdays, transitDays, fee, freeOver } = SHIPPING_RULES
  const { canShipToday, ship, arrive } = getShippingSchedule(now)
  return [
    '## 배송',
    `- 발송 요일: ${shipWeekdays.map((d) => WEEKDAYS[d]).join('·')}요일 (금·토·일은 발송하지 않습니다. 주말 동안 택배 창고에서 신선도가 떨어지는 걸 막기 위해서예요)`,
    `- 발송 요일 ${cutoffHour}시 전 주문은 당일 발송, 이후 주문은 다음 발송일에 보냅니다.`,
    `- 발송 후 도착까지 보통 ${transitDays}일. 공휴일·택배사 휴무·명절 물량에 따라 늦어질 수 있어요.`,
    `- 지금 주문하면: ${canShipToday ? '오늘' : formatDay(ship)} 발송, ${formatDay(arrive)} 도착 예정`,
    `- 배송비: 생산자마다 따로 보내므로 생산자별 ${formatPrice(fee)}, 생산자별 주문 금액 ${formatPrice(freeOver)} 이상이면 무료`,
    '- 제주·도서산간: 추가 배송비가 있으나 금액은 아직 정해지지 않았습니다 → 고객센터 문의',
  ].join('\n')
}

export function orderBlock() {
  return [
    '## 주문·결제',
    '- 결제 방법: 무통장입금만 가능합니다 (주문 후 안내되는 계좌로 입금). 카드 결제는 준비 중입니다.',
    '- 주문 확인·배송 조회: 마이페이지(/mypage)의 주문 내역',
    '- 주문 취소·반품 신청: 마이페이지(/mypage)의 취소/반품 탭. 이미 발송된 주문은 고객센터로 문의',
  ].join('\n')
}

export function refundBlock() {
  return [
    '## 교환·환불',
    '- 상품 수령 후 24시간 이내에 상품 사진과 함께 1:1 문의(/support)를 남기거나 고객센터로 전화하면 확인 후 교환·환불해 드립니다.',
    '- 신선식품 특성상 단순 변심 반품 가능 여부는 정해지지 않았습니다 → 고객센터 문의',
  ].join('\n')
}

export function companyBlock() {
  const { hours } = company
  return [
    '## 회사·고객센터',
    `- 회사: ${company.name} (대표 ${company.ceo})`,
    '- 하는 일: 천안 지역 생산자가 직접 올린 농산물을 소비자와 이어 주는 로컬마켓 운영. 성환 배즙·과일 농축액 같은 가공품은 윤주가 직접 만듭니다.',
    `- 주소: ${company.address}`,
    `- 전화: ${company.phone} (${hours.weekday}, ${hours.lunch}, ${hours.closed})`,
    `- 이메일: ${company.email}`,
    '- 1:1 문의 게시판: /support',
    '- 생산자 소개: /people',
  ].join('\n')
}

export const nowLine = (now) => `현재 시각: ${now.getFullYear()}년 ${formatDay(now)} ${now.getHours()}시`

/**
 * 상추봇 시스템 프롬프트에 넣을 사이트 정보 전체를 만듭니다.
 *
 * @param {Date} [now] 기준 시각 (제철·발송일 계산용)
 * @param {Array<object>} [sellerProducts] 생산자 센터에서 올린 판매 중(active·soldout) 상품
 * @returns {string}
 */
export function buildKnowledge(now = new Date(), sellerProducts = []) {
  const month = now.getMonth() + 1
  const schedule = getShippingSchedule(now)
  return [
    nowLine(now),
    '',
    '## 판매 상품',
    ...allProducts.map((p) => productBlock(p, month, schedule)),
    ...sellerProducts.map((p) => sellerProductBlock(p, month)),
    '',
    shippingBlock(now),
    '',
    orderBlock(),
    '',
    refundBlock(),
    '',
    companyBlock(),
  ].join('\n')
}
