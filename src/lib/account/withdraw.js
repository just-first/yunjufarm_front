import 'server-only'
import { db, must } from '@/lib/db/supabase.js'

// 회원 탈퇴 (마이페이지 → 계정 관리 → 회원 탈퇴, POST /api/account/withdraw)
//
// - 관리자 계정, 운영 중·심사 중·정지된 판매자 계정은 여기서 탈퇴할 수 없습니다(정산·주문 처리 때문에 고객센터로).
// - 진행 중인 주문(결제 대기~배송 완료 전, 환불·분쟁 중)이 있으면 막습니다.
// - 주문 기록이 없으면 계정을 완전히 지웁니다. 장바구니·찜·배송지·동의 기록·후기 등은 FK cascade로 함께 지워지고,
//   남긴 문의는 작성자 없이 남습니다(inquiries.buyer_id → null).
// - 주문 기록이 있으면 전자상거래법상 거래 기록을 5년 보관해야 해서(order_groups.buyer_id가 삭제를 막음) 계정을 지우지 않고
//   이름·연락처·아이디·배송지·장바구니·찜·단골·알림을 지운 뒤, 이메일을 바꾸고 로그인을 막습니다(profiles.status = 'withdrawn').
//   같은 이메일로 다시 가입할 수 있습니다.

const OPEN_ORDER = ['pending', 'paid', 'preparing', 'shipping', 'delivered', 'refund_requested', 'disputed']
const fail = (error, status = 400) => ({ error, status })

/** 탈퇴할 수 있는지 확인합니다. 막히면 { error, status }, 되면 { hasOrders } */
export async function checkWithdrawable(userId) {
  const [roles, sellers, groups] = await Promise.all([
    db().from('user_roles').select('role').eq('user_id', userId),
    db().from('seller_profiles').select('status').eq('user_id', userId),
    db().from('order_groups').select('id').eq('buyer_id', userId),
  ])
  if (must(roles).some((r) => r.role === 'admin')) return fail('관리자 계정은 여기서 탈퇴할 수 없어요.', 403)
  if (must(sellers).some((s) => s.status !== 'rejected')) {
    return fail('판매자 계정은 주문·정산을 마무리해야 해서 고객센터 1:1 문의로 탈퇴를 요청해 주세요.', 409)
  }

  const groupIds = must(groups).map((g) => g.id)
  if (groupIds.length) {
    const open = must(await db().from('orders').select('id').in('group_id', groupIds).in('status', OPEN_ORDER).limit(1))
    // 배송 완료 주문도 반품을 신청할 수 있어 막습니다. 마이페이지에서 [구매 확정]을 누르면 바로 풀립니다.
    if (open.length) {
      return fail('진행 중인 주문이 있어요. 받은 주문은 마이페이지에서 [구매 확정]을 누르거나, 취소·환불이 끝난 뒤 탈퇴할 수 있어요.', 409)
    }
  }
  return { hasOrders: groupIds.length > 0 }
}

/** 탈퇴 처리. 성공하면 { mode: 'deleted' | 'anonymized' } */
export async function withdrawAccount(userId) {
  const check = await checkWithdrawable(userId)
  if (check.error) return check

  if (!check.hasOrders) {
    const { error } = await db().auth.admin.deleteUser(userId)
    if (!error) return { mode: 'deleted' }
    // 다른 기록이 삭제를 막으면 개인정보를 지우는 방식으로 대신합니다.
    console.error('[account/withdraw] 계정 삭제 실패, 개인정보 삭제로 대신합니다:', error.message)
  }

  await Promise.all(
    ['cart_items', 'wishlists', 'notifications', 'farmer_follows'].map((table) => db().from(table).delete().eq('user_id', userId).then(must)),
  )
  must(await db().from('buyer_profiles').update({ default_address_id: null, marketing_opt_in: false }).eq('user_id', userId))
  must(await db().from('addresses').delete().eq('user_id', userId))
  must(await db().from('profiles').update({ name: null, phone: null, username: null, status: 'withdrawn' }).eq('id', userId))

  const { error } = await db().auth.admin.updateUserById(userId, {
    email: `withdrawn-${userId}@withdrawn.invalid`,
    email_confirm: true,
    // 이름 등은 덮어써서 지웁니다(관리 API가 metadata를 합쳐 저장하는 경우에도 남지 않게).
    user_metadata: { withdrawn: true, name: null, full_name: null, nickname: null, user_name: null, avatar_url: null, picture: null, email: null },
    ban_duration: '876000h',
  })
  if (error) throw new Error(`탈퇴 계정 잠금 실패: ${error.message}`)
  return { mode: 'anonymized' }
}
