import { randomUUID } from 'node:crypto'
import { after } from 'next/server'
import { company } from '@/data/company.js'
import { FEATURE_MODELS } from '@/lib/ai/models.js'
import { chat, chatStream } from '@/lib/ai/openrouter.js'
import { maskConversation } from '@/lib/ai/privacy.js'
import { takeQuota } from '@/lib/api/quota.js'
import { cleanAnswer, cleanStream } from '@/lib/ai/support/answerFilter.js'
import { logChat } from '@/lib/ai/support/chatLog.js'
import { bumpHits, findCachedAnswer } from '@/lib/ai/support/faqStore.js'
import { fixedAnswer } from '@/lib/ai/support/fixedAnswers.js'
import { UNANSWERED_MARK, buildSupportPrompt, refreshKnowledge } from '@/lib/ai/support/prompt.js'

// 상추봇(고객 상담) 전용 엔드포인트입니다.
//
// 브라우저에서 OpenRouter를 직접 부르면 API 키가 노출되므로 이 라우트를 거칩니다.
// 누구나 부를 수 있는 공개 엔드포인트라서, 시스템 프롬프트·모델·토큰 수는 전부 서버가
// 정합니다. 클라이언트가 system을 보낼 수 있으면 상추봇 규칙을 지우고 우리 크레딧으로
// 아무 일이나 시키는 범용 AI 프록시가 되기 때문입니다.
// (서버 코드에서 다른 용도로 AI를 쓰려면 이 라우트 대신 chat()을 직접 부르세요)
//
// 상담은 전부 chat_messages에 기록합니다. 근거가 없어 답하지 못한 질문은 failed로 남고,
// 관리자가 챗봇 관리 화면에서 답변을 달면(chatbot_cache) 같은 질문엔 AI 없이 그 답을 바로 보내고,
// 비슷한 질문엔 AI가 그 답을 근거로 답합니다.
//
// 요청:  { input, stream?, sessionId? }  sessionId는 첫 응답에서 받은 값을 계속 보내면 대화가 묶입니다.
// 응답:  한 번에 받기 → { text, messageId, sessionId }
//        스트리밍     → 본문은 답변 글자, 헤더 X-Chat-Message-Id · X-Chat-Session-Id
// messageId는 고객이 "도움 안 됨"을 누를 때 /api/ai/feedback에 보냅니다.

// 상담은 짧게 자주 주고받으므로 빠르고 싼 모델을 씁니다.
const MODEL = FEATURE_MODELS.chat
// 낮을수록 사이트 정보에 붙어 답하고 덜 지어냅니다.
const TEMPERATURE = 0.3
// 채팅창 답변은 2~4문장이면 충분하지만, 한글은 글자당 토큰을 많이 써서 상품 여러 개를 설명하면
// 600토큰으로는 문장 중간에서 잘렸습니다. 끝까지 쓰는 데 충분하게 두고, 길이는 프롬프트(2~4문장)로 맞춥니다.
// 크레딧은 실제로 쓴 만큼만 나갑니다.
const MAX_TOKENS = 1200
// 그래도 상한에 걸려 잘리면(finish_reason 'length') 쓰던 답 뒤를 이어 쓰게 하는 횟수.
const MAX_CONTINUES = 1
// 이어 쓰고도 끝나지 않으면, 잘린 줄 모르고 읽지 않게 알립니다.
const CUT_NOTE = '\n\n(답변이 길어 여기까지 보여 드렸어요. 더 궁금한 점은 이어서 물어봐 주세요.)'

// 질문 하나의 최대 길이. 긴 글을 통째로 밀어 넣는 걸 막습니다.
const MAX_QUESTION_CHARS = 1000
// 이전 대화는 이만큼만 모델에 보냅니다. 넘치면 오래된 것부터 버립니다.
// 대화가 길다고 거절하면 고객은 상담 도중 막히므로, 거절 대신 잘라냅니다.
const MAX_HISTORY = 20
const MAX_HISTORY_CHARS = 6000

