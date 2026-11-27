import 'server-only'
import { createCipheriv, createDecipheriv, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'

// 토스페이먼츠 지급대행 API (서버 전용). 판매자(셀러)에게 정산금을 토스가 대신 보내 줍니다.
// 계약 전이라 기본은 꺼져 있습니다. 켜는 법·한계: docs/toss-payment.md '지급대행' 절
// 공식 문서: https://docs.tosspayments.com/guides/v2/payouts · https://docs.tosspayments.com/reference/additional
//
//   payoutEnabled()                         켜기 스위치 (TOSS_PAYOUT_ENABLED=true + 키 두 개)
//   getBalance()                            잔액 조회 (GET, 암호화 없음)
//   registerSeller(body, { idempotencyKey }) 셀러 등록 (JWE 암호화)
//   getSeller(id)                           셀러 조회
//   requestPayouts(items, { idempotencyKey }) 지급대행 요청, 최대 100건 (JWE 암호화)
//   cancelPayout(id)                        지급대행 요청 취소 (REQUESTED만, 본문 없음 → 암호화 없음)
//   getPayout(id)                           지급대행 요청 조회
//   verifyWebhookSignature(...)             웹훅 서명 확인 (HMAC SHA-256)
//
// 키
//   TOSS_PAYOUT_SECRET_KEY   (선택) 'API 개별 연동 키 > 시크릿 키'(test_sk_/live_sk_). 비우면 결제용 TOSS_SECRET_KEY를 씁니다.
//                            결제를 결제위젯 키(…_gsk_)로 하는 경우에만 따로 넣으세요. 위젯 키로는 지급대행을 부를 수 없어 꺼진 것으로 봅니다.
//   TOSS_PAYOUT_SECURITY_KEY 'API 개별 키 > 보안 키'. 64자 16진수. JWE 암호화·복호화와 웹훅 서명 확인에 씁니다.

const API = 'https://api.tosspayments.com/v2'

export class TossPayoutError extends Error {
  constructor(code, message, status, { traceId, uncertain = false } = {}) {
    super(message)
    this.code = code
    this.status = status
    this.traceId = traceId
    // true면 토스가 요청을 처리했는지 알 수 없습니다(네트워크 오류·5xx·처리 중). 같은 요청을 새로 만들어 다시 보내면 두 번 나갈 수 있습니다.
    this.uncertain = uncertain
  }
}

const securityKeyHex = () => String(process.env.TOSS_PAYOUT_SECURITY_KEY ?? '').trim()
const secretKey = () => String(process.env.TOSS_PAYOUT_SECRET_KEY || process.env.TOSS_SECRET_KEY || '').trim()

/** 지급대행 켜짐 여부. 꺼져 있으면 버튼·라우트가 모두 숨거나 404입니다. */
export function payoutEnabled() {
  if (process.env.TOSS_PAYOUT_ENABLED !== 'true') return false
  const key = secretKey()
  return /^[0-9a-f]{64}$/i.test(securityKeyHex()) && Boolean(key) && !key.includes('_gsk_')
}

// ---------------------------------------------------------------------------
// JWE (Compact Serialization, alg=dir, enc=A256GCM) — Node 내장 crypto로 만듭니다.
// 문서: 보안 키(64자 hex)를 바이트로 바꿔 키로 쓰고, 헤더에 iat(ISO 8601, ±hh:mm)·nonce(UUID 등)를 넣습니다.
// dir이라 암호화된 키 자리는 비어 있습니다: header..iv.ciphertext.tag (RFC 7516)
// ---------------------------------------------------------------------------

const b64url = (buf) => Buffer.from(buf).toString('base64url')
const fromB64url = (s) => Buffer.from(s, 'base64url')

/** 보안 키 hex → 32바이트 */
export function keyBytes(hex = securityKeyHex()) {
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw new TossPayoutError('NO_SECURITY_KEY', '지급대행 보안 키(TOSS_PAYOUT_SECURITY_KEY)가 없거나 64자 16진수가 아닙니다.', 500)
  return Buffer.from(hex, 'hex')
}

/** 한국 시간 'yyyy-MM-ddTHH:mm:ss+09:00' */
export function kstIso(date = new Date()) {
  const local = new Date(date.getTime() + 9 * 3_600_000).toISOString().slice(0, 19)
  return `${local}+09:00`
}

/**
 * 요청 본문(객체·배열)을 JWE 문자열로 암호화합니다.
 * @param {unknown} payload JSON으로 바꿀 값
 * @param {Buffer} key 32바이트 보안 키
 */
export function encryptJwe(payload, key = keyBytes(), { iat = kstIso(), nonce = randomUUID() } = {}) {
  const header = b64url(JSON.stringify({ alg: 'dir', enc: 'A256GCM', iat, nonce }))
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(Buffer.from(header, 'ascii'))
  const text = typeof payload === 'string' ? payload : JSON.stringify(payload)
  const ciphertext = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()])
  return `${header}..${b64url(iv)}.${b64url(ciphertext)}.${b64url(cipher.getAuthTag())}`
}

