import 'server-only'
import { db, must } from '@/lib/db/supabase.js'
import { getReviewPointsSettings } from '@/lib/settings/site.js'
import { fetchAll } from '@/lib/db/fetchAll.js'

// 적립금 (point_transactions, 0007). 지금은 구매 후기 적립만 합니다. 결제 때 쓰는 기능은 아직 없습니다.
// 켜기/끄기와 금액은 관리자 → 설정에서 바꿉니다. (site_settings.review_points_*, 0037)
// 관리자가 금액을 비워 두면 환경 변수, 그것도 없으면 기본값을 씁니다. 0이면 적립하지 않습니다.
//   REVIEW_POINTS_PHOTO  사진 후기 (기본 500)
//   REVIEW_POINTS_TEXT   글 후기   (기본 100)

const amountFrom = (name, fallback) => {
  const n = Number.parseInt(process.env[name] ?? '', 10)
  return Number.isFinite(n) && n >= 0 ? n : fallback
}

/** 관리자가 금액을 비워 뒀을 때 쓰는 값 { photo, text } */
export const reviewPointsFallback = () => ({ photo: amountFrom('REVIEW_POINTS_PHOTO', 500), text: amountFrom('REVIEW_POINTS_TEXT', 100) })

/** 구매 후기 적립 { on, photo, text }. 꺼져 있으면 금액은 0 */
export async function reviewPoints() {
  const s = await getReviewPointsSettings()
  if (!s.on) return { on: false, photo: 0, text: 0 }
  const fallback = reviewPointsFallback()
  return { on: true, photo: s.photo ?? fallback.photo, text: s.text ?? fallback.text }
}

const reviewReason = (reviewId) => `구매 후기 적립 · ${reviewId}`

/**
 * 구매 후기 적립. 후기 하나에 한 번만 주고, 나중에 사진을 붙이면 차액(사진 - 글)을 더 줍니다.
 * 적립이 실패해도 후기 저장은 그대로 되도록 오류는 로그만 남깁니다.
 */
export async function awardReviewPoints(userId, { reviewId, orderItemId, hasPhoto }) {
  try {
    const { photo, text } = await reviewPoints()
    const target = hasPhoto ? photo : text
    if (!target) return 0
    const given = must(await db().from('point_transactions').select('amount').eq('user_id', userId).eq('reason', reviewReason(reviewId)))
    const already = given.reduce((s, r) => s + r.amount, 0)
    const add = target - already
    if (add <= 0) return 0
    const item = orderItemId ? must(await db().from('order_items').select('order_id').eq('id', orderItemId).maybeSingle()) : null
    const mine = must(
      await db()
        .from('point_transactions')
        .insert({ user_id: userId, amount: add, reason: reviewReason(reviewId), order_id: item?.order_id ?? null })
        .select('id')
        .single(),
    )
    // 같은 후기 적립이 동시에 두 번 들어간 경우(두 번 저장·사진 추가가 겹침): 오래된 줄부터 더해 target을 넘게 만드는 줄을 지웁니다.
    // 어느 쪽 요청이 정리해도 같은 줄이 남도록 (created_at, id) 순서로 정합니다.
    const rows = must(
      await db()
        .from('point_transactions')
        .select('id, amount')
        .eq('user_id', userId)
        .eq('reason', reviewReason(reviewId))
        .order('created_at')
        .order('id'),
    )
    let sum = 0
    const extra = []
    for (const r of rows) {
      if (sum + r.amount > target && r.amount > 0) extra.push(r.id)
      else sum += r.amount
    }
    if (extra.length) must(await db().from('point_transactions').delete().in('id', extra))
    return extra.includes(mine.id) ? 0 : add
  } catch (error) {
    console.error('[points] 구매 후기 적립 실패', error?.message ?? error)
    return 0
  }
}

/** 내 적립금 잔액과 최근 내역 */
export async function getMyPoints(userId) {
  // 잔액은 내역 전부의 합계, 화면 내역은 최근 20건만
  const [all, rows, rates] = await Promise.all([
    fetchAll(() => db().from('point_transactions').select('amount').eq('user_id', userId).order('id')),
    db().from('point_transactions').select('amount, reason, created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(20).then(must),
    reviewPoints(),
  ])
  return {
    balance: all.reduce((s, r) => s + r.amount, 0),
    history: rows.map((r) => ({ amount: r.amount, reason: (r.reason ?? '').replace(/ · [0-9a-f-]{36}$/i, ''), at: r.created_at })),
    rates,
  }
}
