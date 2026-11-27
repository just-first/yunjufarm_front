// 로그인 없이 부르면 막히는지 — 배포 사이트 전체 경로 점검(보안 시험 t1b)을 코드에서 다시 하는 시험입니다.
// 1) 관리자 API는 전부 실제로 불러 봐서 401인지 확인합니다. (쿠키 없음)
// 2) 판매자 API도 전부 불러 봐서 401/403인지 확인합니다. (로그인 안 한 손님)
// 3) 확인 함수를 하나도 부르지 않는 라우트는 아래 PUBLIC 목록에 있어야 합니다 — 새 API를 만들면서
//    로그인 확인을 빠뜨리면 여기서 실패합니다. 정말 공개해도 되는 API면 이유와 함께 목록에 추가하세요.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { nextRequest, routeContext } from './helpers/request.mjs'

const API = path.resolve(import.meta.dirname, '../src/app/api')
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']
const UUID = '00000000-0000-4000-8000-000000000000'
const PARAMS = { id: UUID, kind: 'knowledge', path: ['x'] }

const routes = fs
  .readdirSync(API, { recursive: true })
  .filter((f) => f.endsWith('route.js'))
  .map((f) => f.split(path.sep).join('/'))
  .sort()

const GUARD = /\b(requireAdmin|adminFromRequest|readChatbotRequest|requireSeller|requireSellerAccount|getServerUser|CRON_SECRET)\b/

// 위 확인 함수를 직접 부르지 않는 라우트입니다. 공개 API이거나, 다른 방법(lib 안의 세션 확인·서명·주문 비밀번호 등)으로 지킵니다.
const PUBLIC = new Set([
  '[...path]/route.js', // 없는 API → 404
  'account/consents/route.js',
  'ai/feedback/route.js', // 상추봇 답변 평가
  'ai/route.js', // 상추봇 (호출 한도)
  'auth/admin/login/route.js',
  'auth/admin/logout/route.js',
  'auth/naver/callback/route.js',
  'auth/naver/start/route.js',
  'auth/password/route.js',
  'auth/username/check/route.js',
  'auth/username/login/route.js',
  'biz/lookup/route.js',
  'biz/verify/route.js',
  'cart/products/route.js', // 공개 상품 정보
  'cart/route.js',
  'chatbot/quick-buttons/route.js',
  'chatbot/recipes/route.js',
  'follows/route.js',
  'inquiries/route.js',
  'notifications/route.js',
  'orders/[id]/route.js',
  'orders/lookup/route.js', // 비회원 주문 조회 (주문번호+비밀번호, 호출 한도)
  'orders/route.js',
  'payments/confirm/route.js',
  'payments/payout-webhook/route.js', // 본문을 믿지 않고 토스에 다시 조회
  'payments/webhook/route.js', // 본문을 믿지 않고 토스에 다시 조회
  'prices/market/route.js',
  'products/[id]/route.js',
  'recipes/route.js',
  'reviews/[id]/route.js',
  'reviews/route.js',
  'surveys/route.js',
  'tracking/route.js',
  'visit/route.js',
])

test('확인 함수가 없는 라우트는 모두 PUBLIC 목록에 있다', () => {
  const unguarded = routes.filter((r) => !GUARD.test(fs.readFileSync(path.join(API, r), 'utf8')))
  const missing = unguarded.filter((r) => !PUBLIC.has(r))
  assert.deepEqual(missing, [], `로그인 확인이 없는 새 API: ${missing.join(', ')}`)
})

async function callAll(route) {
  const mod = await import(pathToFileURL(path.join(API, route)).href)
  const url = `/api/${route.replace(/\/?route\.js$/, '').replace(/\[\.\.\.\w+\]/, 'x').replace(/\[\w+\]/g, UUID)}`
  const results = []
  for (const method of METHODS.filter((m) => typeof mod[m] === 'function')) {
    const body = ['GET', 'DELETE'].includes(method) ? undefined : JSON.stringify({ action: 'approve', ids: [UUID] })
    const init = { method, body, headers: body ? { 'content-type': 'application/json' } : {} }
    const res = await mod[method](nextRequest(url, init), routeContext(PARAMS))
    results.push([method, res.status])
  }
  return results
}

const adminRoutes = routes.filter((r) => r.startsWith('admin/') || /^ai\/(faq|knowledge|logs)/.test(r))
// 토스 지급대행은 기능이 꺼져 있으면(시험 환경) 로그인 확인 전에 404로 답합니다. 어느 쪽이든 아무것도 열리지 않습니다.
const PAYOUT = /payouts?\/route\.js$/
test(`관리자 API: 쿠키 없이 부르면 전부 401 (${adminRoutes.length}개 파일)`, async (t) => {
  for (const route of adminRoutes) {
    await t.test(route, async () => {
      const allowed = PAYOUT.test(route) ? [401, 404] : [401]
      for (const [method, status] of await callAll(route)) assert.ok(allowed.includes(status), `${method} ${route} → ${status}`)
    })
  }
})

const SELLER_PRODUCT_API = /^products\/(brix|copy|images|import|label|photo-layout|recipes|voice)\//
const sellerRoutes = routes.filter((r) => (r.startsWith('seller/') && r !== 'seller/apply/route.js') || SELLER_PRODUCT_API.test(r))
test(`판매자 API: 로그인 없이 부르면 401/403 (${sellerRoutes.length}개 파일)`, async (t) => {
  globalThis.__serverUser = null
  for (const route of sellerRoutes) {
    await t.test(route, async () => {
      for (const [method, status] of await callAll(route)) assert.ok([401, 403].includes(status), `${method} ${route} → ${status}`)
    })
  }
})
