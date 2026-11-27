// 상추봇 답을 고객에게 보내기 전에 마지막으로 거르는 곳입니다.
//
// 프롬프트(원칙 2·13)로 막아도 모델이 가끔 아래처럼 씁니다. (2026-11-27 함정 질문 72개 시험에서 2건)
//  - 혼잣말: "답변 맨 앞에 붙여야 하는 규칙을 따라야 하므로 정정하겠습니다." 뒤에 같은 답을 한 번 더 씀
//  - 가짜 주소: "https://example.com 대신 경로로 안내드리면, ..."
// 그래서 문장 단위로 보고, 혼잣말 문장은 빼고, 스스로 고치겠다는 문장이 나오면 그 뒤(다시 쓴 답)는 버립니다.
// 앞에서 이미 답을 끝냈기 때문입니다. 주소는 /products/... 경로만 남기고 도메인은 지웁니다.
// 같은 문장이 두 번 나오면 두 번째는 뺍니다.
//
// 스트리밍에서도 쓸 수 있게 조각을 받아 문장이 끝날 때마다 내보냅니다. (createAnswerCleaner)

// 이 문장이 나오면 여기서부터 끝까지 버립니다. (앞 답을 고쳐 다시 쓰는 신호)
const RESTART = [
  /정정하겠습니다|정정할게요|다시 답변(?:드리|하)겠습니다|다시 작성하겠습니다/,
  /\bLet me (?:correct|fix|rewrite|redo|revise)\b|\bthe actual answer\b/i, // 영어 혼잣말 (2026-11-27 재시험)
]
// "https://example.com 대신 경로로 안내드리면, 상세 페이지는 /products/x 에서 ..." 처럼 앞 절만 혼잣말이면 그 절만 뗍니다.
const META_CLAUSE = /^(\s*)[^,!?\n]*대신[^,.!?\n]{0,40}(?:안내드리면|알려드리면|드리면),\s*/
// 이 문장만 뺍니다. (지침·작업 과정을 말하는 문장)
const META = [
  /(?:규칙|원칙|지침)[^.!?\n]{0,30}(?:따라야 하므로|붙여야 하|따르겠습니다)/,
  /대신[^.!?\n]{0,40}(?:안내드리면|알려드리면|드리면)/,
  /원칙\s*\d+|\[사이트 정보\]|\[운영 지식\]|\[자주 묻는 질문\]|\[관리자가 확인한 답변\]/,
  /시스템 프롬프트에|지침에 따라|프롬프트에 따라/,
  /^(?:Hmm|Wait|Oops)[,.:!]|\bviolat\w*\s+(?:the\s+)?rules?\b|\bthe instructions? about\b/i,
]
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g
// http(s) 주소: 뒤에 경로가 있으면 경로만 남깁니다. (https://example.com/products/pear → /products/pear)
const URL_RE = /\bhttps?:\/\/[^\s/)]+(\/[^\s)]*)?/gi
const WWW_RE = /\bwww\.[a-z0-9-]+(?:\.[a-z0-9-]+)+(\/[^\s)]*)?/gi
// 주소를 쓰다가 스스로 부정한 꼬리: "https://ex 가 아니라 /products/a", "https://example.com 대신 아래 페이지",
// "https://www.google.com 같은 외부 주소는 아니고, 상세 페이지는 …" → 주소와 꼬리를 함께 지웁니다.
const NEGATED_URL = /(?:\bhttps?:\/\/|\bwww\.)\S*\s*(?:같은\s*)?(?:외부\s*)?(?:주소(?:는|가)?\s*)?(?:대신|말고|(?:가|이|는|은)?\s*아니(?:라|고)),?\s*/gi

// 문장 끝: . ! ? 뒤에 공백이 오거나, 줄바꿈. (주소 속 점에서 자르지 않게 공백까지 봅니다)
const BOUNDARY = /[.!?](?=\s)|\n/g

