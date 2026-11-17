import { requireAdmin } from '@/lib/admin/apiGuard.js'
import { deleteContent, editContent, isContentKind, toggleContent } from '@/lib/admin/content.js'
import { handle } from '@/lib/api/handle.js'

// 관리자 → 콘텐츠 관리의 항목 하나. kind: banners | popups | sections | notices | faqs | surveys
// PATCH  /api/admin/content/:kind/:id  { action: 'edit', ...내용 } | { action: 'toggle', on }  → { item }
// DELETE /api/admin/content/:kind/:id                                                          → 204

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function target(request, params) {
  const denied = await requireAdmin(request)
  if (denied) return { response: denied }
  const { kind, id } = await params
  if (!isContentKind(kind) || !UUID.test(id)) return { response: Response.json({ error: '없는 항목입니다.' }, { status: 404 }) }
  return { kind, id }
}

export const PATCH = handle(async (request, { params }) => {
  const { response, kind, id } = await target(request, params)
  if (response) return response

  let body
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: '잘못된 요청 형식입니다.' }, { status: 400 })
  }

  const result =
    body?.action === 'toggle'
      ? await toggleContent(kind, id, body.on)
      : body?.action === 'edit'
        ? await editContent(kind, id, body)
        : { error: '알 수 없는 작업입니다.' }
  if (result.error) return Response.json({ error: result.error }, { status: result.status ?? 400 })
  return Response.json({ item: result.item })
})

export const DELETE = handle(async (request, { params }) => {
  const { response, kind, id } = await target(request, params)
  if (response) return response

  const result = await deleteContent(kind, id)
  if (result.error) return Response.json({ error: result.error }, { status: result.status ?? 400 })
  return new Response(null, { status: 204 })
})
