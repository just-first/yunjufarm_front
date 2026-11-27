import 'server-only'
import { db, must } from '@/lib/db/supabase.js'
import { siteUrl } from '@/lib/notify/email.js'
import { itemsLabel } from '@/lib/seller/shipDeadline.js'
import { alimtalkLater } from './alimtalk.js'

// 구매자 알림톡: 주문 접수 · 발송 · 배달 완료. 받는 번호는 주문서의 '받는 분 연락처'입니다.
// 키·템플릿이 없거나 관리자가 끈 종류면 아무것도 하지 않습니다(DB도 읽지 않음). 설명: docs/alimtalk.md

const won = (n) => Number(n ?? 0).toLocaleString('ko-KR')
const myPage = () => `${siteUrl()}/mypage`

/** 결제 완료 직후 (applyTossPayment). paidIds는 이번에 결제 완료로 바뀐 주문들이라 두 번 보내지 않습니다. */
export function alimtalkOrderPaid(group, paidIds) {
  if (!group || !paidIds?.length) return
  alimtalkLater('orderPaid', async () => {
    const orders = (group.orders ?? []).filter((o) => paidIds.includes(o.id))
    const items = orders.flatMap((o) => o.order_items ?? [])
    const total = orders.reduce((sum, o) => sum + (o.amount ?? 0) + (o.shipping_fee ?? 0), 0)
    return {
      to: group.address_snapshot?.phone,
      vars: { 주문번호: group.id, 상품: itemsLabel(items), 금액: won(total), 링크: myPage() },
    }
  })
}

/** 주문 하나 + 받는 분 연락처 + 가게 이름 + 최근 송장 */
async function loadOrder(orderId) {
  const o = must(
    await db()
      .from('orders')
      .select('id, seller_id, order_items(product_name, qty), shipments(carrier, tracking_no, shipped_at), order_groups(address_snapshot)')
      .eq('id', orderId)
      .maybeSingle(),
  )
  if (!o) return null
  const shop = must(await db().from('seller_profiles').select('shop_name').eq('user_id', o.seller_id).maybeSingle())
  const ship = [...(o.shipments ?? [])].sort((a, b) => ((a.shipped_at ?? '') < (b.shipped_at ?? '') ? 1 : -1))[0]
  return { o, ship, shopName: shop?.shop_name ?? '윤주 로컬마켓', phone: o.order_groups?.address_snapshot?.phone }
}

/** 발송 처리 직후 (관리자·판매자 발송) */
export function alimtalkShipped(orderId) {
  alimtalkLater('shipped', async () => {
    const r = await loadOrder(orderId)
    if (!r) return null
    return {
      to: r.phone,
      vars: {
        상품: itemsLabel(r.o.order_items),
        판매자: r.shopName,
        택배사: r.ship?.carrier ?? '택배',
        송장번호: r.ship?.tracking_no ?? '',
        링크: myPage(),
      },
    }
  })
}

/** 배송 중 → 배송 완료로 바뀐 직후 (택배 조회 연동·관리자 '배송 완료') */
export function alimtalkDelivered(orderId) {
  alimtalkLater('delivered', async () => {
    const r = await loadOrder(orderId)
    if (!r) return null
    return { to: r.phone, vars: { 상품: itemsLabel(r.o.order_items), 링크: myPage() } }
  })
}
