import { farmers } from '@/data/farmers.js'
import { getProductDetail } from '@/data/productDetails.js'
import { allProducts, formatPrice } from '@/data/products.js'
import { isInSeason } from '@/data/season.js'
import { farmerNo } from '@/lib/db/ids.js'
import { FAQ, formatFaq } from './faq.js'
import {
  companyBlock,
  orderBlock,
  productBlock,
  refundBlock,
  sellerProductBlock,
  shippingBlock,
} from './knowledge.js'

// 상추봇 RAG가 검색하는 "문서" 목록입니다. 문서 하나가 knowledge_chunks 한 행이 됩니다.
//
// 문서마다 두 가지 글이 있습니다.
//   search   임베딩·키워드 검색에 쓰는 글. 상품 설명처럼 잘 안 바뀌는 내용만 넣습니다.
//            가격·재고·발송일을 넣으면 숫자가 바뀔 때마다 다시 임베딩해야 해서 뺍니다.
//   render   검색에 걸렸을 때 프롬프트에 넣는 글. 요청 시각 기준으로 매번 새로 만들어서
//            가격·재고·제철·발송일이 항상 최신입니다.
//
// key는 문서를 가리키는 고정 이름입니다('product:potato'). retrieval.js가 이걸로
// knowledge_chunks의 source_id(uuid)를 만들고, 검색 결과를 다시 문서로 되돌립니다.

const farmerOf = (id) => farmers.find((f) => f.crops.includes(id))

const lines = (...parts) => parts.filter(Boolean).join('\n')

function productSearchText(p) {
  const d = getProductDetail(p.id)
  const farmer = farmerOf(p.id)
  return lines(
    `${p.name} (${p.category ?? '농산물'}${p.maker ? ` · ${p.maker}` : ''})`,
    `산지 ${p.origin}${farmer ? ` · 생산자 ${farmer.name}` : ''} · 제철 ${p.season}`,
    p.summary,
    p.description,
    d.taste && `맛: ${d.taste}`,
    d.cultivation && `재배·가공: ${d.cultivation}`,
    `보관: ${p.storage}`,
    d.dishes?.length && `어울리는 요리: ${d.dishes.join(', ')}`,
    d.grade && `등급: ${d.grade}`,
    d.certification && `인증: ${d.certification}`,
    `태그: ${p.tags.join(', ')}`,
  )
}

const CATEGORY_LABELS = { produce: '농산물', set: '선물세트', base: '가공식품' }

function sellerSearchText(p) {
  const f = p.facts ?? {}
  const farmer = farmers.find((x) => x.id === farmerNo(p.farmer_id))
  return lines(
    `${p.name} ${p.unit} (${CATEGORY_LABELS[p.category] ?? '농산물'} · 생산자 직접 등록)`,
    `산지 ${f.origin ?? farmer?.region ?? ''} · 생산자 ${f.producer ?? farmer?.name ?? ''}`,
    f.season && `제철 ${f.season}`,
    f.harvest_note,
    f.composition && `구성: ${f.composition}`,
    f.cultivation && `재배 방식: ${f.cultivation}`,
    f.food_type && `식품 유형: ${f.food_type}`,
    f.ingredients && `원재료: ${f.ingredients}`,
    // 생산자가 쓴 글은 길 수 있어 앞부분만 검색에 씁니다. 프롬프트에는 render가 전부 넣습니다.
    f.seller_note?.slice(0, 500),
  )
}

/**
 * 검색 대상 문서 전체를 만듭니다.
 *
 * @param {object} sources
 * @param {Array<object>} [sources.sellerProducts] 생산자 센터에서 올린 판매 중 상품 (listSellerProducts)
 * @param {Array<object>} [sources.cached] 관리자가 단 답변 (chatbot_cache 행)
 * @returns {Array<{key: string, sourceType: string, section: string, search: string, render: (ctx: {now: Date, month: number, schedule: object}) => string}>}
 */
export function buildDocuments({ sellerProducts = [], cached = [] } = {}) {
  const docs = []

  for (const p of allProducts) {
    docs.push({
      key: `product:${p.id}`,
      sourceType: 'product',
      section: '상품',
      search: productSearchText(p),
      render: ({ month, schedule }) => productBlock(p, month, schedule),
    })
  }

  for (const p of sellerProducts) {
    docs.push({
      key: `seller:${p.id}`,
      sourceType: 'product',
      section: '생산자 등록 상품',
      search: sellerSearchText(p),
      render: ({ month }) => sellerProductBlock(p, month),
    })
  }

  const policies = [
    ['shipping', '배송', '배송 발송 요일 도착 언제 와요 택배 배송비 무료배송 제주 도서산간', ({ now }) => shippingBlock(now)],
    ['order', '주문·결제', '주문 결제 무통장입금 카드 계좌 입금 주문 취소 배송 조회 마이페이지', orderBlock],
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

/**
 * 모든 상품을 한 줄씩 적은 목록입니다. 검색 결과와 함께 항상 프롬프트에 넣습니다.
 *
 * "요즘 제철인 거 추천해 주세요"처럼 상품 전체를 훑어야 하는 질문은 검색으로 몇 개만
 * 가져오면 빠지는 상품이 생깁니다. 이름·가격·제철·재고만 짧게 넣어 두면 토큰은 적게 쓰면서
 * 모델이 전체를 보고 고를 수 있고, 자세한 내용은 검색에 걸린 상품 블록에서 읽습니다.
 */
export function productIndex(month, sellerProducts = []) {
  const rows = allProducts.map((p) => {
    const d = getProductDetail(p.id)
    const stock = d.stock === 0 ? '품절' : '구매 가능'
    return `- ${p.name} ${p.unit} ${formatPrice(p.price)} · ${isInSeason(p, month) ? '제철' : '제철 아님'} · ${stock} · ${p.tags.join('/')} · /products/${p.id}`
  })
  for (const p of sellerProducts) {
    const no = farmerNo(p.farmer_id)
    const stock = p.status === 'soldout' ? '품절' : '구매 가능'
    rows.push(`- ${p.name} ${p.unit} ${formatPrice(p.price)} · ${CATEGORY_LABELS[p.category] ?? '농산물'} · ${stock} · 생산자 직접 등록 · ${no ? `/people/${no}` : '/products'}`)
  }
  return rows.join('\n')
}
