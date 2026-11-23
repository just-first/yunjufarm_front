// 부가세 신고 자료의 기간. 화면(기간 고르기)과 서버가 같이 씁니다.
//   '2026-11'   한 달
//   '2026-Q4'   분기 (예정·확정 신고 단위: 1~3·4~6·7~9·10~12월)
//   '2026-H2'   반기 (일반과세자 확정 신고 단위: 1기 1~6월 · 2기 7~12월)
// 날짜는 한국 시간으로 나눕니다. to는 그 기간 다음 날 0시(포함하지 않음)입니다.

const KST_OFFSET_MS = 9 * 3600_000

const kstStart = (year, month) => new Date(Date.UTC(year, month - 1, 1) - KST_OFFSET_MS)

/** @returns {{ key: string, label: string, from: Date, to: Date } | null} */
export function parseVatPeriod(text) {
  const m = String(text ?? '').match(/^(\d{4})-(?:(\d{2})|Q([1-4])|H([12]))$/)
  if (!m) return null
  const year = Number(m[1])
  if (year < 2020 || year > 2100) return null
  let first
  let months
  let label
  if (m[2]) {
    first = Number(m[2])
    if (first < 1 || first > 12) return null
    months = 1
    label = `${year}년 ${first}월`
  } else if (m[3]) {
    first = (Number(m[3]) - 1) * 3 + 1
    months = 3
    label = `${year}년 ${m[3]}분기 (${first}~${first + 2}월)`
  } else {
    first = m[4] === '1' ? 1 : 7
    months = 6
    label = `${year}년 ${m[4]}기 (${first}~${first + 5}월)`
  }
  return { key: m[0], label, from: kstStart(year, first), to: kstStart(year, first + months) }
}

/** 지금(한국 시간) 기준 고를 수 있는 기간: 최근 13개월 · 최근 5분기 · 최근 3반기. 가장 최근이 앞입니다. */
export function vatPeriodChoices(now = new Date()) {
  const k = new Date(now.getTime() + KST_OFFSET_MS)
  const y = k.getUTCFullYear()
  const mo = k.getUTCMonth() + 1
  const pad = (n) => String(n).padStart(2, '0')
  const months = Array.from({ length: 13 }, (_, i) => {
    const d = new Date(Date.UTC(y, mo - 1 - i, 1))
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`
  })
  const q = Math.ceil(mo / 3)
  const quarters = Array.from({ length: 5 }, (_, i) => {
    const n = (y * 4 + (q - 1) - i)
    return `${Math.floor(n / 4)}-Q${(n % 4) + 1}`
  })
  const h = mo <= 6 ? 1 : 2
  const halves = Array.from({ length: 3 }, (_, i) => {
    const n = y * 2 + (h - 1) - i
    return `${Math.floor(n / 2)}-H${(n % 2) + 1}`
  })
  const toChoice = (key) => ({ value: key, label: parseVatPeriod(key).label })
  return { months: months.map(toChoice), quarters: quarters.map(toChoice), halves: halves.map(toChoice) }
}

/** 지난달 (기본으로 보여 줄 기간) */
export function lastMonthKey(now = new Date()) {
  const k = new Date(now.getTime() + KST_OFFSET_MS)
  const d = new Date(Date.UTC(k.getUTCFullYear(), k.getUTCMonth() - 1, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}
