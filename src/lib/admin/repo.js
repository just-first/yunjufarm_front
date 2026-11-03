import 'server-only'
import { listChatMessages } from '@/lib/ai/support/chatLog.js'
import { listCachedAnswers } from '@/lib/ai/support/faqStore.js'
import { listLatestPolicies } from '@/lib/content/policies.js'
import { POLICY_DOCS } from '@/data/policies.js'
import { listContent } from './content.js'
import * as db from './mock/data.js'
import { countMissingMarketPrices, countPendingReports, listAdminProducts, listReports } from './products.js'
import { countPendingSellers, listAdminSellers } from './sellers.js'
import { countLateSellerInquiries, listAdminInquiries } from '@/lib/shop/inquiries.js'

// 관리자 화면이 데이터를 가져오는 곳입니다.
// 지금은 목데이터(mock/data.js)를 돌려주고, DB를 붙이면 각 함수 안쪽만 실제 조회로 바꿉니다.
// 화면 쪽은 이 함수들만 사용하므로 수정할 필요가 없습니다.

const sellerName = (id) => db.sellers.find((s) => s.id === id)?.name ?? '-'
const memberName = (id) => db.members.find((m) => m.id === id)?.name ?? '-'
const productName = (id) => db.products.find((p) => p.id === id)?.name ?? id

export const TODAY = db.TODAY

// 판매자 관리: DB(seller_profiles)를 읽습니다. (sellers.js)
export async function getSellers() {
  try {
    return { sellers: await listAdminSellers(), dbError: null }
  } catch (error) {
    console.error('[admin] 판매자 데이터를 읽지 못했습니다', error.message)
    return { sellers: [], dbError: error.message.replace(/^Supabase: /, '') }
  }
}

// 상품 관리: 상품·신고·시세 비교는 DB(products · reports · market_prices)를 읽습니다. (products.js)
export async function getProductAdmin() {
  try {
    const [products, reports] = await Promise.all([listAdminProducts(), listReports()])
    return { products, reports, dbError: null }
  } catch (error) {
    console.error('[admin] 상품 데이터를 읽지 못했습니다', error.message)
    return { products: [], reports: [], dbError: error.message.replace(/^Supabase: /, '') }
  }
}

// 매출 통계는 아직 목데이터라 목데이터 상품을 씁니다.
const mockProducts = () => db.products.map((p) => ({ ...p, sellerName: sellerName(p.sellerId) }))

export async function getOrders() {
  return db.orders.map((o) => ({
    ...o,
    memberName: memberName(o.memberId),
    sellerName: sellerName(o.sellerId),
    itemsLabel: o.items.map((i) => `${productName(i.productId)} ×${i.qty}`).join(', '),
  }))
}

export async function getSettlements() {
  return db.settlements.map((s) => {
    const net = s.sales - s.refunds
    const commission = Math.round((net * s.commissionRate) / 100)
    return { ...s, sellerName: sellerName(s.sellerId), net, commission, payout: net - commission }
  })
}

// 문의는 DB(inquiries · inquiry_messages)를 읽습니다. 못 읽어도 화면은 열고 dbError로 알려줍니다.
export async function getInquiries() {
  try {
    return { inquiries: await listAdminInquiries(), dbError: null, readAt: new Date().toISOString() }
  } catch (error) {
    console.error('[admin] 문의 데이터를 읽지 못했습니다', error.message)
    return { inquiries: [], dbError: error.message.replace(/^Supabase: /, ''), readAt: new Date().toISOString() }
  }
}

// 회원 관리는 아직 목데이터라 회원별 문의도 목데이터에서 붙입니다.
const mockInquiries = () =>
  db.inquiries.map((q) => ({
    ...q,
    memberName: memberName(q.memberId),
    sellerName: q.sellerId ? sellerName(q.sellerId) : null,
  }))

// 상담 기록·캐시 답변은 상추봇이 실제로 쌓는 데이터(chat_messages · chatbot_cache)를 읽습니다.
// 화면이 쓰는 필드 이름(at, updatedAt)으로 바꿔서 넘깁니다. 공통 지식·빠른 버튼은 아직 목데이터입니다.
const koreaTime = (iso) =>
  new Date(iso).toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 16) // 2026-10-31 19:30

const toCacheView = (c) => ({
  id: c.id,
  question: c.question,
  answer: c.answer,
  hits: c.hits,
  sourceMessageId: c.source_message_id,
  updatedAt: koreaTime(c.updated_at).slice(0, 10),
})

