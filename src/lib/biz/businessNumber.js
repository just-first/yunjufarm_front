// 사업자등록번호 형식 검사. 화면(입력칸)과 서버가 같이 씁니다.
//
// 10자리 중 마지막 자리는 앞 9자리로 계산하는 검증 숫자라, 오타는 국세청 API를 부르기 전에 걸러집니다.
// (형식이 맞다고 실제로 등록된 번호라는 뜻은 아닙니다. 실제 확인은 src/lib/biz/verify.js)

const WEIGHTS = [1, 3, 7, 1, 3, 7, 1, 3, 5]

/** '235-87-03341' → '2358703341' */
export const normalizeBizNumber = (value) => String(value ?? '').replace(/\D/g, '')

// 테스트용 사업자번호. 국세청·공정위 조회 없이 입점 신청을 접수합니다(관리자 승인은 그대로 필요).
// 검증 숫자도 맞는 번호라 형식 검사는 통과합니다. 실제 오픈 전에 이 번호로 승인된 판매자는 정리하세요.
export const TEST_BIZ_NUMBER = '000-00-00000'

/** 테스트용 사업자번호인지 */
export const isTestBizNumber = (value) => normalizeBizNumber(value) === normalizeBizNumber(TEST_BIZ_NUMBER)

/** '2358703341' → '235-87-03341' (10자리가 아니면 그대로) */
export function formatBizNumber(value) {
  const d = normalizeBizNumber(value)
  return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}` : String(value ?? '')
}

/** 10자리이고 검증 숫자가 맞는지 */
export function isValidBizNumber(value) {
  const d = normalizeBizNumber(value)
  if (!/^\d{10}$/.test(d)) return false
  const digits = [...d].map(Number)
  let sum = WEIGHTS.reduce((acc, w, i) => acc + digits[i] * w, 0)
  sum += Math.floor((digits[8] * 5) / 10)
  return (10 - (sum % 10)) % 10 === digits[9]
}

/** '2024-03-05' · '2024.3.5' · '20240305' → '20240305'. 날짜가 아니면 null */
export function toYmd(value) {
  const m = String(value ?? '').trim().match(/^(\d{4})[-./]?(\d{1,2})[-./]?(\d{1,2})$/)
  if (!m) return null
  const [, y, mo, d] = m
  const date = new Date(Number(y), Number(mo) - 1, Number(d))
  if (date.getMonth() !== Number(mo) - 1 || date.getDate() !== Number(d)) return null
  return `${y}${mo.padStart(2, '0')}${d.padStart(2, '0')}`
}
