import 'server-only'
import { adminFromRequest } from './apiGuard.js'
import { db, must } from '@/lib/db/supabase.js'

// 관리자 → 챗봇 관리의 "공통 지식"(chatbot_knowledge)과 "빠른 버튼"(chatbot_quick_buttons).
// 공통 지식은 상추봇 답변 근거(src/lib/ai/support/siteKnowledge.js)로, 빠른 버튼은 채팅창 첫 화면 버튼으로 쓰입니다.

export const MAX_BUTTONS = 6
const KINDS = ['knowledge', 'buttons']

const fail = (error, status = 400) => ({ error, status })
const koreaDate = (iso) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
const text = (v) => (typeof v === 'string' ? v.trim() : '')

const knowledgeView = (k) => ({ id: k.id, title: k.title, body: k.body, active: k.active, updatedAt: koreaDate(k.updated_at) })
const buttonView = (b) => ({ id: b.id, label: b.label, message: b.message, order: b.sort_order, enabled: b.active })

const KNOWLEDGE_COLS = 'id, title, body, active, updated_at'
const BUTTON_COLS = 'id, label, message, sort_order, active'

// ---- API 라우트 공용 ----

/** 관리자 확인 + kind 확인 + 본문 읽기. 막히면 { response } */
export async function readChatbotRequest(request, params) {
  const admin = await adminFromRequest(request)
  if (!admin) return { response: Response.json({ error: '관리자 권한이 필요합니다.' }, { status: 401 }) }
  const { kind, id } = await params
  if (!KINDS.includes(kind)) return { response: Response.json({ error: '없는 항목 종류입니다.' }, { status: 404 }) }
  if (request.method === 'DELETE') return { admin, kind, id }
  try {
    return { admin, kind, id, body: await request.json() }
  } catch {
    return { response: Response.json({ error: '잘못된 요청 형식입니다.' }, { status: 400 }) }
  }
}

export const replyResult = (result, status = 200) =>
  result.error ? Response.json({ error: result.error }, { status: result.status ?? 400 }) : Response.json(result, { status })

// ---- 읽기 ----

export async function listKnowledge() {
  const rows = must(await db().from('chatbot_knowledge').select(KNOWLEDGE_COLS).order('updated_at', { ascending: false }))
  return rows.map(knowledgeView)
}

export async function listQuickButtons() {
  return must(await db().from('chatbot_quick_buttons').select(BUTTON_COLS).order('sort_order')).map(buttonView)
}

// ---- 쓰기 ----

function knowledgeRow(body, partial) {
  const row = {}
  if (!partial || body?.title !== undefined) {
    const title = text(body?.title)
    if (!title) return fail('제목을 입력하세요.')
    if (title.length > 100) return fail('제목은 100자까지 넣을 수 있어요.')
    row.title = title
  }
  if (!partial || body?.body !== undefined) {
    const content = text(body?.body)
    if (!content) return fail('내용을 입력하세요.')
    if (content.length > 4000) return fail('내용은 4,000자까지 넣을 수 있어요.')
    row.body = content
  }
  if (body?.active !== undefined) row.active = Boolean(body.active)
  return { row }
}

function buttonRow(body, partial) {
  const row = {}
  if (!partial || body?.label !== undefined) {
    const label = text(body?.label)
    if (!label) return fail('버튼 이름을 입력하세요.')
    if (label.length > 10) return fail('버튼 이름은 10자까지 넣을 수 있어요.')
    row.label = label
  }
  if (!partial || body?.message !== undefined) {
    const message = text(body?.message)
    if (!message) return fail('보낼 메시지를 입력하세요.')
    if (message.length > 200) return fail('메시지는 200자까지 넣을 수 있어요.')
    row.message = message
  }
  if (body?.enabled !== undefined) row.active = Boolean(body.enabled)
  return { row }
}

/** 새 항목 → { item } */
export async function createChatbotItem(kind, body, adminId) {
  if (kind === 'knowledge') {
    const { error, row } = knowledgeRow(body, false)
    if (error) return fail(error)
    const [item] = must(
      await db().from('chatbot_knowledge').insert({ ...row, updated_by: adminId ?? null }).select(KNOWLEDGE_COLS),
    )
    return { item: knowledgeView(item) }
  }
  const { error, row } = buttonRow(body, false)
  if (error) return fail(error)
  const existing = must(await db().from('chatbot_quick_buttons').select('sort_order'))
  if (existing.length >= MAX_BUTTONS) return fail(`버튼은 최대 ${MAX_BUTTONS}개까지 만들 수 있습니다.`)
  const order = existing.reduce((max, b) => Math.max(max, b.sort_order), 0) + 1
  const [item] = must(await db().from('chatbot_quick_buttons').insert({ ...row, sort_order: order }).select(BUTTON_COLS))
  return { item: buttonView(item) }
}

/** 고치기 → { item } */
export async function updateChatbotItem(kind, id, body, adminId) {
  const knowledge = kind === 'knowledge'
  const { error, row } = knowledge ? knowledgeRow(body, true) : buttonRow(body, true)
  if (error) return fail(error)
  if (!Object.keys(row).length) return fail('바꿀 내용이 없습니다.')
  const table = knowledge ? 'chatbot_knowledge' : 'chatbot_quick_buttons'
  const patch = knowledge ? { ...row, updated_by: adminId ?? null, updated_at: new Date().toISOString() } : row
  const [item] = must(await db().from(table).update(patch).eq('id', id).select(knowledge ? KNOWLEDGE_COLS : BUTTON_COLS))
  if (!item) return fail('없는 항목입니다.', 404)
  return { item: knowledge ? knowledgeView(item) : buttonView(item) }
}

/** 삭제 → { ok } */
export async function deleteChatbotItem(kind, id) {
  const table = kind === 'knowledge' ? 'chatbot_knowledge' : 'chatbot_quick_buttons'
  const rows = must(await db().from(table).delete().eq('id', id).select('id'))
  if (!rows.length) return fail('없는 항목입니다.', 404)
  return { ok: true }
}

/** 빠른 버튼 순서 바꾸기 { ids: [...] } → { items } */
export async function reorderQuickButtons(ids) {
  if (!Array.isArray(ids) || !ids.length) return fail('순서를 보내주세요.')
  const current = must(await db().from('chatbot_quick_buttons').select('id'))
  const known = new Set(current.map((b) => b.id))
  if (ids.length !== known.size || !ids.every((id) => known.has(id))) {
    return fail('버튼 목록이 바뀌었습니다. 새로고침 후 다시 해 주세요.', 409)
  }
  await Promise.all(ids.map((id, i) => db().from('chatbot_quick_buttons').update({ sort_order: i + 1 }).eq('id', id).then(must)))
  return { items: await listQuickButtons() }
}
