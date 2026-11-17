import { requireAdmin } from '@/lib/admin/apiGuard.js'
import { createContent, isContentKind, reorderContent } from '@/lib/admin/content.js'
import { handle } from '@/lib/api/handle.js'

// 관리자 → 콘텐츠 관리. kind: banners | popups | sections | notices | faqs | surveys
// POST  /api/admin/content/:kind   새 항목 { ...내용 }          → { item }
// PATCH /api/admin/content/:kind   순서 바꾸기 { ids: [...] }    → { items }

async function readRequest(request, params) {
  const denied = await requireAdmin(request)
  if (denied) return { response: denied }
  const { kind } = await params
  if (!isContentKind(kind)) return { response: Response.json({ error: '없는 콘텐츠 종류입니다.' }, { status: 404 }) }
  try {
    return { kind, body: await request.json() }
  } catch {
    return { response: Response.json({ error: '잘못된 요청 형식입니다.' }, { status: 400 }) }
  }
}

const reply = (result, status = 200) =>
  result.error ? Response.json({ error: result.error }, { status: result.status ?? 400 }) : Response.json(result, { status })

export const POST = handle(async (request, { params }) => {
  const { response, kind, body } = await readRequest(request, params)
  if (response) return response
  return reply(await createContent(kind, body), 201)
})

export const PATCH = handle(async (request, { params }) => {
  const { response, kind, body } = await readRequest(request, params)
  if (response) return response
  return reply(await reorderContent(kind, body?.ids))
})