export async function getChatbot() {
  // DB를 못 읽어도 화면은 열고, 무엇이 문제인지 dbError로 알려줍니다.
  let messages = []
  let cached = []
  let dbError = null
  try {
    ;[messages, cached] = await Promise.all([listChatMessages(), listCachedAnswers()])
  } catch (error) {
    console.error('[admin] 챗봇 데이터를 읽지 못했습니다', error.message)
    dbError = error.message.replace(/^Supabase: /, '')
  }
  const answeredIds = new Set(cached.map((c) => c.source_message_id).filter(Boolean))
  return {
    logs: messages.map((m) => ({
      id: m.id,
      at: koreaTime(m.created_at),
      question: m.question,
      answer: m.answer ?? '',
      result: m.result,
      source: m.source,
      answered: answeredIds.has(m.id),
    })),
    cachedAnswers: cached.map(toCacheView).reverse(),
    knowledge: db.knowledge,
    quickButtons: db.quickButtons,
    dbError,
  }
}

// 정책 문서는 policies 테이블, 배너·섹션·공지·FAQ·설문은 각 테이블을 읽습니다. (content.js)
const toPolicyView = (doc, latest) => ({
  id: doc.kind,
  kind: doc.kind,
  title: doc.title,
  slug: doc.kind,
  version: latest?.version ?? null,
  body: latest?.body ?? '',
  updatedAt: latest ? koreaTime(latest.effective_at).slice(0, 10) : null,
})

export async function getContent() {
  let policies = POLICY_DOCS.map((doc) => toPolicyView(doc, null))
  let policiesError = null
  let content = { banners: [], homeSections: [], notices: [], faqs: [], surveys: [] }
  let dbError = null
  const [policyResult, contentResult] = await Promise.allSettled([listLatestPolicies(), listContent()])
  if (policyResult.status === 'fulfilled') {
    policies = policyResult.value.map((doc) => toPolicyView(doc, doc.latest))
  } else {
    console.error('[admin] 정책 문서를 읽지 못했습니다', policyResult.reason.message)
    policiesError = policyResult.reason.message.replace(/^Supabase: /, '')
  }
  if (contentResult.status === 'fulfilled') {
    content = contentResult.value
  } else {
    console.error('[admin] 콘텐츠를 읽지 못했습니다', contentResult.reason.message)
    dbError = contentResult.reason.message.replace(/^Supabase: /, '')
  }
  return { ...content, policies, policiesError, dbError }
}

export async function getBannedWords() {
  return db.bannedWords
}

export async function getMembers() {
  const orders = await getOrders()
  const inquiries = mockInquiries()
  return db.members.map((m) => ({
    ...m,
    orders: orders.filter((o) => o.memberId === m.id),
    inquiries: inquiries.filter((q) => q.memberId === m.id),
  }))
}

export async function getSettings() {
  return db.settings
}

export async function getAiUsage() {
  const u = db.aiUsage
  const projectedCalls = Math.round((u.monthToDate / 24) * 31) // 10월 24일 기준 월말 예상
  return {
    ...u,
    monthToDateCost: Math.round(u.monthToDate * u.costPerCall),
    projectedCalls,
    projectedCost: Math.round(projectedCalls * u.costPerCall),
  }
}

export async function getSalesStats() {
  const products = mockProducts()
  const settlements = await getSettlements()
  const bySeller = db.sellers
    .filter((s) => s.status === 'active' || s.status === 'suspended')
    .map((s) => ({ name: s.name, amount: s.monthSales }))
    .sort((a, b) => b.amount - a.amount)
  const topProducts = [...products].sort((a, b) => b.sold30d - a.sold30d).slice(0, 5)
  const survey = db.surveys[0]
  return { weekly: db.salesStats.weekly, bySeller, topProducts, survey, settlements }
}

// ---- 대시보드 "처리할 일" 건수 ----

export const alertCounts = {
  sellerApplications: countPendingSellers,
  refundDisputes: async () => db.orders.filter((o) => o.status === 'disputed' || o.status === 'refund_requested').length,
  reports: countPendingReports,
  sellerDelays: async () => {
    const lateReplies = await countLateSellerInquiries(db.settings.schedule.sellerReplyAlertHours).catch(() => 0)
    const unshipped = db.orders.filter((o) => (o.delayDays ?? 0) >= db.settings.schedule.unshippedAlertDays).length
    return lateReplies + unshipped
  },
  priceCrawlFailures: countMissingMarketPrices,
  aiUsage: async () => {
    const u = await getAiUsage()
    return u.projectedCost >= u.monthlyBudget * u.warnAt ? 1 : 0
  },
}