/** JWE 문자열을 풀어 평문(문자열)을 돌려줍니다. 헤더가 dir/A256GCM이 아니거나 변조됐으면 오류. */
export function decryptJwe(jwe, key = keyBytes()) {
  const parts = String(jwe).trim().split('.')
  if (parts.length !== 5) throw new TossPayoutError('INVALID_JWE', '지급대행 응답 형식(JWE)을 읽지 못했습니다.', 502)
  const [header, encryptedKey, iv, ciphertext, tag] = parts
  let h
  try {
    h = JSON.parse(fromB64url(header).toString('utf8'))
  } catch {
    throw new TossPayoutError('INVALID_JWE', '지급대행 응답 헤더를 읽지 못했습니다.', 502)
  }
  if (h.alg !== 'dir' || h.enc !== 'A256GCM' || encryptedKey !== '' || h.zip) {
    throw new TossPayoutError('INVALID_JWE', `지원하지 않는 JWE 형식입니다. (${h.alg}/${h.enc}${h.zip ? `/${h.zip}` : ''})`, 502)
  }
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, fromB64url(iv))
    decipher.setAAD(Buffer.from(header, 'ascii'))
    decipher.setAuthTag(fromB64url(tag))
    return Buffer.concat([decipher.update(fromB64url(ciphertext)), decipher.final()]).toString('utf8')
  } catch {
    throw new TossPayoutError('INVALID_JWE', '지급대행 응답을 복호화하지 못했습니다. 보안 키를 확인하세요.', 502)
  }
}

const looksLikeJwe = (text) => /^[\w-]+\.[\w-]*\.[\w-]+\.[\w-]+\.[\w-]+$/.test(String(text).trim())

// ---------------------------------------------------------------------------
// API 호출
// ---------------------------------------------------------------------------

async function call(path, { method = 'GET', body, idempotencyKey } = {}) {
  if (!payoutEnabled()) throw new TossPayoutError('PAYOUT_DISABLED', '토스 지급대행이 꺼져 있습니다.', 404)
  const key = keyBytes()
  const encrypted = body !== undefined
  let res
  try {
    res = await fetch(`${API}${path}`, {
      method,
      headers: {
        Authorization: `Basic ${Buffer.from(`${secretKey()}:`).toString('base64')}`,
        // 문서의 요청 예시: 암호화한 본문은 text/plain, 보안 모드 헤더를 붙입니다.
        ...(encrypted && { 'Content-Type': 'text/plain', 'TossPayments-api-security-mode': 'ENCRYPTION' }),
        ...(idempotencyKey && { 'Idempotency-Key': idempotencyKey }),
      },
      ...(encrypted && { body: encryptJwe(body, key) }),
      cache: 'no-store',
    })
  } catch (err) {
    throw new TossPayoutError('NETWORK_ERROR', `토스 서버에 연결하지 못했습니다. (${err.message})`, 502, { uncertain: true })
  }

  const raw = await res.text().catch(() => '')
  let data = {}
  try {
    // ENCRYPTION 요청은 성공·실패 응답 모두 JWE로 옵니다. 그 밖의 응답(GET·취소, 인증 오류 등)은 JSON으로 읽습니다.
    data = JSON.parse(looksLikeJwe(raw) ? decryptJwe(raw, key) : raw || '{}')
  } catch (err) {
    // 성공 응답을 못 읽으면 토스는 처리했을 수 있으니 '결과 모름'으로 올립니다.
    if (res.ok) throw new TossPayoutError(err.code ?? 'INVALID_RESPONSE', err.message || '지급대행 응답을 읽지 못했습니다.', 502, { uncertain: true })
    data = {}
  }
  if (!res.ok) {
    // API v2 에러 객체: { version, traceId, error: { code, message } }
    const code = data.error?.code ?? data.code ?? 'UNKNOWN'
    const message = data.error?.message ?? data.message ?? `지급대행 응답을 읽지 못했습니다. (${res.status})`
    // 409 IDEMPOTENT_REQUEST_PROCESSING: 같은 멱등키 요청이 아직 처리 중 → 결과를 모릅니다.
    const uncertain = res.status >= 500 || code === 'IDEMPOTENT_REQUEST_PROCESSING'
    throw new TossPayoutError(code, message, res.status, { traceId: data.traceId, uncertain })
  }
  return data
}