// 전화가 안 되는 시간에도 문의를 남길 수 있게 1:1 문의 게시판도 함께 알립니다.
// 채팅창이 /support를 "1:1 문의 남기기" 버튼으로 바꿔 보여 줍니다.
// AI 답변을 기다리는 최대 시간. 넘으면 끊고 TIMEOUT_MESSAGE로 안내합니다.
const AI_TIMEOUT_MS = 45_000
const TIMEOUT_MESSAGE = `답변이 너무 오래 걸려서 멈췄어요. 잠시 후 다시 물어봐 주세요. 급하시면 고객센터(${company.phone})로 전화 주세요.`
const FALLBACK = `죄송해요, 지금 답변을 드리기 어려워요. 잠시 후 다시 시도하시거나 고객센터(${company.phone})로 전화 주시거나 1:1 문의 게시판(/support)에 남겨 주세요.`

// ── 요청 횟수 제한 ──────────────────────────────────────────
// 한 사람이 같은 요청을 계속 보내 크레딧을 태우는 걸 막습니다.
// 메모리에 두므로 서버를 재시작하면 초기화되고, 서버가 여러 대면 대마다 따로 셉니다.
// 배포 환경이 여러 인스턴스라면 Supabase 테이블 등 공용 저장소로 옮기세요.
const RATE_WINDOW_MS = 60_000
const RATE_LIMIT = 15
const hits = new Map()

function rateLimited(request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local'
  const now = Date.now()
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < RATE_WINDOW_MS)
  recent.push(now)
  hits.set(ip, recent)
  // 오래된 IP가 쌓여 메모리가 늘지 않게 가끔 비웁니다.
  if (hits.size > 5000) {
    for (const [key, times] of hits) if (now - times.at(-1) > RATE_WINDOW_MS) hits.delete(key)
  }
  return recent.length > RATE_LIMIT
}

// 발송 마감(14시)·제철은 한국 시각 기준입니다. 배포 서버는 보통 UTC라서
// new Date()를 그대로 쓰면 9시간 어긋난 발송일을 안내하게 됩니다.
const koreaNow = () => new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Seoul' }))

const STREAM_HEADERS = {
  'Content-Type': 'text/plain; charset=utf-8',
  'Cache-Control': 'no-store',
  // 프록시가 응답을 모아뒀다가 한 번에 보내면 스트리밍 효과가 사라집니다.
  'X-Accel-Buffering': 'no',
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// ── 답변 못 함 표시 떼기 ────────────────────────────────────
// 모델은 근거가 없으면 답변 맨 앞에 UNANSWERED_MARK를 붙입니다(prompt.js 원칙 11).
// 그런데 가끔 맨 앞이 아니라 중간에 붙이기도 해서, 어디에 있든 떼고 붙어 있었는지만 기록에 남깁니다.

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, (c) => `\\${c}`)
const MARK_RE = new RegExp(`${escapeRe(UNANSWERED_MARK)}[ \\t]*`, 'g')

function splitMark(text) {
  if (!text.includes(UNANSWERED_MARK)) return { text, unanswered: false }
  return { text: text.replace(MARK_RE, '').trim(), unanswered: true }
}

