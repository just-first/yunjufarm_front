import 'server-only'
import { FEATURE_MODELS } from './models.js'
import { chat } from './openrouter.js'

// 상품을 저장할 때 제철이 비어 있으면 AI가 채웁니다. ('AI로 문구 다듬기'를 안 눌러도 제철 탭·표시에 들어가게)
// 판매자가 직접 적었거나 문구 다듬기에서 채운 값이 있으면 부르지 않습니다. 가공식품은 제철이 없어 부르지 않습니다.
//
// 답은 '9월 ~ 11월' / '12월 ~ 이듬해 2월' 모양만 받습니다. 연중 나오는 품목·모르는 품목은 빈 값으로 둡니다.
// ('연중'으로 넣으면 1년 내내 제철 탭에 들어가 버리기 때문입니다)
// AI가 느리거나 실패해도 상품 저장은 막지 않습니다. 제철만 비어 있게 됩니다.

const TIMEOUT_MS = 8000
const SEASON = /^(\d{1,2})월 ~ (이듬해 )?(\d{1,2})월$/
// 모델이 설명을 먼저 쓰는 경우가 있어, 답 안 어디에 있든 첫 'N월 ~ M월'을 찾습니다.
const SEASON_IN_TEXT = /(\d{1,2})월\s*[~∼〜-]\s*(이듬해\s*)?(\d{1,2})월/

const SYSTEM = `너는 한국 농산물의 제철을 알려주는 도우미야.
상품 이름(과 원물·원산지)을 보고, 한국에서 그 품목이 일반적으로 수확·출하되는 제철을 한 줄로만 답해.
첫 글자부터 답만 써. 품목 설명으로 시작하지 마.
형식: "9월 ~ 11월" 처럼 시작 월과 끝 월. 해를 넘기면 "12월 ~ 이듬해 2월".
1년 내내 비슷하게 나오는 품목이거나, 농산물이 아니거나, 잘 모르면 "없음"이라고만 답해.
설명·따옴표·다른 말은 붙이지 마.`

/** 제철 문자열이 화면·제철 판단(src/data/season.js)이 읽을 수 있는 모양인지 */
export function validSeason(text) {
  const m = SEASON.exec(text)
  if (!m) return false
  const [start, end] = [Number(m[1]), Number(m[3])]
  if (start < 1 || start > 12 || end < 1 || end > 12) return false
  // '이듬해'는 끝 월이 시작 월보다 앞설 때만 맞습니다.
  return m[2] ? end < start : end >= start
}

/** 모델 답에서 제철을 꺼냅니다. 띄어쓰기('9월~11월')·'이듬해' 빠짐은 맞춰 주고, '없음'이면 null */
export function parseSeason(answer) {
  const text = String(answer ?? '').trim().replace(/^["'“]/, '')
  if (text.startsWith('없음')) return null
  // 설명을 먼저 쓰고 마지막 줄에 답을 쓰는 경우가 있어 마지막 줄을 먼저 봅니다.
  const last = text.split('\n').map((l) => l.trim().replace(/^["'“]/, '')).filter(Boolean).at(-1) ?? ''
  if (last.startsWith('없음')) return null
  const m = SEASON_IN_TEXT.exec(last) ?? SEASON_IN_TEXT.exec(text)
  if (!m) return null
  const [start, end] = [Number(m[1]), Number(m[3])]
  const season = `${start}월 ~ ${end < start ? '이듬해 ' : ''}${end}월`
  return validSeason(season) ? season : null
}

/**
 * @param {{name: string, produceItem?: string | null, origin?: string | null}} product
 * @returns {Promise<string | null>} '9월 ~ 11월' 같은 제철, 모르거나 실패하면 null
 */
export async function guessSeason({ name, produceItem, origin }) {
  const facts = [`상품 이름: ${name}`, produceItem && `원물: ${produceItem}`, origin && `원산지: ${origin}`].filter(Boolean)
  try {
    const answer = await chat(facts.join('\n'), {
      system: SYSTEM,
      model: FEATURE_MODELS.season,
      temperature: 0,
      // 너무 짧으면 설명을 먼저 쓴 답이 잘려 빈 값이 됩니다. (80일 때 68번 중 18번 빈 값)
      // 답은 형식 검사(parseSeason → validSeason)를 거치므로 길게 받아도 이상한 값이 저장되지 않습니다.
      maxTokens: 300,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    return parseSeason(answer)
  } catch (error) {
    console.warn('[seasonGuess] 제철을 채우지 못했습니다', error.message)
    return null
  }
}
