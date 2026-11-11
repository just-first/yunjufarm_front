import 'server-only'
import { db, must } from '@/lib/db/supabase.js'

// 회원 알림(notifications). 지금은 예약 작업(src/lib/shop/orderJobs.js)이 남기는 '구매 후기 요청'만 있습니다.
// 마이페이지 위쪽에 안 읽은 알림이 보이고, 닫거나 눌러서 이동하면 읽음으로 바뀝니다.

const isUuid = (v) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v)

/** 안 읽은 알림 (최근 것부터 20개) */
export async function listUnreadNotifications(userId) {
  const rows = must(
    await db()
      .from('notifications')
      .select('id, kind, title, body, link, created_at')
      .eq('user_id', userId)
      .is('read_at', null)
      .order('created_at', { ascending: false })
      .limit(20),
  )
  return rows.map((n) => ({ id: n.id, kind: n.kind, title: n.title, body: n.body, link: n.link, createdAt: n.created_at }))
}

/** 읽음 표시. ids가 없으면 안 읽은 알림 전부. 본인 것만 바뀝니다. */
export async function markNotificationsRead(userId, ids) {
  let query = db().from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', userId).is('read_at', null)
  if (Array.isArray(ids)) {
    const list = ids.filter(isUuid).slice(0, 50)
    if (!list.length) return { ok: true }
    query = query.in('id', list)
  }
  must(await query)
  return { ok: true }
}