function stripUrls(sentence) {
  // 이메일 주소(고객센터 메일)는 지우지 않게 잠시 빼 둡니다.
  const emails = []
  // 자리표시 문자는 답변에 나올 일이 없는 사용자 영역 문자(U+E000)입니다.
  let s = sentence.replace(EMAIL, (m) => `${emails.push(m) - 1}`)
  s = s.replace(NEGATED_URL, '')
  s = s.replace(URL_RE, (_, path) => path ?? '').replace(WWW_RE, (_, path) => path ?? '')
  s = s.replace(/(\d+)/g, (_, i) => emails[Number(i)])
  // 마크다운 굵게(**상품명**)는 채팅창에 별표로 보이므로 글자만 남깁니다.
  s = s.replace(/\*\*([^*\n]+)\*\*/g, '$1')
  // 주소를 지운 자리의 "에서/에" 앞 공백·빈 괄호를 정리합니다.
  return s.replace(/\(\s*\)/g, '').replace(/[ \t]{2,}/g, ' ')
}

const keyOf = (s) => s.replace(/\s+/g, '').replace(/[.!?。,]+$/, '')

/**
 * 조각을 넣으면(push) 내보내도 되는 글자를 돌려줍니다. 끝나면 end()로 남은 글자를 받습니다.
 * stopped: 스스로 고치는 문장이 나와 나머지를 버리는 중인지 (스트림을 일찍 끊어도 됨)
 * removed: 뺀 문장 수 (기록·시험용)
 */
export function createAnswerCleaner() {
  let buf = ''
  let stopped = false
  let removed = 0
  let started = false
  let pending = 0 // 아직 내보내지 않은 줄바꿈 수. 다음 문장이 남을 때만 붙여, 문장을 빼도 빈 줄이 겹치거나 끝에 남지 않습니다.
  const seen = new Set()

  const clean = (segment) => {
    if (stopped) return ''
    const nl = segment.endsWith('\n')
    let seg = nl ? segment.slice(0, -1) : segment
    if (!seg.trim()) {
      if (started && nl) pending = Math.min(2, pending + 1)
      return ''
    }
    if (META_CLAUSE.test(seg)) {
      seg = seg.replace(META_CLAUSE, '$1')
      removed++
    }
    const body = seg.trim()
    if (RESTART.some((re) => re.test(body))) {
      stopped = true
      removed++
      return ''
    }
    if (!body || META.some((re) => re.test(body))) {
      removed++
      return ''
    }
    let out = stripUrls(seg)
    const key = keyOf(out)
    if (!key || (key.length >= 12 && seen.has(key))) {
      removed++
      return ''
    }
    if (key.length >= 12) seen.add(key)
    if (!started) out = out.trimStart()
    else if (pending) out = '\n'.repeat(pending) + out.trimStart()
    started = true
    pending = nl ? 1 : 0
    return out
  }

  const drain = (final) => {
    let out = ''
    let last = 0
    BOUNDARY.lastIndex = 0
    for (let m; (m = BOUNDARY.exec(buf)); ) {
      const end = m.index + 1
      out += clean(buf.slice(last, end))
      last = end
    }
    buf = buf.slice(last)
    if (final && buf) {
      out += clean(buf)
      buf = ''
    }
    return out
  }

  return {
    push(piece) {
      buf += piece
      return drain(false)
    },
    end() {
      return drain(true).replace(/\s+$/, '')
    },
    get stopped() {
      return stopped
    },
    get removed() {
      return removed
    },
  }
}

/** 한 번에 받은 답 전체를 거릅니다. */
export function cleanAnswer(text) {
  const c = createAnswerCleaner()
  const out = c.push(text) + c.end()
  return { text: out.trim(), removed: c.removed }
}

/** 스트림 조각을 걸러 내보냅니다. 고치는 문장이 나오면 나머지는 받지 않고 끝냅니다. state.filtered: 뺀 문장 수 */
export async function* cleanStream(pieces, state = {}) {
  const c = createAnswerCleaner()
  for await (const piece of pieces) {
    const out = c.push(piece)
    if (out) yield out
    if (c.stopped) break
  }
  const rest = c.end()
  state.filtered = c.removed
  if (rest) yield rest
}
