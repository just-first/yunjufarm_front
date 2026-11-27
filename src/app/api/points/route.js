import { handle } from '@/lib/api/handle.js'
import { getServerUser } from '@/lib/auth/serverSession.js'
import { getMyPoints } from '@/lib/shop/points.js'

// 내 적립금
// GET /api/points → { balance, history: [{ amount, reason, at }], rates: { photo, text } }

export const GET = handle(async () => {
  const user = await getServerUser()
  if (!user) return Response.json({ error: '로그인이 필요해요.' }, { status: 401 })
  return Response.json(await getMyPoints(user.id))
})
