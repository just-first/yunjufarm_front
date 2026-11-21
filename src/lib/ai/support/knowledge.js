import { company } from '@/data/company.js'
import { formatPrice } from '@/data/products.js'
import {
  SHIPPING_RULES,
  closedDaysLabel,
  formatDay,
  getShippingSchedule,
  hourLabel,
  shippingFeeLabel,
  weekdaysLabel,
} from '@/data/shipping.js'

// 상추봇이 답변 근거로 삼는 "사이트 정보"를 글로 만듭니다.
//
// 평소에는 retrieval.js가 질문과 관련된 블록만 골라 프롬프트에 넣습니다(RAG).
// 검색을 못 쓸 때(DB 오류·검색 결과 없음)는 buildKnowledge()로 전부 넣습니다.
//
// 상품은 생산자 센터(/seller)에서 올린 DB 상품만 씁니다(sellerProducts). 화면과 같은 값이라
// 가격·재고를 고치면 상추봇 답도 같이 바뀝니다. 발송일은 요청 시각 기준이라 호출할 때마다 새로 만듭니다.

function stockLine(product) {
  if (product.stock === 0) return '품절'
  if (product.stock <= 5) return `남은 수량 ${product.stock}개 (품절 임박)`
  return '구매 가능'
}

const CATEGORY_LABELS = { produce: '농산물', set: '선물세트', base: '가공식품' }

