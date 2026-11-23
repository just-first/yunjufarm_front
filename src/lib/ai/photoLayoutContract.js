import { BLOCK_TEXT_MAX, BLOCK_TITLE_MAX, PHOTO_SLOTS } from '@/app/seller/productForm.js'
import { CERT_WORDS, DEFAULT_WORDS, banCheckText, splitSentences, squash } from '@/lib/catalog/bannedWordList.js'

// POST /api/products/photo-layout 의 요청·응답 계약과 검사·정리 함수입니다.
// 네트워크·키를 쓰지 않는 순수 함수만 둡니다. (서버 라우트와 테스트가 함께 씀)
//
//   요청  { images: [{ id, dataUrl: 'data:image/jpeg;base64,...' }], context: '판매자가 확인한 상품 정보' }
//   응답  { selected: [{ id, slot, title, text, reason }], excluded: [{ id, reason }] }
//         selected는 대표 사진(hero)부터 AI가 고른 순서, 5장까지. slot은 사진 종류라 hero 말고는 겹칠 수 있습니다.
//         0장일 수 있습니다(모두 부적합).

export const PHOTO_LAYOUT_LIMITS = {
  maxImages: 12,
  maxDataUrlLength: 180 * 1024, // 사진 한 장의 data URL 글자 수
  maxBodyBytes: 3 * 1024 * 1024, // 요청 본문 전체
  maxContext: 2000,
  maxDimension: 640, // 썸네일 가로·세로 최대 픽셀 (화면은 480px, 크면 320px로 줄여 보냄)
  maxIdLength: 64,
  title: BLOCK_TITLE_MAX, // 미리보기 사진 블록 제목 칸과 같은 길이
  text: BLOCK_TEXT_MAX, // 카드 글 칸과 같은 길이(400)
  textAim: [150, 250], // 이만큼 쓰라고 합니다. 너무 짧으면 상세페이지가 비어 보입니다.
  reason: 120,
}

export const PHOTO_LAYOUT_SLOTS = PHOTO_SLOTS.map((p) => p.slot)
export const HERO_SLOT = PHOTO_SLOTS[0].slot // 'hero' — 갤러리 첫 장
export const PHOTO_LAYOUT_MAX = PHOTO_SLOTS.length // 고르는 사진 최대 장수 (카드·사진 넘김 한도와 같음)
const SLOT_LABELS = Object.fromEntries(PHOTO_SLOTS.map((p) => [p.slot, p.label]))

const JPEG_PREFIX = 'data:image/jpeg;base64,'
const ID_PATTERN = /^[A-Za-z0-9_-]+$/
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/

const fail = (status, error) => ({ status, error })

/**
 * base64 JPEG 본문이 진짜 JPEG인지 보고 가로·세로를 읽습니다. 아니면 null.
 * SOI(FFD8)로 시작하고 EOI(FFD9)로 끝나야 하며, 프레임 헤더(SOFn)에서 크기를 읽습니다.
 * @param {Uint8Array} bytes
 * @returns {{ width: number, height: number } | null}
 */
export function readJpegSize(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 128) return null
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return null
  let end = bytes.length
  while (end > 2 && bytes[end - 1] === 0x00) end -= 1 // 뒤에 붙은 0 채움은 허용
  if (bytes[end - 2] !== 0xff || bytes[end - 1] !== 0xd9) return null

  let i = 2
  while (i + 4 <= end) {
    if (bytes[i] !== 0xff) return null
    const marker = bytes[i + 1]
    if (marker === 0xff) {
      i += 1 // 채움 바이트
      continue
    }
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      i += 2
      continue
    }
    const length = (bytes[i + 2] << 8) | bytes[i + 3]
    if (length < 2 || i + 2 + length > end) return null
    // SOF0~SOF15 (C4 허프만표·C8 예약·CC 산술부호표 제외)
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      if (length < 7) return null
      const height = (bytes[i + 5] << 8) | bytes[i + 6]
      const width = (bytes[i + 7] << 8) | bytes[i + 8]
      return width > 0 && height > 0 ? { width, height } : null
    }
    if (marker === 0xda) return null // 프레임 헤더 전에 화면 데이터가 시작되면 깨진 파일
    i += 2 + length
  }
  return null
}

function decodeBase64(b64) {
  try {
    const bin = atob(b64)
    const out = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i)
    return out
  } catch {
    return null
  }
}

/**
 * JSON으로 읽은 요청 본문을 검사합니다.
 * @returns {{ images: Array<{id: string, dataUrl: string, width: number, height: number}>, context: string } | { status: 400 | 413, error: string }}
 */
