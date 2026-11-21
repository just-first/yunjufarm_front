import 'server-only'
import { db } from '@/lib/db/supabase.js'

// 손님에게 보일 상품 문구에 쓰면 안 되는 표현을 찾습니다. (식품표시광고법·표시광고법)
//
// AI 판단이 아니라 문자열 대조로 합니다. 법적 위험을 AI에게 맡기지 않습니다. (docs/ai-product-copy.md 3장)
// 기본 목록에 관리자 '금지어 사전'(public.banned_words)을 더해서 씁니다.

// 기본 목록은 bannedWordList.js에 있습니다. (AI 사진 설명 정리도 같은 목록을 씀)
import { CERT_WORDS, DEFAULT_WORDS, banCheckText, splitSentences, squash } from './bannedWordList.js'

export { CERT_WORDS, DEFAULT_WORDS }

let cache = { at: 0, rows: [] }
const CACHE_MS = 60_000

/** 관리자가 금지어를 추가·삭제하면 불러서 다음 검사부터 바로 반영합니다. (src/lib/admin/bannedWords.js) */
export function clearBannedWordsCache() {
  cache = { at: 0, rows: [] }
}

// 관리자 금지어 사전. DB를 못 읽어도 기본 목록으로는 검사해야 하므로 오류는 삼킵니다.
async function adminWords() {
  if (Date.now() - cache.at < CACHE_MS) return cache.rows
  const { data, error } = await db().from('banned_words').select('id, word')
  if (error) {
    console.error('[bannedWords] 금지어 사전을 읽지 못했습니다', error.message)
    return cache.rows
  }
  cache = { at: Date.now(), rows: data.filter((r) => r.word) }
  return cache.rows
}

// 관리자 사전의 단어가 걸리면 적발 횟수(hits)를 올립니다. 검사 결과에는 영향이 없어 실패해도 로그만 남깁니다.
async function countHits(ids) {
  for (const id of ids) {
    try {
      const { data } = await db().from('banned_words').select('hits').eq('id', id).maybeSingle()
      if (data) await db().from('banned_words').update({ hits: data.hits + 1 }).eq('id', id)
    } catch (error) {
      console.error('[bannedWords] 적발 횟수를 올리지 못했습니다', error.message)
    }
  }
}

/**
 * 문구 묶음에서 금지 표현을 찾습니다. 띄어쓰기를 무시하고 비교합니다('면역 력'도 잡힘).
 *
 * @param {Record<string, string | string[]>} texts { 필드 이름: 문구 }
 * @param {{certification?: string | null}} [facts]
 * @returns {Promise<Array<{field: string, type: 'banned', text: string}>>}
 */
export async function findBannedWords(texts, { certification } = {}) {
  const { dictionary, words } = await bannedList({ certification })
  const found = []
  for (const [field, value] of Object.entries(texts)) {
    const text = banCheckText([value].flat().join(' '))
    for (const word of words) {
      if (text.includes(squash(word))) found.push({ field, type: 'banned', text: word })
    }
  }
  countDictionaryHits(dictionary, found.map((f) => f.text))
  return found
}

/**
 * 금지 표현이 든 문장을 뺍니다. 말로 채운 칸처럼 생산자가 저장 전에 다시 보는 글에 씁니다.
 * (저장할 때는 findBannedWords로 막습니다. 여기서 미리 빼고 무엇을 뺐는지 알려 주면 저장에서 막히지 않습니다)
 *
 * @param {Record<string, string>} texts { 칸 이름: 글 }
 * @param {{certification?: string | null, cert?: boolean}} [options] cert: false면 인증 표현은 건드리지 않습니다
 *   (인증 여부를 아직 모를 때. 저장 검사에서 인증 정보와 함께 다시 봅니다)
 * @returns {Promise<{ texts: Record<string, string>, dropped: Array<{field: string, text: string, words: string[]}> }>}
 */
export async function dropBannedSentences(texts, { certification, cert = true } = {}) {
  const { dictionary, words } = await bannedList({ certification, cert })
  const out = {}
  const dropped = []
  for (const [field, value] of Object.entries(texts)) {
    const keep = []
    for (const sentence of splitSentences(value)) {
      const s = banCheckText(sentence)
      const hit = words.filter((w) => s.includes(squash(w)))
      if (hit.length) dropped.push({ field, text: sentence.trim(), words: hit })
      else keep.push(sentence)
    }
    out[field] = keep.join('').trim()
  }
  countDictionaryHits(dictionary, dropped.flatMap((d) => d.words))
  return { texts: out, dropped }
}

async function bannedList({ certification, cert = true }) {
  const certified = squash(certification)
  const dictionary = await adminWords()
  const words = [
    ...new Set([
      ...DEFAULT_WORDS,
      ...dictionary.map((r) => r.word),
      ...(cert ? CERT_WORDS.filter((w) => !certified.includes(squash(w))) : []),
    ]),
  ]
  return { dictionary, words }
}

function countDictionaryHits(dictionary, hit) {
  const hitWords = new Set(hit.map(squash))
  const hitIds = dictionary.filter((r) => hitWords.has(squash(r.word))).map((r) => r.id)
  if (hitIds.length) void countHits(hitIds)
}
