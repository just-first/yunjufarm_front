// 챗봇 관리 화면에서 캐시 답변(chatbot_cache)을 저장하는 API 호출입니다.
// 서버 응답(DB 컬럼 이름)을 화면이 쓰는 모양(updatedAt 등)으로 바꿔 돌려줍니다.
// 실패하면 서버가 보낸 이유를 담아 throw 합니다. (중복 질문 등)

const toView = (c) => ({
  id: c.id,
  question: c.question,
  answer: c.answer,
  hits: c.hits,
  sourceMessageId: c.source_message_id,
  updatedAt: new Date(c.updated_at).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }),
})

async function call(url, method, body) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    ...(body && { body: JSON.stringify(body) }),
  })
  if (res.status === 204) return null
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? `저장하지 못했습니다. (${res.status})`)
  return data.item ? toView(data.item) : null
}

/** 상추봇이 답하지 못한 상담(logId)에 답변을 답니다. */
export const answerLog = (logId, { question, answer }) =>
  call(`/api/ai/logs/${logId}/answer`, 'POST', { question, answer })

export const createCache = ({ question, answer }) => call('/api/ai/faq', 'POST', { question, answer })

export const updateCache = (id, { question, answer }) => call(`/api/ai/faq/${id}`, 'PATCH', { question, answer })

export const deleteCache = (id) => call(`/api/ai/faq/${id}`, 'DELETE')

// ---- 공통 지식 · 빠른 버튼 (/api/admin/chatbot/:kind) ----
// 서버가 화면 모양({ id, title, body, active, updatedAt } · { id, label, message, order, enabled })으로 돌려줍니다.

async function send(url, method, body) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    ...(body && { body: JSON.stringify(body) }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? `저장하지 못했습니다. (${res.status})`)
  return data
}

export const createItem = (kind, values) => send(`/api/admin/chatbot/${kind}`, 'POST', values).then((d) => d.item)
export const updateItem = (kind, id, values) => send(`/api/admin/chatbot/${kind}/${id}`, 'PATCH', values).then((d) => d.item)
export const deleteItem = (kind, id) => send(`/api/admin/chatbot/${kind}/${id}`, 'DELETE')
export const reorderButtons = (ids) => send('/api/admin/chatbot/buttons', 'PATCH', { ids }).then((d) => d.items)

// ---- 검색 색인 (/api/ai/knowledge) ----

/** 색인 현황 { active, inactive, bySource, updatedAt } */
export const getIndexStatus = () => send('/api/ai/knowledge', 'GET')

/** 지금 바로 색인을 맞춥니다. { embedded, revived, deactivated, total } */
export const rebuildIndex = () => send('/api/ai/knowledge', 'POST')