export function validatePhotoLayoutRequest(body) {
  const L = PHOTO_LAYOUT_LIMITS
  if (!body || typeof body !== 'object' || Array.isArray(body)) return fail(400, '요청 형식이 올바르지 않아요.')
  const { images, context = '' } = body
  if (!Array.isArray(images) || images.length === 0) return fail(400, '사진을 1장 이상 골라 주세요.')
  if (images.length > L.maxImages) return fail(413, `사진은 한 번에 ${L.maxImages}장까지 정리할 수 있어요.`)
  if (typeof context !== 'string') return fail(400, '상품 정보는 글자로 보내 주세요.')
  if (context.length > L.maxContext) return fail(413, `상품 정보는 ${L.maxContext}자 안으로 줄여 주세요.`)

  const seen = new Set()
  const out = []
  for (const [index, image] of images.entries()) {
    const n = index + 1
    const id = image?.id
    const dataUrl = image?.dataUrl
    if (typeof id !== 'string' || !id || id.length > L.maxIdLength || !ID_PATTERN.test(id)) {
      return fail(400, `${n}번째 사진의 id가 올바르지 않아요.`)
    }
    if (seen.has(id)) return fail(400, `사진 id가 겹쳐요: ${id}`)
    seen.add(id)
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith(JPEG_PREFIX)) {
      return fail(400, `${n}번째 사진은 JPEG data URL이어야 해요. (인터넷 주소는 받지 않아요)`)
    }
    if (dataUrl.length > L.maxDataUrlLength) return fail(413, `${n}번째 사진이 너무 커요. 줄여서 다시 보내 주세요.`)
    const b64 = dataUrl.slice(JPEG_PREFIX.length)
    if (b64.length % 4 !== 0 || !BASE64_PATTERN.test(b64)) return fail(400, `${n}번째 사진 데이터가 깨졌어요.`)
    const size = readJpegSize(decodeBase64(b64))
    if (!size) return fail(400, `${n}번째 사진이 JPEG 파일이 아니에요.`)
    if (size.width > L.maxDimension || size.height > L.maxDimension) {
      return fail(413, `${n}번째 사진이 너무 커요. 가로·세로 ${L.maxDimension}px 안으로 줄여 주세요.`)
    }
    out.push({ id, dataUrl, ...size })
  }
  return { images: out, context: context.trim() }
}

// ── AI 답 정리 ─────────────────────────────────────────────

// 사진만 보고 지어내면 안 되는 주장. 판매자가 준 상품 정보(context)에 그 낱말이 없으면 그 문장을 뺍니다.
// 인증 표현은 상품 등록 검사(bannedWords.js)와 같은 목록을 씁니다.
const CLAIM_WORDS = [
  ...CERT_WORDS, '인증', '명인', '특허',
  '국내산', '국산', '원산지', '수입', '당도', '브릭스', 'brix', '1등급', '특등급', '등급',
].map(squash)
// 효능·건강·최상급 표현은 상품 정보에 있어도 쓰지 않습니다. (식품 표시·광고법 — 등록 검사의 기본 금지어와 같음)
const HEALTH_WORDS = [...DEFAULT_WORDS, '효능', '면역'].map(squash)

const cleanText = (value, max) =>
  String(value ?? '')
    .replace(/\p{Cc}+/gu, ' ') // 제어 문자
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim()

/** 상품 정보에 없는 인증·원산지·당도 주장과 효능 주장이 든 문장을 뺍니다. */
export function dropUnsupportedClaims(text, context = '') {
  // 띄어쓰기를 무시하고 비교합니다. ('유 기 농', '면역 력'도 잡힘)
  const known = squash(context)
  const bad = (sentence) => {
    const s = banCheckText(sentence)
    if (HEALTH_WORDS.some((w) => s.includes(w))) return true
    return CLAIM_WORDS.some((w) => s.includes(w) && !known.includes(w))
  }
  return splitSentences(text).filter((s) => !bad(s)).join('').trim()
}

export const DEFAULT_EXCLUDED_REASON = 'AI가 배치하지 않은 사진이에요.'

