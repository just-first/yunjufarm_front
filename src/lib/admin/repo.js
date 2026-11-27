import 'server-only'
import { listChatMessages } from '@/lib/ai/support/chatLog.js'
import { listCachedAnswers } from '@/lib/ai/support/faqStore.js'
import { listLatestPolicies } from '@/lib/content/policies.js'
import { POLICY_DOCS } from '@/data/policies.js'
import { listContent, listSurveys } from './content.js'
import { countMissingMarketPrices, countPendingReports, listAdminProducts, listReports } from './products.js'
import { countPendingSellers, listAdminSellers } from './sellers.js'
import { listAdminMembers } from './members.js'
import { listKnowledge, listQuickButtons } from './chatbot.js'
import { getAdminSettings } from './settings.js'
import { builtInWords, listBannedWords } from './bannedWords.js'
import { getAiUsageReport } from './aiUsage.js'
import { countRefundDisputes, countUnshipped, getRevenueStats, getSalesAnalytics, listAdminOrders, listAdminPayments, listSettlements, listUpcomingBySeller, nextPayoutDay } from './orders.js'
import { getAlertRules } from '@/lib/settings/site.js'
import { countLateSellerInquiries, listAdminInquiries } from '@/lib/shop/inquiries.js'

// 관리자 화면이 데이터를 가져오는 곳입니다. 모두 실제 DB를 읽습니다.
// 화면 쪽은 이 함수들만 사용합니다.

const dbMessage = (error) => error.message.replace(/^Supabase: /, '')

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

// 주문·결제·정산: DB(orders · payments · settlements)와 토스 API. (orders.js)
export async function getOrders() {
  try {
    const [orders, rules] = await Promise.all([listAdminOrders(), getAlertRules()])
    return { orders, delayAlertDays: rules.unshippedAlertDays, dbError: null }
  } catch (error) {
    console.error('[admin] 주문 데이터를 읽지 못했습니다', error.message)
    return { orders: [], delayAlertDays: 3, dbError: dbMessage(error) }
  }
}

export async function getPayments() {
  try {
    const [payments, revenue] = await Promise.all([listAdminPayments(), getRevenueStats()])
    return { payments, revenue, dbError: null }
  } catch (error) {
    console.error('[admin] 결제 데이터를 읽지 못했습니다', error.message)
    return { payments: [], revenue: null, dbError: dbMessage(error) }
  }
}

export async function getSettlements() {
  try {
    // 판매자별 정산 예정 금액(아직 정산 전)은 못 읽어도 정산 내역은 보여 줍니다.
    const [settlements, upcoming] = await Promise.all([
      listSettlements(),
      listUpcomingBySeller().catch((error) => {
        console.error('[admin] 정산 예정 금액을 읽지 못했습니다', error.message)
        return null
      }),
    ])
    return { settlements, upcoming, payDay: nextPayoutDay(), dbError: null }
  } catch (error) {
    console.error('[admin] 정산 데이터를 읽지 못했습니다', error.message)
    return { settlements: [], upcoming: null, payDay: nextPayoutDay(), dbError: dbMessage(error) }
  }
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

// 상담 기록·캐시 답변은 상추봇이 실제로 쌓는 데이터(chat_messages · chatbot_cache)를 읽습니다.
// 화면이 쓰는 필드 이름(at, updatedAt)으로 바꿔서 넘깁니다. 공통 지식·빠른 버튼도 DB에서 읽습니다. (chatbot.js)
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
  let knowledge = []
  let quickButtons = []
  let dbError = null
  try {
    ;[messages, cached, knowledge, quickButtons] = await Promise.all([
      listChatMessages(),
      listCachedAnswers(),
      listKnowledge(),
      listQuickButtons(),
    ])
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
    knowledge,
    quickButtons,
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
  let content = { banners: [], popups: [], popupsError: null, homeSections: [], notices: [], faqs: [], surveys: [] }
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

// 금지어 사전: DB(banned_words)를 읽습니다. 기본 목록은 코드에 있습니다. (bannedWords.js)
export async function getBannedWords() {
  const builtIn = builtInWords()
  try {
    return { words: await listBannedWords(), builtIn, dbError: null }
  } catch (error) {
    console.error('[admin] 금지어를 읽지 못했습니다', error.message)
    return { words: [], builtIn, dbError: error.message.replace(/^Supabase: /, '') }
  }
}

// 회원 관리: DB(profiles · user_roles · auth.users · 주문 · 문의 · 동의)를 읽습니다. (members.js)
export async function getMembers() {
  const thisMonth = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 7)
  try {
    return { members: await listAdminMembers(), dbError: null, thisMonth }
  } catch (error) {
    console.error('[admin] 회원 데이터를 읽지 못했습니다', error.message)
    return { members: [], dbError: error.message.replace(/^Supabase: /, ''), thisMonth }
  }
}

// 설정: DB(site_settings)를 읽습니다. (settings.js)
export async function getSettings() {
  try {
    return { settings: await getAdminSettings(), dbError: null }
  } catch (error) {
    console.error('[admin] 설정을 읽지 못했습니다', error.message)
    return { settings: null, dbError: error.message.replace(/^Supabase: /, '') }
  }
}

// AI 사용량: 비용은 OpenRouter 키 사용 금액, 호출 수는 chat_messages · api_quota를 읽습니다. (aiUsage.js)
export async function getAiUsage() {
  try {
    return { usage: await getAiUsageReport(), dbError: null }
  } catch (error) {
    console.error('[admin] AI 사용량을 읽지 못했습니다', error.message)
    return { usage: null, dbError: error.message.replace(/^Supabase: /, '') }
  }
}

// 대시보드 통계: 매출 분석은 실제 주문(orders.js getSalesAnalytics), 설문은 실제 응답입니다.
export async function getSalesStats() {
  const [analytics, surveys] = await Promise.all([
    getSalesAnalytics().catch((error) => {
      console.error('[admin] 매출 통계를 읽지 못했습니다', error.message)
      return null
    }),
    getDashboardSurveys(),
  ])
  return { analytics, surveys, failed: !analytics }
}

// 대시보드 설문 응답: 진행 중인 설문 전부의 실제 응답 수(DB). 없거나 못 읽으면 빈 목록.
async function getDashboardSurveys() {
  try {
    return (await listSurveys())
      .filter((s) => s.active)
      .map((s) => ({ id: s.id, question: s.question, type: s.type, options: s.options }))
  } catch (error) {
    console.error('[admin] 설문 응답을 읽지 못했습니다', error.message)
    return []
  }
}

// ---- 대시보드 "처리할 일" 건수 ----

export const alertCounts = {
  sellerApplications: countPendingSellers,
  refundDisputes: countRefundDisputes,
  reports: countPendingReports,
  sellerDelays: async () => {
    const rules = await getAlertRules()
    const lateReplies = await countLateSellerInquiries(rules.unansweredAlertDays * 24).catch(() => 0)
    const unshipped = await countUnshipped(rules.unshippedAlertDays)
    return lateReplies + unshipped
  },
  priceCrawlFailures: countMissingMarketPrices,
  aiUsage: async () => {
    const { usage: u } = await getAiUsage()
    // 비용을 못 읽었으면(projectedCost가 null) 경고하지 않습니다.
    return u?.projectedCost != null && u.projectedCost >= u.monthlyBudget * u.warnAt ? 1 : 0
  },
}