// 표시가 여러 조각으로 쪼개져 올 수 있어, 끝부분이 표시의 앞부분처럼 생겼으면 다음 조각이 올 때까지 잡아 둡니다.
// state.unanswered: 답변 어디엔가 표시가 있었는지
async function* stripMark(pieces, state) {
  let buf = ''
  let atStart = true // 답변 맨 앞 공백은 뗍니다. (맨 앞 표시를 뗀 자리에 남는 공백)
  let trimNext = false // 표시 바로 뒤 공백이 다음 조각에 실려 오면 뗍니다.
  const emit = (out) => {
    if (trimNext) out = out.replace(/^[ \t]+/, '')
    if (atStart) out = out.trimStart()
    if (!out) return ''
    trimNext = false
    atStart = false
    return out
  }
  for await (const piece of pieces) {
    buf += piece
    let markAtEnd = false
    if (buf.includes(UNANSWERED_MARK)) {
      state.unanswered = true
      markAtEnd = buf.trimEnd().endsWith(UNANSWERED_MARK)
      buf = buf.replace(MARK_RE, '')
    }
    let keep = 0
    for (let k = Math.min(UNANSWERED_MARK.length - 1, buf.length); k > 0; k--) {
      if (UNANSWERED_MARK.startsWith(buf.slice(-k))) {
        keep = k
        break
      }
    }
    const out = emit(buf.slice(0, buf.length - keep))
    buf = buf.slice(buf.length - keep)
    if (out) yield out
    if (markAtEnd) trimNext = true
  }
  // 표시의 앞부분처럼 생긴 글자만 남고 끝났으면 그대로 내보냅니다.
  const rest = emit(buf)
  if (rest) yield rest
}

// ── 잘린 답 이어 쓰기 ─────────────────────────────────────
// 답이 max_tokens에 걸려 멈추면, 지금까지 쓴 답을 assistant 메시지로 붙여 다시 보내 그 뒤를 이어 쓰게 합니다.
// (Claude는 마지막 assistant 메시지를 이어 씁니다. 끝 공백이 있으면 거절하므로 떼고 보냅니다)

const continued = (messages, sofar) =>
  sofar.trim() ? [...messages, { role: 'assistant', content: sofar.trimEnd() }] : messages

/** 한 번에 받기. 잘리면 이어 쓰고, 그래도 끝나지 않으면 CUT_NOTE를 붙입니다. */
async function chatWhole(messages, options) {
  let sofar = ''
  for (let round = 0; ; round++) {
    let reason = null
    sofar += await chat(continued(messages, sofar), { ...options, onFinish: (r) => (reason = r) })
    if (reason !== 'length') return { text: sofar, truncated: false }
    if (round >= MAX_CONTINUES) return { text: sofar + CUT_NOTE, truncated: true }
  }
}

/** 스트리밍. 잘리면 이어 쓴 조각을 같은 스트림으로 계속 내보냅니다. state.truncated: 끝내 잘렸는지 */
async function* streamWhole(messages, options, state) {
  let sofar = ''
  for (let round = 0; ; round++) {
    let reason = null
    for await (const piece of chatStream(continued(messages, sofar), { ...options, onFinish: (r) => (reason = r) })) {
      sofar += piece
      yield piece
    }
    if (reason !== 'length') return
    if (round >= MAX_CONTINUES) {
      state.truncated = true
      yield CUT_NOTE
      return
    }
  }
}

// ── 입력 검사 ──────────────────────────────────────────────

function toConversation(input) {
  if (typeof input === 'string') return [{ role: 'user', content: input }]
  if (!Array.isArray(input)) return null
  return input
}

/** @returns {{error: string} | {messages: Array<{role: string, content: string}>}} */
function validate(body) {
  if (body?.system !== undefined) {
    return { error: '시스템 프롬프트는 서버가 정합니다. system 없이 보내주세요.' }
  }

  const list = toConversation(body?.input)
  if (!list || list.length === 0) return { error: 'input은 문자열이나 메시지 배열이어야 합니다.' }

  // 'system' 역할을 허용하면 대화 중간에 상추봇 규칙을 덮어쓸 수 있습니다.
  if (list.some((m) => !m || !['user', 'assistant'].includes(m.role) || typeof m.content !== 'string')) {
    return { error: '메시지는 role(user 또는 assistant)과 content(문자열)를 가져야 합니다.' }
  }

  const question = list.at(-1)
  if (question.role !== 'user') return { error: '마지막 메시지는 고객의 질문(user)이어야 합니다.' }
  if (!question.content.trim()) return { error: '질문이 비어 있습니다.' }
  if (question.content.length > MAX_QUESTION_CHARS) {
    return { error: `질문이 너무 깁니다. (최대 ${MAX_QUESTION_CHARS}자)` }
  }

  // 최근 대화만 남깁니다. 앞쪽이 assistant로 시작하면 맥락이 어색하므로 user부터 시작하게 맞춥니다.
  let messages = list.slice(-MAX_HISTORY)
  const size = (arr) => arr.reduce((sum, m) => sum + m.content.length, 0)
  while (messages.length > 1 && (size(messages) > MAX_HISTORY_CHARS || messages[0].role !== 'user')) {
    messages = messages.slice(1)
  }

  return { messages }
}

