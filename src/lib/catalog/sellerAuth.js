import 'server-only'
import { getSellerUser } from '@/lib/auth/serverSession.js'
import { db, must } from '@/lib/db/supabase.js'
import { getSellerAccountFor } from './sellerAccount.js'

// 생산자 센터 API가 쓰는 로그인·소유권 확인입니다. 요청이 보낸 farmerId는 "본인 농가 중
// 어느 것인지" 고르는 데만 쓰고, 소유권은 세션으로 확인된 사용자 id로 DB에서 직접 확인합니다.
//
// 세 함수 모두 { error: Response }면 그 Response를 그대로 돌려주고(401/403/404),
// 통과했을 때만 실제 값을 돌려줍니다 — 호출하는 쪽이 error 유무만 보고 바로 반환하면
// 인증 실패 시 DB 쓰기 코드 자체가 실행되지 않습니다.

const unauthorized = () => ({ error: Response.json({ error: '판매자 로그인이 필요합니다.' }, { status: 401 }) })

/**
 * 로그인 + seller 권한만 확인합니다. (농가와 상관없는 AI 도우미 등)
 * @returns {Promise<{ error: Response } | { user: object }>}
 */
export async function requireSeller() {
  const user = await getSellerUser()
  return user ? { user } : unauthorized()
}

/**
 * 로그인 + seller 권한 + "그 농가가 본인 것인지"까지 확인합니다. 농가는 승인 트리거(0012)가
 * 자동으로 만들어 두므로 정상 승인된 판매자라면 항상 있습니다 — 없거나 남의 농가 id를 보내면
 * 다른 농가에 연결하지 않고 403으로 막습니다.
 *
 * @param {number | string} [farmerId] 본인 농가가 여럿일 때 고를 농가. 없으면 첫 농가
 * @returns {Promise<{ error: Response } | { user: object, account: { farmer: object, profile: object } }>}
 */
export async function requireSellerAccount(farmerId) {
  const user = await getSellerUser()
  if (!user) return unauthorized()

  const account = await getSellerAccountFor(user.id, farmerId)
  if (!account) {
    return {
      error: Response.json({ error: '판매자 계정에 연결된 농가 정보가 없습니다. 관리자에게 문의해 주세요.' }, { status: 403 }),
    }
  }
  return { user, account }
}

/**
 * 기존 상품을 보거나 고치거나 지우기 전에 부릅니다. 상품의 실제 소유자(products.seller_id)를
 * DB에서 직접 읽어 로그인한 사용자와 비교합니다 — 요청 경로의 id 말고는 아무것도 믿지 않습니다.
 *
 * @param {string} productId
 * @returns {Promise<{ error: Response } | { user: object }>}
 */
export async function requireProductOwner(productId) {
  const user = await getSellerUser()
  if (!user) return unauthorized()

  const notFound = { error: Response.json({ error: '상품을 찾을 수 없습니다.' }, { status: 404 }) }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(productId))) return notFound

  const rows = must(await db().from('products').select('id, seller_id').eq('id', productId).limit(1))
  if (rows.length === 0) return notFound
  if (rows[0].seller_id !== user.id) {
    return { error: Response.json({ error: '본인 상품만 고치거나 지울 수 있습니다.' }, { status: 403 }) }
  }

  return { user }
}