/**
 * AI가 돌려준 JSON을 계약에 맞게 고칩니다. AI 답은 믿지 않고 여기서 모두 다시 확인합니다.
 *   - 모르는 id·겹친 id는 버리고, 5장을 넘는 사진은 excluded로 보냅니다
 *   - 대표(hero)는 한 장만. 없으면 AI가 가장 먼저 고른 사진을 대표로, 두 번째 대표는 다른 종류로 옮깁니다
 *   - selected는 대표부터 AI가 고른 순서, excluded는 보낸 순서
 *   - AI가 빠뜨린 사진은 excluded에 기본 이유를 채웁니다
 *
 * @param {any} raw AI 답 { selected: [{photo, slot, title, text, reason}], excluded: [{photo, reason}] }
 * @param {string[]} ids 요청 순서의 사진 id
 * @param {{ context?: string, aliasToId?: Record<string, string> }} [options] aliasToId: AI에게 보인 이름(p1…) → 실제 id
 * @returns {{ selected: Array<{id: string, slot: string, title: string, text: string, reason: string}>, excluded: Array<{id: string, reason: string}> }}
 */
export function normalizePhotoLayout(raw, ids, { context = '', aliasToId } = {}) {
  const L = PHOTO_LAYOUT_LIMITS
  const known = new Set(ids)
  const toId = (value) => {
    const key = typeof value === 'string' ? value : ''
    const id = aliasToId ? aliasToId[key] : key
    return id && known.has(id) ? id : null
  }

  // AI가 'p2와 거의 같은 사진'처럼 쓴 이름을 화면 순서 '2번 사진과'로 바꿉니다.
  // 보낸 사진 이름(p1…)만 바꾸고, 뒤에 붙은 조사는 '사진'에 맞게 고칩니다.
  const PARTICLE = { 와: '과', 과: '과', 는: '은', 은: '은', 가: '이', 이: '이', 를: '을', 을: '을', 로: '으로', 으로: '으로' }
  const renameAliases = (value) =>
    String(value ?? '').replace(/\bp(\d{1,2})(?![0-9A-Za-z])(으로|[와과는은가이를을로])?/g, (match, n, particle = '') =>
      Object.hasOwn(aliasToId, `p${n}`) ? `${n}번 사진${PARTICLE[particle] ?? ''}` : match)
  const clean = (value, max) => cleanText(aliasToId ? renameAliases(value) : value, max)

  const used = new Set()
  const usedSlots = new Set()
  const rejected = new Map() // id → 이유 (AI가 고르긴 했지만 버린 것)
  const picked = []
  for (const item of Array.isArray(raw?.selected) ? raw.selected : []) {
    const id = toId(item?.photo ?? item?.id)
    if (!id || used.has(id)) continue
    if (picked.length >= PHOTO_LAYOUT_MAX) {
      if (!rejected.has(id)) rejected.set(id, `사진은 ${PHOTO_LAYOUT_MAX}장까지 골라요. 더 좋은 사진을 먼저 넣었어요.`)
      continue
    }
    // 같은 종류는 여러 장이어도 됩니다. 대표(hero)만 한 장이라, 두 번째 대표는 아직 안 쓴 종류로 옮깁니다.
    let slot = PHOTO_LAYOUT_SLOTS.includes(item?.slot) ? item.slot : ''
    if (!slot || (slot === HERO_SLOT && usedSlots.has(HERO_SLOT))) {
      slot = PHOTO_LAYOUT_SLOTS.find((s) => s !== HERO_SLOT && !usedSlots.has(s)) ?? PHOTO_LAYOUT_SLOTS[1]
    }
    used.add(id)
    usedSlots.add(slot)
    rejected.delete(id)
    picked.push({
      id,
      slot,
      title: clean(dropUnsupportedClaims(clean(item?.title, 200), context), L.title),
      text: clean(dropUnsupportedClaims(clean(item?.text, 1000), context), L.text),
      reason: clean(item?.reason, L.reason),
    })
  }

  if (picked.length && !usedSlots.has(HERO_SLOT)) picked[0].slot = HERO_SLOT
  // 대표 사진을 맨 앞에, 나머지는 AI가 고른 순서대로 둡니다.
  const selected = [...picked.filter((p) => p.slot === HERO_SLOT), ...picked.filter((p) => p.slot !== HERO_SLOT)]
  // 주장을 빼고 나서 제목이 비면 칸 이름(대표 사진·단면·속살…)으로 채웁니다.
  for (const item of selected) if (!item.title) item.title = SLOT_LABELS[item.slot]

  const reasons = new Map()
  for (const item of Array.isArray(raw?.excluded) ? raw.excluded : []) {
    const id = toId(item?.photo ?? item?.id)
    if (!id || used.has(id) || reasons.has(id)) continue
    const reason = clean(item?.reason, L.reason)
    if (reason) reasons.set(id, reason)
  }
  const excluded = ids
    .filter((id) => !used.has(id))
    .map((id) => ({ id, reason: reasons.get(id) || rejected.get(id) || DEFAULT_EXCLUDED_REASON }))

  return { selected, excluded }
}