// ── 라우트 ────────────────────────────────────────────────

export async function POST(request) {
  if (rateLimited(request)) {
    return Response.json({ error: '질문이 너무 잦아요. 잠시 후 다시 시도해 주세요.' }, { status: 429 })
  }
  // 위 제한은 서버 한 대 안에서만 셉니다. 여러 대·하루 전체 상한은 DB에서 셉니다. (src/lib/api/quota.js)
  const blocked = await takeQuota(request, 'chat')
  if (blocked) return Response.json({ error: blocked }, { status: 429 })

  let body
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: '잘못된 요청 형식입니다.' }, { status: 400 })
  }

  const checked = validate(body)
  if (checked.error) return Response.json({ error: checked.error }, { status: 400 })

  // 고객이 적은 전화번호·이메일·계좌번호 같은 개인정보는 여기서 가립니다.
  // 아래로는 가린 대화만 쓰므로 OpenRouter 답변·질문 임베딩·상담 기록 어디에도 원문이 쓰이지 않습니다.
  const messages = maskConversation(checked.messages)
  const question = messages.at(-1).content
  const sessionId = UUID.test(body.sessionId ?? '') ? body.sessionId : randomUUID()
  const messageId = randomUUID()
  const meta = { messageId, sessionId }
  const metaHeaders = { 'X-Chat-Message-Id': messageId, 'X-Chat-Session-Id': sessionId }
  // 응답을 다 보낸 뒤에 기록합니다. 기록이 느려도 고객 답변이 늦어지지 않습니다.
  const record = (answer, result, source) =>
    after(() => logChat({ id: messageId, session_id: sessionId, question, answer, result, source }))

  // 교환·환불처럼 꼭 정해진 안내(1:1 문의 게시판 + 고객센터)로 답해야 하는 질문은 AI 없이 바로 보냅니다.
  const fixed = fixedAnswer(question)
  if (fixed) {
    record(fixed, 'ok', 'knowledge')
    if (!body.stream) return Response.json({ text: fixed, ...meta })
    return new Response(fixed, { headers: { ...STREAM_HEADERS, ...metaHeaders } })
  }

  // 관리자가 답변을 달아 둔 질문이면 AI를 부르지 않고 그 답변을 그대로 보냅니다.
  const cached = await findCachedAnswer(question).catch((error) => {
    console.error('[api/ai] 캐시 답변 조회 실패, AI로 답합니다', error.message)
    return null
  })
  if (cached) {
    after(() => bumpHits(cached))
    record(cached.answer, 'ok', 'cache')
    if (!body.stream) return Response.json({ text: cached.answer, ...meta })
    return new Response(cached.answer, { headers: { ...STREAM_HEADERS, ...metaHeaders } })
  }

  // 검색 색인은 응답을 다 보낸 뒤에 맞춥니다. 1분 안에 이미 맞췄으면 건너뜁니다.
  after(() => refreshKnowledge())

  // "그건 얼마예요?"처럼 앞 질문을 가리키는 말도 찾을 수 있게 바로 앞 질문까지 함께 검색합니다.
  const query = messages
    .filter((m) => m.role === 'user')
    .slice(-2)
    .map((m) => m.content)
    .join('\n')

  // 상품·재고·발송일이 요청 시각 기준이라 매번 새로 만듭니다.
  const prompt = await buildSupportPrompt(koreaNow(), { query, signal: request.signal })
  if (prompt.mode === 'full') console.warn('[api/ai] 검색을 못 써서 사이트 정보 전체로 답합니다')
  const options = {
    system: prompt.system,
    model: MODEL,
    temperature: TEMPERATURE,
    maxTokens: MAX_TOKENS,
    // 고객이 창을 닫으면 OpenRouter 호출도 끊어 크레딧을 아낍니다.
    // 답이 너무 늦으면(이어 쓰기까지 합쳐 AI_TIMEOUT_MS) 끊고 다시 물어 달라고 안내합니다.
    signal: AbortSignal.any([request.signal, AbortSignal.timeout(AI_TIMEOUT_MS)]),
  }

  try {
    if (!body.stream) {
      const whole = await chatWhole(messages, options)
      const { text, unanswered } = splitMark(whole.text)
      // 혼잣말·가짜 주소·다시 쓴 답을 걸러 냅니다. (answerFilter.js)
      const answer = cleanAnswer(text).text || FALLBACK
      record(answer, unanswered || whole.truncated || answer === FALLBACK ? 'failed' : 'ok', 'ai')
      return Response.json({ text: answer, ...meta })
    }

    // 첫 조각을 응답 전에 미리 받아 둡니다. OpenRouter 호출 자체가 실패하면
    // 200으로 빈 답을 보내는 대신 아래 catch에서 502를 돌려주기 위해서입니다.
    const state = { unanswered: false, truncated: false }
    // 표시를 뗀 뒤 혼잣말·가짜 주소·다시 쓴 답을 문장 단위로 걸러 내보냅니다. (answerFilter.js)
    const pieces = cleanStream(stripMark(streamWhole(messages, options, state), state), state)
    const first = await pieces.next()

    let full = first.done ? FALLBACK : first.value
    let cutOff = false
    // after는 응답(스트림)이 다 나간 뒤 실행되므로, 그때 모인 전체 답변을 기록합니다.
    after(() =>
      logChat({
        id: messageId,
        session_id: sessionId,
        question,
        answer: full,
        // 끝내 잘린 답(truncated)도 관리자 챗봇 관리의 '답변 못 함'에 올려 답변을 보충하게 합니다.
        result: state.unanswered || state.truncated || first.done || cutOff ? 'failed' : 'ok',
        source: 'ai',
      }),
    )

    const encoder = new TextEncoder()
    const stream = new ReadableStream({
      async start(controller) {
        try {
          controller.enqueue(encoder.encode(full))
          for await (const piece of pieces) {
            full += piece
            controller.enqueue(encoder.encode(piece))
          }
        } catch (error) {
          if (request.signal.aborted) return
          console.error('[api/ai] 스트리밍 중 오류', error)
          cutOff = true
          // 답이 중간에 끊기면 고객이 끝까지 읽은 줄 오해할 수 있어 끊겼다고 알립니다.
          controller.enqueue(encoder.encode(`\n\n(답변이 중간에 끊겼어요. ${error?.name === 'TimeoutError' ? TIMEOUT_MESSAGE : FALLBACK})`))
        } finally {
          try {
            controller.close()
          } catch {
            // 고객이 먼저 연결을 끊었으면 이미 닫혀 있습니다.
          }
        }
      },
      cancel() {
        pieces.return?.()
      },
    })

    return new Response(stream, { headers: { ...STREAM_HEADERS, ...metaHeaders } })
  } catch (error) {
    if (error?.name === 'TimeoutError') {
      console.error('[api/ai] 답변 시간 초과')
      return Response.json({ error: TIMEOUT_MESSAGE }, { status: 504 })
    }
    console.error('[api/ai] 호출 실패', error)
    // 내부 오류 메시지에 키나 모델 정보가 섞일 수 있어 그대로 돌려주지 않습니다.
    // 고객이 막히지 않도록 고객센터 연락처를 함께 보냅니다.
    return Response.json({ error: FALLBACK }, { status: 502 })
  }
}
