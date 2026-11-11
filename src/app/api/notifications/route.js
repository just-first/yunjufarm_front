import { handle } from '@/lib/api/handle.js'
import { getServerUser } from '@/lib/auth/serverSession.js'
import { listUnreadNotifications, markNotificationsRead } from '@/lib/shop/notifications.js'

// 회원 알림 (마이페이지 위쪽). 로그인한 회원 본인 것만.
//
// GET   /api/notifications            → { notifications: [{ id, kind, title, body, link, createdAt }] } 안 읽은 것만
// PATCH /api/notifications  { ids? }  → { ok: true } 읽음 표시 (ids가 없으면 전부)

const needLogin = () => Response.json({ error: '로그인이 필요해요.' }, { status: 401 })

export const GET = handle(async () => {
  const user = await getServerUser()
  if (!user) return needLogin()
  return Response.json({ notifications: await listUnreadNotifications(user.id) })
})

export const PATCH = handle(async (request) => {
  const user = await getServerUser()
  if (!user) return needLogin()
  const body = await request.json().catch(() => ({}))
  return Response.json(await markNotificationsRead(user.id, body?.ids))
})
