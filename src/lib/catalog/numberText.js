// 사람이 적은 가격·수량 글자를 숫자로 읽습니다. (엑셀 올리기·상품 저장 검사에서 같이 씁니다)
//
//   '45000' '45,000' '45,000원' '10개' '5kg' '30일'  → 그대로 숫자
//   '4만5천원' → 45000   '3만원' → 30000   '1.5만' → 15000   '2천' → 2000
//
// 숫자만 남기고 다 지우면 '4만5천원'이 45, '-5'가 5가 되는 식으로 엉뚱하게 읽히므로,
// 알아볼 수 없는 글자(음수·설명 문구 등)가 섞이면 추측하지 않고 NaN을 돌려줍니다.

// 숫자 뒤에 붙어도 되는 단위 글자 (가격·수량·무게·기간)
const SUFFIX = /(원|개|kg|g|l|ml|일|박스|봉|봉지|팩|입|송이|포기|단|마리|병|통|ea)$/i
const NUM = '(\\d+(?:\\.\\d+)?)'
const KOREAN = new RegExp(`^(?:${NUM}만)?(?:${NUM}천)?(?:${NUM}백)?${NUM}?$`)

/**
 * @param {unknown} value
 * @returns {number} 읽은 숫자(0 이상). 알아볼 수 없으면 NaN
 */
export function parseNumberText(value) {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? value : NaN
  let text = String(value ?? '').replace(/[\s,]/g, '').replace(/^₩/, '')
  if (!text) return NaN
  text = text.replace(SUFFIX, '')
  const m = KOREAN.exec(text)
  if (!m || !m.slice(1).some(Boolean)) return NaN
  const [man, cheon, baek, rest] = m.slice(1).map((v) => (v ? Number(v) : 0))
  const total = man * 10000 + cheon * 1000 + baek * 100 + rest
  // 1.1만처럼 소수를 곱하면 11000.000000000002가 되므로 소수 둘째 자리에서 맞춥니다.
  return Math.round(total * 100) / 100
}

/**
 * 0 이상의 정수로 읽습니다. 소수·음수·알아볼 수 없는 글자면 NaN
 * @param {unknown} value
 */
export function parseWholeNumber(value) {
  const n = parseNumberText(value)
  return Number.isInteger(n) ? n : NaN
}
