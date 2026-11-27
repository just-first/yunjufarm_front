// 서버(UTC)와 브라우저가 같은 값을 내야 화면이 어긋나지 않으므로 한국 시간으로 셉니다. (한국은 서머타임이 없어 +9시간 고정)
const KST_OFFSET = 9 * 60 * 60 * 1000

/** 한국 시간 기준 이번 달 (1~12) */
export const currentMonth = () => new Date(Date.now() + KST_OFFSET).getUTCMonth() + 1

// 날마다 1씩 늘어나는 수. '오늘의 추천'을 날짜마다 바꿀 때 씁니다. (한국 자정에 바뀜)
export const todayIndex = () => Math.floor((Date.now() + KST_OFFSET) / 86_400_000)

// 제철은 '9월 ~ 11월', '11월 ~ 이듬해 2월', '연중' 모양으로 저장합니다.
// 등록 화면은 시작 월·끝 월을 골라서 이 모양으로 만들고(formatSeason),
// 예전에 손으로 적은 '9~11월'·'9월-11월'도 읽을 수 있게 조금 넓게 읽습니다(parseSeason).
const RANGE = /(\d{1,2})\s*월?\s*[~∼〜-]\s*(?:이듬해\s*)?(\d{1,2})\s*월/

/** '9월 ~ 11월' → { start: 9, end: 11 }. 읽을 수 없거나 '연중'이면 null */
export function parseSeason(text) {
  const m = RANGE.exec(String(text ?? ''))
  if (!m) return null
  const [start, end] = [Number(m[1]), Number(m[2])]
  if (start < 1 || start > 12 || end < 1 || end > 12) return null
  return { start, end }
}

/** (9, 11) → '9월 ~ 11월', (11, 2) → '11월 ~ 이듬해 2월' */
export const formatSeason = (start, end) => `${start}월 ~ ${end < start ? '이듬해 ' : ''}${end}월`

/** 저장 전에 모양을 맞춥니다. '연중'은 그대로, 읽을 수 없는 글은 빈 값(→ 저장할 때 AI가 채움) */
export function normalizeSeason(text) {
  const value = String(text ?? '').trim()
  if (value === '연중') return value
  const range = parseSeason(value)
  return range ? formatSeason(range.start, range.end) : ''
}

// 상품의 season 문자열로 그 달이 제철인지 판단합니다.
export function isInSeason(product, month) {
  if (product.season === '연중') return true
  const range = parseSeason(product.season)
  if (!range) return false
  const { start, end } = range
  // 12월 ~ 4월처럼 해를 넘기는 기간은 시작 월 이후이거나 끝 월 이전이면 제철입니다.
  return start <= end ? month >= start && month <= end : month >= start || month <= end
}
