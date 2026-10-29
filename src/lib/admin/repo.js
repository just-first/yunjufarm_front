import 'server-only'
import * as db from './mock/data.js'

// 관리자 화면이 데이터를 가져오는 곳입니다.
// 지금은 목데이터(mock/data.js)를 돌려주고, DB를 붙이면 각 함수 안쪽만 실제 조회로 바꿉니다.
// 화면 쪽은 이 함수들만 사용하므로 수정할 필요가 없습니다.

const sellerName = (id) => db.sellers.find((s) => s.id === id)?.name ?? '-'
const memberName = (id) => db.members.find((m) => m.id === id)?.name ?? '-'
const productName = (id) => db.products.find((p) => p.id === id)?.name ?? id

export const TODAY = db.TODAY

export async function getSellers() {
  return db.sellers
}

export async function getProducts() {
  return db.products.map((p) => ({ ...p, sellerName: sellerName(p.sellerId) }))
}

export async function getReports() {
  return db.reports
}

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

export async function getInquiries() {
  return db.inquiries.map((q) => ({
    ...q,
    memberName: memberName(q.memberId),
    sellerName: q.sellerId ? sellerName(q.sellerId) : null,
  }))
}

export async function getChatbot() {
  return {
    logs: db.chatLogs,
    cachedAnswers: db.cachedAnswers,
    knowledge: db.knowledge,
    quickButtons: db.quickButtons,
  }
}

export async function getContent() {
  return {
    banners: db.banners,
    homeSections: db.homeSections,
    notices: db.notices,
    faqs: db.faqs,
    policies: db.policies,
    surveys: db.surveys,
  }
}

export async function getBannedWords() {
  return db.bannedWords
}

export async function getMembers() {
  const orders = await getOrders()
  const inquiries = await getInquiries()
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
  const products = await getProducts()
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

const hoursSince = (at) => (new Date(`${db.TODAY}T12:00:00`) - new Date(at.replace(' ', 'T'))) / 36e5

export const alertCounts = {
  sellerApplications: async () => db.sellers.filter((s) => s.status === 'pending').length,
  refundDisputes: async () => db.orders.filter((o) => o.status === 'disputed' || o.status === 'refund_requested').length,
  reports: async () => db.reports.filter((r) => r.status === 'pending').length,
  sellerDelays: async () => {
    const lateReplies = db.inquiries.filter(
      (q) => q.scope === 'seller' && q.status === 'waiting' && hoursSince(q.createdAt) > db.SELLER_REPLY_LIMIT_HOURS,
    ).length
    const unshipped = db.orders.filter((o) => (o.delayDays ?? 0) >= db.settings.schedule.unshippedAlertDays).length
    return lateReplies + unshipped
  },
  priceCrawlFailures: async () => db.products.filter((p) => p.priceCrawl.status === 'failed').length,
  aiUsage: async () => {
    const u = await getAiUsage()
    return u.projectedCost >= u.monthlyBudget * u.warnAt ? 1 : 0
  },
}
