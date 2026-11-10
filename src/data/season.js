export const currentMonth = () => new Date().getMonth() + 1

// 날마다 1씩 늘어나는 수. '오늘의 추천'을 날짜마다 바꿀 때 씁니다.
export const todayIndex = () => Math.floor(Date.now() / 86_400_000)

// products.js의 season 문자열('9월 ~ 11월', '9월 ~ 이듬해 2월', '연중')로 제철 여부를 판단합니다.
export function isInSeason(product, month) {
  if (product.season === '연중') return true
  const m = product.season.match(/(\d+)월\s*~\s*(?:이듬해\s*)?(\d+)월/)
  if (!m) return false
  const start = Number(m[1])
  const end = Number(m[2])
  // 12월 ~ 4월처럼 해를 넘기는 기간은 시작 월 이후이거나 끝 월 이전이면 제철입니다.
  return start <= end ? month >= start && month <= end : month >= start || month <= end
}
