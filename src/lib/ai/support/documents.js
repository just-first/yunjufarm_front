import { formatPrice } from '@/data/products.js'
import { isInSeason } from '@/data/season.js'
import { FAQ, formatFaq } from './faq.js'
import {
  companyBlock,
  orderBlock,
  refundBlock,
  sellerProductBlock,
  shippingBlock,
} from './knowledge.js'
import { knowledgeBlock, siteFaqBlock } from './siteKnowledge.js'

// search에는 가격·재고를 넣지 않아 숫자만 바뀔 때 다시 임베딩하지 않습니다.
// render는 검색에 걸린 DB 상품의 최신 가격·재고·설명을 답변에 넣습니다.
// seller:{uuid} 키는 상품명·주소가 바뀌어도 유지해야 저장된 색인을 찾을 수 있습니다.
const lines = (...parts) => parts.filter(Boolean).join('\n')
const CATEGORY_LABELS = { produce: '농산물', set: '선물세트', base: '가공식품' }
const publicProducts = (products) => products.filter((p) => p.status === 'active' || p.status === 'soldout')

function sellerSearchText(p) {
  const f = p.facts ?? {}
  const copy = p.copy
  return lines(
    `${p.name} ${p.unit} (${CATEGORY_LABELS[p.category] ?? '농산물'} · 생산자 직접 등록)`,
    p.produce_item,
    `산지 ${f.origin ?? ''} · 생산자 ${f.producer ?? ''}`,
    f.season && `제철 ${f.season}`,
    f.harvest_note,
    f.composition && `구성: ${f.composition}`,
    f.cultivation && `재배 방식: ${f.cultivation}`,
    f.food_type && `식품 유형: ${f.food_type}`,
    f.ingredients && `원재료: ${f.ingredients}`,
    lines(f.storage_type, f.storage_temp, f.consume_by_rule),
    copy?.summary,
    copy?.description?.join(' '),
    copy?.taste,
    copy?.storage_tip,
    copy?.dishes?.length && `어울리는 요리: ${copy.dishes.join(', ')}`,
    copy?.tags?.length && `태그: ${copy.tags.join(', ')}`,
    // 생산자가 쓴 글은 길 수 있어 앞부분만 검색에 씁니다. 프롬프트에는 render가 전부 넣습니다.
    f.seller_note?.slice(0, 500),
  )
}

/**
 * 검색 대상 문서 전체를 만듭니다. 상품은 공개된 DB 상품만 사용합니다.
 *
 * @param {object} sources
 * @param {Array<object>} [sources.sellerProducts] 생산자 센터에서 올린 상품 (listSellerProducts)
 * @param {Array<object>} [sources.cached] 관리자가 단 답변 (chatbot_cache 행)
 * @param {Array<object>} [sources.knowledge] 관리자가 적은 공통 지식 (chatbot_knowledge 켜진 행)
 * @param {Array<object>} [sources.siteFaqs] 고객센터 FAQ (faqs 행)
 * @returns {Array<{key: string, sourceType: string, section: string, search: string, render: Function}>}
 */
export function buildDocuments({ sellerProducts = [], cached = [], knowledge = [], siteFaqs = [] } = {}) {
  const docs = publicProducts(sellerProducts).map((p) => ({
    key: `seller:${p.id}`,
    sourceType: 'product',
    section: '생산자 등록 상품',
    search: sellerSearchText(p),
    render: ({ month, shippingOf }) => sellerProductBlock(p, month, shippingOf?.(p.seller_id)),
  }))

  const policies = [
    ['shipping', '배송', '배송 발송 요일 도착 언제 와요 택배 배송비 무료배송 제주 도서산간', ({ now, rules }) => shippingBlock(now, rules)],
    ['order', '주문·결제', '주문 결제 결제수단 카드 간편결제 토스페이 카카오페이 네이버페이 계좌이체 가상계좌 무통장입금 휴대폰 영수증 주문 취소 반품 배송 조회 송장 마이페이지', orderBlock],
    ['refund', '교환·환불', '교환 환불 반품 상한 상품 파손 불량 단순 변심', refundBlock],
    ['company', '회사·고객센터', '회사 소개 윤주 고객센터 전화번호 운영 시간 주소 이메일 문의 생산자', companyBlock],
  ]
  for (const [id, section, keywords, render] of policies) {
    // 검색 글은 바뀌지 않는 키워드와 섹션 제목으로 둡니다. 실제 내용은 render가 매번 새로 만듭니다.
    docs.push({ key: `policy:${id}`, sourceType: 'policy', section, search: `${section}\n${keywords}`, render })
  }

  FAQ.forEach((f) => {
    docs.push({
      key: `faq:${f.q}`,
      sourceType: 'faq',
      section: f.topic,
      search: `${f.topic}\n${f.q}\n${f.a}`,
      render: () => formatFaq([f]),
    })
  })

  for (const k of knowledge) {
    docs.push({
      key: `knowledge:${k.id}`,
      sourceType: 'knowledge',
      section: '운영 지식',
      search: `${k.title}
${k.body}`,
      render: () => knowledgeBlock(k),
    })
  }

  for (const f of siteFaqs) {
    docs.push({
      key: `site-faq:${f.id}`,
      sourceType: 'faq',
      section: f.category ?? '고객센터 FAQ',
      search: `${f.category ?? ''}
${f.question}
${f.answer}`,
      render: () => siteFaqBlock(f),
    })
  }

  for (const c of cached) {
    docs.push({
      key: `cache:${c.id}`,
      sourceType: 'cache',
      section: '관리자 답변',
      search: `${c.question}\n${c.answer}`,
      render: () => `- Q. ${c.question}\n  A. ${c.answer}`,
    })
  }

  return docs
}

// 포괄적인 추천 질문에서 검색에 걸리지 않은 상품도 비교할 수 있게 목록은 항상 넣습니다.
export function productIndex(month, sellerProducts = []) {
  return publicProducts(sellerProducts).map((p) => {
    const stock = p.status === 'soldout' || p.stock <= 0 ? '품절' : '구매 가능'
    const season = p.facts?.season
    const inSeason = season ? `${season} (${isInSeason({ season }, month) ? '제철' : '제철 아님'})` : '제철 정보 없음'
    const prices = p.options?.length
      ? p.options.map((o) => `${o.label} ${formatPrice(o.price)}${o.stock === 0 ? ' (품절)' : ''}`).join(' / ')
      : `${p.unit} ${formatPrice(p.price)}`
    return `- ${p.name} ${prices} · ${CATEGORY_LABELS[p.category] ?? '농산물'} · ${inSeason} · ${stock} · ${(p.copy?.tags ?? []).join('/')} · /products/${p.slug}`
  }).join('\n')
}