/** 잔액 조회 → { pendingAmount, availableAmount } (테스트 환경은 availableAmount만) */
export async function getBalance() {
  const data = await call('/balances')
  return data.entityBody ?? {}
}

/** 셀러 등록 → Seller 객체. 같은 판매자를 다시 등록해도 같은 응답이 오도록 멱등키를 넘기세요. */
export async function registerSeller(body, { idempotencyKey } = {}) {
  const data = await call('/sellers', { method: 'POST', body, idempotencyKey })
  return data.entityBody
}

export async function getSeller(id) {
  const data = await call(`/sellers/${encodeURIComponent(id)}`)
  return data.entityBody
}

/**
 * 지급대행 요청. 한 건이라도 실패하면 전체가 실패하고 첫 실패 건의 오류가 옵니다.
 * @param {object[]} items buildPayoutItem()으로 만든 요청들 (최대 100건)
 * @returns {Promise<object[]>} Payout 객체 목록
 */
export async function requestPayouts(items, { idempotencyKey } = {}) {
  if (!Array.isArray(items) || !items.length || items.length > 100) {
    throw new TossPayoutError('INVALID_REQUEST', '지급대행은 한 번에 1~100건까지 요청할 수 있습니다.', 400)
  }
  const data = await call('/payouts', { method: 'POST', body: items, idempotencyKey })
  return data.entityBody?.items ?? []
}

/** REQUESTED 상태(예약 지급)만 취소됩니다. → status가 CANCELED인 Payout 객체 */
export async function cancelPayout(id) {
  const data = await call(`/payouts/${encodeURIComponent(id)}/cancel`, { method: 'POST' })
  return data.entityBody
}

export async function getPayout(id) {
  const data = await call(`/payouts/${encodeURIComponent(id)}`)
  return data.entityBody
}

// ---------------------------------------------------------------------------
// 요청 본문 만들기 (순수 함수 — 문서의 길이·형식 제한을 미리 검사합니다)
// ---------------------------------------------------------------------------

const digits = (v) => String(v ?? '').replace(/\D/g, '')
const text = (v) => String(v ?? '').trim()
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 100

export const BUSINESS_TYPES = ['INDIVIDUAL', 'INDIVIDUAL_BUSINESS', 'CORPORATE']

/** 우리 판매자 id(uuid) → refSellerId (7~20자, 등록 뒤 못 바꿈) */
export const refSellerIdOf = (userId) => `yj${String(userId).replace(/-/g, '').slice(0, 18)}`

/**
 * 셀러 등록 요청 본문.
 * @returns {{ body: object } | { error: string }}
 */
export function buildSellerBody({ refSellerId, businessType, name, representativeName, businessRegistrationNumber, email, phone, bankCode, accountNumber, holderName }) {
  if (!BUSINESS_TYPES.includes(businessType)) return { error: '사업자 유형을 고르세요.' }
  if (text(refSellerId).length < 7 || text(refSellerId).length > 20) return { error: 'refSellerId는 7~20자여야 합니다.' }
  const contact = { email: text(email), phone: digits(phone) }
  if (!isEmail(contact.email)) return { error: '판매자 이메일이 없거나 형식이 맞지 않습니다.' }
  if (contact.phone.length < 8) return { error: '판매자 전화번호가 없거나 너무 짧습니다(숫자 8자 이상).' }

  const account = { bankCode: text(bankCode), accountNumber: digits(accountNumber), holderName: text(holderName) }
  if (!/^\d{2,3}$/.test(account.bankCode)) return { error: '은행 코드(2~3자리 숫자)를 고르세요.' }
  if (!account.accountNumber || account.accountNumber.length > 14) return { error: '계좌번호가 없거나 14자리를 넘습니다.' }
  if (!account.holderName || account.holderName.length > 50) return { error: '예금주가 없거나 50자를 넘습니다.' }

  const body = { refSellerId: text(refSellerId), businessType, account }
  if (businessType === 'INDIVIDUAL') {
    if (!text(representativeName || name)) return { error: '판매자 이름이 없습니다.' }
    body.individual = { name: text(representativeName || name), ...contact }
  } else {
    const company = {
      name: text(name),
      representativeName: text(representativeName),
      businessRegistrationNumber: digits(businessRegistrationNumber),
      ...contact,
    }
    if (!company.name || !company.representativeName) return { error: '상호·대표자명이 없습니다.' }
    if (company.businessRegistrationNumber.length !== 10) return { error: '사업자번호는 숫자 10자리여야 합니다.' }
    body.company = company
  }
  return { body }
}

