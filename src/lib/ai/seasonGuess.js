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

const SYSTEM = `너는 한국 농산물의 제철을 알려주는 도우미야.
상품 이름(과 원물·원산지)을 보고, 한국에서 그 품목이 일반적으로 수확·출하되는 제철을 한 줄로만 답해.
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
      maxTokens: 20,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    // 띄어쓰기 차이('9월~11월')는 맞춰 줍니다.
    const season = answer.trim().replace(/\s*~\s*/, ' ~ ').replace(/^["'“]|["'”]$/g, '')
    return validSeason(season) ? season : null
  } catch (error) {
    console.warn('[seasonGuess] 제철을 채우지 못했습니다', error.message)
    return null
  }
}