// 생산자가 /seller에서 올린 상품입니다. products 행에 options·facts·copy가 붙어 옵니다.
// (src/lib/catalog/sellerProducts.js, 컬럼은 0003_catalog.sql과 같음)
//
// 생산자가 적은 사실(product_facts)과 생산자가 확인한 소개 문구(product_copy)만 보여 줍니다.
// 비어 있는 핵심 항목은 "정보 없음"으로 남겨 두어야 모델이 빈칸을 지어내지 않습니다.
//
// shipping: 이 상품 판매자의 배송비 규칙(shippingRules.js). 판매자마다 배송비가 달라 상품마다 적습니다.
export function sellerProductBlock(product, month, shipping) {
  const f = product.facts
  const copy = product.copy
  const prices = product.options.length
    ? product.options.map((o) => `${o.label} ${formatPrice(o.price)}${o.stock === 0 ? ' (품절)' : ''}`).join(' / ')
    : `${product.unit} ${formatPrice(product.price)}`
  const stock = product.status === 'soldout' ? '품절' : stockLine(product)

  const lines = [
    `### ${product.name} (상세 페이지: /products/${product.slug})`,
    `- 구분: ${CATEGORY_LABELS[product.category] ?? '농산물'}`,
    `- 산지: ${f.origin ?? '정보 없음'} · 생산자: ${f.producer ?? '정보 없음'}`,
    `- 가격: ${prices} (가격 갱신일 ${product.price_updated_at.slice(0, 10)})`,
    ...(shipping ? [`- ${shippingFeeLabel(shipping)} (이 생산자 기준)`] : []),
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
  if (copy?.summary) lines.push(`- 한 줄 소개: ${copy.summary}`)
  if (copy?.description?.length) lines.push(`- 설명: ${copy.description.join(' ')}`)
  if (copy?.taste) lines.push(`- 맛: ${copy.taste}`)
  if (copy?.storage_tip) lines.push(`- 보관 팁: ${copy.storage_tip}`)
  if (copy?.dishes?.length) lines.push(`- 어울리는 요리: ${copy.dishes.join(', ')}`)
  if (copy?.tags?.length) lines.push(`- 태그: ${copy.tags.join(', ')}`)
  // 생산자가 자유롭게 쓴 글입니다. 효능 문구가 섞여 있어도 답변 원칙 4번이 우선합니다.
  if (f.seller_note) lines.push(`- 생산자 소개글: ${f.seller_note}`)
  return lines.join('\n')
}

// rules: 관리자 설정의 배송 규칙(getShippingDefaults). 배송비는 생산자마다 달라 기본값으로만 적습니다.
export function shippingBlock(now, rules = SHIPPING_RULES) {
  const { cutoffHour, shipWeekdays, transitDays } = rules
  const { canShipToday, ship, arrive } = getShippingSchedule(now, rules)
  const closed = closedDaysLabel(shipWeekdays)
  return [
    '## 배송',
    `- 발송 요일: ${weekdaysLabel(shipWeekdays)}요일${closed ? ` (${closed}에는 발송하지 않습니다. 쉬는 날 동안 택배 창고에서 신선도가 떨어지는 걸 막기 위해서예요)` : ''}`,
    `- 발송 요일 ${hourLabel(cutoffHour)} 전 주문은 당일 발송, 이후 주문은 다음 발송일에 보냅니다.`,
    `- 발송 후 도착까지 보통 ${transitDays}일. 공휴일·택배사 휴무·명절 물량에 따라 늦어질 수 있어요.`,
    `- 지금 주문하면: ${canShipToday ? '오늘' : formatDay(ship)} 발송, ${formatDay(arrive)} 도착 예정`,
    `- 배송비: 생산자마다 따로 보내고 배송비·무료배송 기준도 생산자마다 다릅니다. 상품 정보의 배송비 줄을 따르고, 없으면 기본(${shippingFeeLabel(rules)})으로 안내하되 생산자마다 다를 수 있다고 덧붙입니다. 정확한 금액은 장바구니에서 확인할 수 있습니다.`,
    '- 제주·도서산간: 추가 배송비가 있으나 금액은 아직 정해지지 않았습니다 → 고객센터 문의',
  ].join('\n')
}

export function orderBlock() {
  return [
    '## 주문·결제',
    '- 주문: 회원은 로그인한 채로 주문합니다. 로그인하지 않아도 비회원으로 주문·결제할 수 있습니다 (주문서에서 주문하시는 분 이름·연락처, 주문 조회 비밀번호 4~20자, 개인정보 수집·이용 동의를 받음).',
    '- 비회원 주문 조회: 화면 위 [주문조회](/orders)에서 주문번호(YJ로 시작)와 주문할 때 정한 비밀번호로 주문을 보고, 취소·반품 신청·구매 확정을 할 수 있습니다. 주문번호는 주문 완료 화면에 나오니 적어 두도록 안내합니다.',
    '- 1:1 문의(/support) 글쓰기와 마이페이지는 회원만 쓸 수 있습니다. 비회원은 고객센터 전화로 문의합니다.',
    '- 결제 방법(토스페이먼츠): 신용·체크카드, 간편결제(토스페이·카카오페이·네이버페이 등), 계좌이체, 가상계좌(무통장입금, 발급 후 24시간 안에 입금), 휴대폰 결제',
    '- 영수증: 주문 완료 화면과 마이페이지 주문 내역에서 볼 수 있습니다.',
    '- 주문 확인·배송 조회: 마이페이지(/mypage)의 주문 내역. 생산자가 발송하면 송장번호가 보입니다.',
    '- 주문 취소: 생산자가 상품 준비를 시작하기 전이면 마이페이지 취소/반품 탭에서 바로 취소되고, 결제한 수단으로 환불됩니다. 준비가 시작됐으면 1:1 문의(/support)로 요청',
    '- 가상계좌로 이미 입금한 주문의 취소는 환불받을 계좌가 필요해 1:1 문의(/support)로 요청',
    '- 반품: 상품을 받은 뒤 마이페이지 취소/반품 탭에서 반품 신청 → 확인 후 환불',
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
export function buildKnowledge(now = new Date(), sellerProducts = [], { rules, shippingOf } = {}) {
  const month = now.getMonth() + 1
  return [
    nowLine(now),
    '',
    '## 판매 상품',
    ...sellerProducts.map((p) => sellerProductBlock(p, month, shippingOf?.(p.seller_id))),
    '',
    shippingBlock(now, rules),
    '',
    orderBlock(),
    '',
    refundBlock(),
    '',
    companyBlock(),
  ].join('\n')
}
