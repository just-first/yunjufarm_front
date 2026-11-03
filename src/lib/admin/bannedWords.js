import 'server-only'
import { CERT_WORDS, DEFAULT_WORDS, clearBannedWordsCache } from '@/lib/catalog/bannedWords.js'
import { db, must } from '@/lib/db/supabase.js'

// 관리자 → 금지어 사전(public.banned_words).
// 여기 등록한 단어는 코드에 있는 기본 목록(src/lib/catalog/bannedWords.js)과 함께
// 생산자 상품 소개·AI 상품 문구·레시피·생산자 소개 검사에 쓰입니다. 걸릴 때마다 hits가 1씩 오릅니다.

export const CATEGORIES = ['효능 표현', '과장 광고', '인증 표현', '기타']

const fail = (error, status = 400) => ({ error, status })
const koreaDate = (iso) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
const toView = (w) => ({
  id: w.id,
  word: w.word,
  category: w.category ?? '기타',
  reason: w.reason,
  hits: w.hits,
  addedAt: koreaDate(w.added_at),
})
const COLS = 'id, word, category, reason, hits, added_at'

/** 화면에 같이 보여 줄 코드 속 기본 목록 (고칠 수 없음) */
export const builtInWords = () => ({ defaults: DEFAULT_WORDS, certWords: CERT_WORDS })

export async function listBannedWords() {
  return must(await db().from('banned_words').select(COLS).order('added_at', { ascending: false })).map(toView)
}

/** { word, category, reason } → { item } */
export async function addBannedWord(body) {
  const word = typeof body?.word === 'string' ? body.word.trim() : ''
  if (!word) return fail('금지어를 입력하세요.')
  if (word.length > 50) return fail('금지어는 50자까지 넣을 수 있어요.')
  const category = CATEGORIES.includes(body?.category) ? body.category : '기타'
  const reason = typeof body?.reason === 'string' && body.reason.trim() ? body.reason.trim().slice(0, 200) : null

  const existing = must(await db().from('banned_words').select('word'))
  if (existing.some((w) => w.word.toLowerCase() === word.toLowerCase())) {
    return fail(`"${word}"은(는) 이미 등록된 금지어입니다.`, 409)
  }
  const [item] = must(await db().from('banned_words').insert({ word, category, reason }).select(COLS))
  clearBannedWordsCache()
  return { item: toView(item) }
}

/** → { ok } */
export async function deleteBannedWord(id) {
  const rows = must(await db().from('banned_words').delete().eq('id', id).select('id'))
  if (!rows.length) return fail('없는 금지어입니다.', 404)
  clearBannedWordsCache()
  return { ok: true }
}
