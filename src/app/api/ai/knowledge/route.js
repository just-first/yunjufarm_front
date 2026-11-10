import { requireAdmin } from '@/lib/admin/apiGuard.js'
import { refreshKnowledge } from '@/lib/ai/support/prompt.js'
import { handle } from '@/lib/api/handle.js'
import { db, must } from '@/lib/db/supabase.js'

// 상추봇 RAG 검색 색인(knowledge_chunks)을 확인하고 맞춥니다. (관리자 전용)
//
// GET  /api/ai/knowledge   { active, inactive, bySource: { product: 18, faq: 30, … }, updatedAt }
//   updatedAt: 가장 최근에 바뀐 색인 행의 시각(ISO). 색인이 비어 있으면 null
// POST /api/ai/knowledge   지금 바로 색인을 맞춥니다. { embedded, revived, deactivated, total }
//   평소에는 상담·상품 등록·관리자 답변 저장 뒤에 자동으로 맞춰지므로, OPENROUTER_API_KEY를
//   처음 넣었을 때나 색인이 비어 "전체 정보로 답합니다" 로그가 계속 보일 때 부르세요.

export const GET = handle(async (request) => {
  const denied = await requireAdmin(request)
  if (denied) return denied

  const rows = must(await db().from('knowledge_chunks').select('source_type, is_active, updated_at'))
  const bySource = {}
  for (const r of rows.filter((r) => r.is_active)) bySource[r.source_type] = (bySource[r.source_type] ?? 0) + 1
  const active = rows.filter((r) => r.is_active).length
  // ISO 문자열은 글자 순서가 곧 시간 순서입니다.
  const updatedAt = rows.reduce((latest, r) => (r.updated_at > latest ? r.updated_at : latest), '') || null
  return Response.json({ active, inactive: rows.length - active, bySource, updatedAt })
})

export const POST = handle(async (request) => {
  const denied = await requireAdmin(request)
  if (denied) return denied

  const result = await refreshKnowledge({ force: true })
  if (!result) {
    return Response.json(
      { error: '색인을 맞추지 못했습니다. 서버 로그와 OPENROUTER_API_KEY·Supabase 설정을 확인하세요.' },
      { status: 500 },
    )
  }
  return Response.json(result)
})
