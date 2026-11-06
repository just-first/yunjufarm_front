import { handle } from '@/lib/api/handle.js'
import { getServerUser } from '@/lib/auth/serverSession.js'
import { answerSurvey, listOpenSurveys } from '@/lib/shop/surveys.js'

// 설문 참여. 로그인한 회원만 씁니다. (마이페이지 · 주문 완료 화면)
//
// GET  /api/surveys                          → { surveys: [{ id, question, type, options: [{ id, label }] }] }
//                                               아직 답하지 않은 진행 중 설문만 돌려줍니다.
// POST /api/surveys  { surveyId, optionIds } → { ok: true }

const needLogin = () => Response.json({ error: '로그인이 필요해요.' }, { status: 401 })

export const GET = handle(async () => {
  const user = await getServerUser()
  if (!user) return needLogin()
  return Response.json({ surveys: await listOpenSurveys(user.id) })
})

export const POST = handle(async (request) => {
  const user = await getServerUser()
  if (!user) return needLogin()
  const body = await request.json().catch(() => null)
  const result = await answerSurvey(user.id, body?.surveyId, body?.optionIds)
  if (result.error) return Response.json({ error: result.error }, { status: result.status })
  return Response.json(result)
})
