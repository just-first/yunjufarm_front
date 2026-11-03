import 'server-only'
import { getSellerUser } from '@/lib/auth/serverSession.js'
import { db, must } from '@/lib/db/supabase.js'

// 상품 API(POST·PATCH·DELETE)가 쓰는 로그인·소유권 확인입니다. 요청이 보낸 값
// (farmerId 등)은 소유권 증거로 전혀 쓰지 않고, 세션으로 확인된 사용자 id를 기준으로
// DB에서 직접 조회합니다.
//
// 두 함수 모두 { error: Response }면 그 Response를 그대로 돌려주고(401/403/404),
// 통과했을 때만 실제 값을 돌려줍니다 — 호출하는 쪽이 error 유무만 보고 바로 반환하면
// 인증 실패 시 DB 쓰기 코드 자체가 실행되지 않습니다.

/**
 * 새 상품을 올리기 전에 부릅니다. 로그인 + seller 권한 + "본인 농가가 실제로
 * DB에 있는지"까지 확인합니다. 농가는 seller_profiles_after_approve() 트리거(0012)가
 * 승인 시 자동으로 만들어 두므로, 정상 승인된 판매자라면 항상 있어야 합니다 — 없으면
 * (데이터가 어긋난 경우) 아무 농가에나 임의로 연결하지 않고 바로 실패시킵니다.
 *
 * @returns {Promise<{ error: Response } | { user: object, farmer: { id: string, seller_id: string } }>}
 */
export async function requireSellerWithFarmer() {
  const user = await getSellerUser()
  if (!user) return { error: Response.json({ error: '로그인이 필요합니다.' }, { status: 401 }) }

  const farmers = must(await db().from('farmers').select('id, seller_id').eq('seller_id', user.id).limit(1))
  if (farmers.length === 0) {
    return {
      error: Response.json(
        { error: '판매자 계정에 연결된 농가 정보가 없습니다. 관리자에게 문의해 주세요.' },
        { status: 403 },
      ),
    }
  }

  return { user, farmer: farmers[0] }
}

/**
 * 기존 상품을 고치거나 지우기 전에 부릅니다. 상품의 실제 소유자(products.seller_id)를
 * DB에서 직접 읽어 로그인한 사용자와 비교합니다 — 요청 경로의 id 말고는 아무것도
 * 믿지 않습니다.
 *
 * @param {string} productId
 * @returns {Promise<{ error: Response } | { user: object }>}
 */
export async function requireProductOwner(productId) {
  const user = await getSellerUser()
  if (!user) return { error: Response.json({ error: '로그인이 필요합니다.' }, { status: 401 }) }

  const rows = must(await db().from('products').select('id, seller_id').eq('id', productId).limit(1))
  if (rows.length === 0) return { error: Response.json({ error: '상품을 찾을 수 없습니다.' }, { status: 404 }) }
  if (rows[0].seller_id !== user.id) {
    return { error: Response.json({ error: '본인 상품만 수정·삭제할 수 있습니다.' }, { status: 403 }) }
  }

  return { user }
}
