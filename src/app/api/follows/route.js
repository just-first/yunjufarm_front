import { handle } from '@/lib/api/handle.js'
import { getServerUser } from '@/lib/auth/serverSession.js'
import { isFollowing, setFollow } from '@/lib/shop/follows.js'

// 단골 농부. 로그인한 회원만 씁니다. (src/lib/shop/follows.js)
//
// GET  /api/follows?farmer=uuid          → { following }
// POST /api/follows  { farmerId, on }    → { following }

const needLogin = () => Response.json({ error: '로그인이 필요해요.' }, { status: 401 })

export const GET = handle(async (request) => {
  const user = await getServerUser()
  if (!user) return needLogin()
  const farmerId = new URL(request.url).searchParams.get('farmer')
  return Response.json({ following: await isFollowing(user.id, farmerId) })
})

export const POST = handle(async (request) => {
  const user = await getServerUser()
  if (!user) return needLogin()
  const body = await request.json().catch(() => null)
  const result = await setFollow(user.id, body?.farmerId, body?.on !== false)
  if (result.error) return Response.json({ error: result.error }, { status: result.status })
  return Response.json(result)
})