/**
 * 지급대행 요청 한 건.
 * @param {{ refPayoutId: string, destination: string, amount: number, scheduleType: 'EXPRESS'|'SCHEDULED', payoutDate?: string, description: string, metadata?: object }} p
 * @returns {{ item: object } | { error: string }}
 */
export function buildPayoutItem({ refPayoutId, destination, amount, scheduleType, payoutDate, description, metadata }) {
  if (!text(refPayoutId) || text(refPayoutId).length > 50) return { error: 'refPayoutId는 1~50자여야 합니다.' }
  if (!text(destination)) return { error: '토스 셀러로 등록되지 않은 판매자입니다.' }
  if (!Number.isInteger(amount) || amount <= 0 || amount >= 1_000_000_000) return { error: '지급액은 1원 이상 10억 원 미만이어야 합니다.' }
  if (scheduleType !== 'EXPRESS' && scheduleType !== 'SCHEDULED') return { error: '지급 방식을 고르세요.' }
  if (scheduleType === 'SCHEDULED' && !/^\d{4}-\d{2}-\d{2}$/.test(String(payoutDate ?? ''))) return { error: '예약 지급일을 고르세요.' }
  if (!text(description) || text(description).length > 7) return { error: '적요는 1~7자여야 합니다.' }
  const item = {
    refPayoutId: text(refPayoutId),
    destination: text(destination),
    scheduleType,
    ...(scheduleType === 'SCHEDULED' && { payoutDate }),
    amount: { currency: 'KRW', value: amount },
    transactionDescription: text(description),
    ...(metadata && { metadata }),
  }
  return { item }
}

// ---------------------------------------------------------------------------
// 웹훅 서명
// 문서: '{WEBHOOK_PAYLOAD}:{tosspayments-webhook-transmission-time}'을 보안 키로 HMAC SHA-256 한 값이
// tosspayments-webhook-signature의 'v1:' 뒤 값(base64, 쉼표로 여러 개) 중 하나와 같으면 진짜입니다.
// ---------------------------------------------------------------------------

/**
 * @param {string} rawBody 받은 본문 그대로 (JSON.parse 전)
 * @param {string|null} transmissionTime tosspayments-webhook-transmission-time 헤더
 * @param {string|null} signatureHeader tosspayments-webhook-signature 헤더
 */
export function verifyWebhookSignature(rawBody, transmissionTime, signatureHeader, hex = securityKeyHex()) {
  if (!rawBody || !transmissionTime || !signatureHeader || !/^[0-9a-f]{64}$/i.test(hex)) return false
  const message = `${rawBody}:${transmissionTime}`
  // TODO(계약 후 확인): 문서는 '보안 키로' HMAC 한다고만 적혀 있고, 키를 hex로 풀어 쓰는지(JWE처럼) 문자열 그대로 쓰는지는
  // 나와 있지 않습니다. 둘 다 비밀 키에서 나온 값이라 둘 중 하나만 맞아도 통과시킵니다. 실제 웹훅으로 확인되면 하나로 줄이세요.
  const expected = [Buffer.from(hex, 'hex'), Buffer.from(hex, 'utf8')].map((k) => createHmac('sha256', k).update(message, 'utf8').digest())
  const given = String(signatureHeader)
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.startsWith('v1:'))
    .map((s) => Buffer.from(s.slice(3), 'base64'))
  return given.some((g) => expected.some((e) => g.length === e.length && timingSafeEqual(g, e)))
}
