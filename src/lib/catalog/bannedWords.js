import 'server-only'
import { db } from '@/lib/db/supabase.js'

// 손님에게 보일 상품 문구에 쓰면 안 되는 표현을 찾습니다. (식품표시광고법·표시광고법)
//
// AI 판단이 아니라 문자열 대조로 합니다. 법적 위험을 AI에게 맡기지 않습니다. (docs/ai-product-copy.md 3장)
// 기본 목록에 관리자 '금지어 사전'(public.banned_words)을 더해서 씁니다.

export const DEFAULT_WORDS = [
  // 효능·질병 — 일반 식품을 건강기능식품·의약품으로 오인시키는 표현
  '혈압', '혈당', '당뇨', '항암', '암 예방', '면역력', '다이어트', '체중 감량', '피로회복', '해독', '디톡스',
  '염증', '치료', '예방', '노화 방지', '항산화', '숙취', '변비', '불면',
  // 근거 없는 최상급·비교
  // ('100%'·'1등'은 '배 100%', '1등급'처럼 사실인 경우가 많아 넣지 않았습니다)
  '최고', '최상급', '국내 유일', '세계 최초', '최저가', '넘버원',
]

// 인증서가 있을 때만 쓸 수 있는 표현입니다. product_facts.certification에 같은 말이 있으면 허용합니다.
export const CERT_WORDS = ['유기농', '무농약', '친환경', '저농약', '무항생제', 'GAP', 'HACCP']

const squash = (text) => String(text ?? '').replace(/\s+/g, '').toLowerCase()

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
  const certified = squash(certification)
  const dictionary = await adminWords()
  const words = [
    ...new Set([
      ...DEFAULT_WORDS,
      ...dictionary.map((r) => r.word),
      ...CERT_WORDS.filter((w) => !certified.includes(squash(w))),
    ]),
  ]

  const found = []
  for (const [field, value] of Object.entries(texts)) {
    const text = squash([value].flat().join(' '))
    for (const word of words) {
      if (text.includes(squash(word))) found.push({ field, type: 'banned', text: word })
    }
  }
  const hitWords = new Set(found.map((f) => squash(f.text)))
  const hitIds = dictionary.filter((r) => hitWords.has(squash(r.word))).map((r) => r.id)
  if (hitIds.length) void countHits(hitIds)
  return found
}
