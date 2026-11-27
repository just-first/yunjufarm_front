import 'server-only'
import { createHmac, randomBytes } from 'node:crypto'
import { after } from 'next/server'
import { getAlimtalkOff } from '@/lib/settings/site.js'

// 카카오 알림톡 (발송 대행: 솔라피 SOLAPI). 키·채널·템플릿 ID가 없으면 아무것도 보내지 않고 { skipped: true }를 돌려줍니다.
// 그래서 지금은 꺼진 채로 들어가 있고, 아래 값만 채우면 바로 나갑니다. 설명: docs/alimtalk.md
//
//   SOLAPI_API_KEY / SOLAPI_API_SECRET   솔라피 콘솔 → API Key
//   SOLAPI_SENDER                         솔라피에 등록한 발신번호 (숫자만)
//   KAKAO_PFID                            솔라피에 연동한 카카오 비즈니스 채널 ID (KA01PF…)
//   KAKAO_TPL_<이름>                       카카오 검수를 통과한 템플릿 ID (아래 TEMPLATES의 env)
//
// 관리자 → 설정 → '알림톡'에서 종류별로 끄고 켤 수 있습니다(site_settings.alimtalk_off).
// 템플릿 문구는 아래 text와 똑같이 등록해야 검수·발송이 됩니다(#{변수} 포함).

const API = 'https://api.solapi.com/messages/v4/send-many/detail'

/**
 * 알림 종류. key는 저장·코드에서 쓰는 이름, env는 템플릿 ID를 넣을 환경변수.
 * text는 카카오에 등록할 템플릿 원문(관리자 미리보기에도 씁니다).
 */
export const TEMPLATES = [
  {
    key: 'orderPaid',
    env: 'KAKAO_TPL_ORDER_PAID',
    audience: '구매자',
    label: '주문 접수 (결제 완료)',
    text: '[윤주 로컬마켓] 주문이 접수됐어요.\n\n주문번호: #{주문번호}\n상품: #{상품}\n결제금액: #{금액}원\n\n농부님이 준비해서 보내 드릴게요.\n주문 확인: #{링크}',
    sample: { 주문번호: 'YJ20261127AB12CD34EF', 상품: '청송 꿀사과 3kg 외 1건', 금액: '32,500', 링크: 'https://…/mypage' },
  },
  {
    key: 'shipped',
    env: 'KAKAO_TPL_SHIPPED',
    audience: '구매자',
    label: '발송 완료',
    text: '[윤주 로컬마켓] 상품을 보냈어요.\n\n상품: #{상품}\n보낸 곳: #{판매자}\n택배: #{택배사} #{송장번호}\n\n배송 조회: #{링크}',
    sample: { 상품: '청송 꿀사과 3kg', 판매자: '윤주농장', 택배사: 'CJ대한통운', 송장번호: '123456789012', 링크: 'https://…/mypage' },
  },
  {
    key: 'delivered',
    env: 'KAKAO_TPL_DELIVERED',
    audience: '구매자',
    label: '배달 완료 (택배 조회 연동 시)',
    text: '[윤주 로컬마켓] 상품이 도착했어요.\n\n상품: #{상품}\n\n받아 보신 뒤 후기를 남겨 주시면 농부님께 큰 힘이 돼요.\n후기 쓰기: #{링크}',
    sample: { 상품: '청송 꿀사과 3kg', 링크: 'https://…/mypage' },
  },
  {
    key: 'sellerNewOrder',
    env: 'KAKAO_TPL_SELLER_NEW_ORDER',
    audience: '판매자',
    label: '판매자 새 주문',
    text: '[윤주 로컬마켓] 새 주문이 들어왔어요.\n\n상품: #{상품}\n금액: #{금액}원\n보낼 날짜: #{발송기한}까지\n\n주문 확인: #{링크}',
    sample: { 상품: '청송 꿀사과 3kg × 2', 금액: '32,500', 발송기한: '11월 28일(금)', 링크: 'https://…/seller/orders' },
  },
  {
    key: 'sellerShipLate',
    env: 'KAKAO_TPL_SELLER_SHIP_LATE',
    audience: '판매자',
    label: '판매자 발송 기한 알림',
    text: '[윤주 로컬마켓] #{제목}\n\n보내신 뒤에는 송장 번호를 꼭 넣어 주세요.\n주문 확인: #{링크}',
    sample: { 제목: '보낼 날짜가 지난 주문이 2건 있어요', 링크: 'https://…/seller/orders' },
  },
  {
    key: 'adminDigest',
    env: 'KAKAO_TPL_ADMIN_DIGEST',
    audience: '관리자',
    label: '관리자 처리할 일 (하루 한 번)',
    text: '[윤주 로컬마켓 관리자] #{제목}\n\n#{항목}\n\n대시보드: #{링크}',
    sample: { 제목: '처리할 일 5건이 있어요', 항목: '미발송 주문 3건, 상품 문의 2건', 링크: 'https://…/admin' },
  },
]

const BY_KEY = new Map(TEMPLATES.map((t) => [t.key, t]))

/** 연결에 꼭 필요한 값 (이름 → 어디서 받는지). 관리자 화면에 '채울 값'으로 보여 줍니다. */
const BASE_KEYS = [
  { env: 'SOLAPI_API_KEY', where: '솔라피 콘솔 → API Key' },
  { env: 'SOLAPI_API_SECRET', where: '솔라피 콘솔 → API Key' },
  { env: 'SOLAPI_SENDER', where: '솔라피에 등록한 발신번호 (숫자만)' },
  { env: 'KAKAO_PFID', where: '솔라피 → 카카오 채널 연동 후 나오는 채널 ID (KA01PF…)' },
]

/** 키·발신번호·채널이 다 있는지 */
export const alimtalkEnabled = () => BASE_KEYS.every((k) => Boolean(process.env[k.env]))

const templateId = (key) => process.env[BY_KEY.get(key)?.env ?? ''] || null

/** 관리자 화면용: 종류별 준비 상태 (비밀값은 내보내지 않음) */
export function alimtalkStatus() {
  return {
    connected: alimtalkEnabled(),
    dryRun: dryRun(),
    // 비어 있는 값의 이름만 (값은 내보내지 않음)
    missing: BASE_KEYS.filter((k) => !process.env[k.env]),
    templates: TEMPLATES.map(({ key, env, audience, label, text, sample }) => ({
      key,
      env,
      audience,
      label,
      text,
      preview: fill(text, sample),
      ready: Boolean(templateId(key)),
    })),
  }
}

const fill = (text, vars) => text.replace(/#\{([^}]+)\}/g, (_, k) => vars?.[k] ?? `#{${k}}`)

/** 휴대폰 번호만 (010… 숫자). 아니면 null */
export const mobileNumber = (v) => {
  const d = String(v ?? '').replace(/\D/g, '').replace(/^82(?=1)/, '0')
  return /^01[016789]\d{7,8}$/.test(d) ? d : null
}

function authHeader() {
  const date = new Date().toISOString()
  const salt = randomBytes(16).toString('hex')
  const signature = createHmac('sha256', process.env.SOLAPI_API_SECRET).update(date + salt).digest('hex')
  return `HMAC-SHA256 apiKey=${process.env.SOLAPI_API_KEY}, date=${date}, salt=${salt}, signature=${signature}`
}

/** 관리자가 끈 종류인지 (설정을 못 읽으면 켜진 것으로 봅니다) */
const isOff = async (key) => (await getAlimtalkOff().catch(() => [])).includes(key)

/**
 * 알림톡 한 통 보내기.
 * @param {string} key TEMPLATES의 key
 * @param {string} to 받는 사람 휴대폰 번호
 * @param {Record<string, string | number>} vars 템플릿 변수 (#{이름} → 값)
 * @returns {Promise<{ sent: true } | { skipped: string } | { error: string }>}
 */
export async function sendAlimtalk(key, to, vars) {
  const tpl = BY_KEY.get(key)
  if (!tpl) return { skipped: 'unknown' }
  if (dryRun()) {
    const phone = mobileNumber(to)
    if (!phone) return { skipped: 'no-phone' }
    if (await isOff(key)) return { skipped: 'off' }
    console.log(`[alimtalk:시험] ${tpl.label} → ${maskPhone(phone)}
${fill(tpl.text, vars)}`)
    return { dryRun: true }
  }
  if (!alimtalkEnabled()) return { skipped: 'not-configured' }
  const id = templateId(key)
  if (!id) return { skipped: 'no-template' }
  const phone = mobileNumber(to)
  if (!phone) return { skipped: 'no-phone' }
  if (await isOff(key)) return { skipped: 'off' }

  const variables = Object.fromEntries(Object.entries(vars ?? {}).map(([k, v]) => [`#{${k}}`, String(v ?? '')]))
  try {
    const res = await fetch(API, {
      method: 'POST',
      headers: { authorization: authHeader(), 'content-type': 'application/json' },
      body: JSON.stringify({
        messages: [
          {
            to: phone,
            from: String(process.env.SOLAPI_SENDER).replace(/\D/g, ''),
            type: 'ATA',
            kakaoOptions: {
              pfId: process.env.KAKAO_PFID,
              templateId: id,
              variables,
              // 알림톡이 실패하면 문자로 대신 보낼지 (문자 요금이 따로 듭니다). 기본은 보내지 않음
              disableSms: process.env.ALIMTALK_SMS_FALLBACK !== 'true',
            },
          },
        ],
      }),
      signal: AbortSignal.timeout(10_000),
    })
    const json = await res.json().catch(() => null)
    const failed = json?.failedMessageList?.[0]
    if (res.ok && !failed) return { sent: true }
    const reason = failed?.statusMessage ?? json?.errorMessage ?? `HTTP ${res.status}`
    console.error(`[alimtalk] ${key} 보내기 실패`, reason)
    return { error: reason }
  } catch (error) {
    console.error(`[alimtalk] ${key} 보내기 실패`, error.message)
    return { error: error.message }
  }
}

// 시험 모드: ALIMTALK_DRY_RUN=true 면 키 없이도 '보냈다면 나갔을 문구'를 서버 로그에 찍고 실제로는 보내지 않습니다.
const dryRun = () => process.env.ALIMTALK_DRY_RUN === 'true'

/** 이 종류를 보낼 준비가 됐는지 (키·템플릿 ID, 또는 시험 모드). 준비 전이면 DB 조회도 하지 않게 먼저 봅니다. */
export const alimtalkReady = (key) => (dryRun() && BY_KEY.has(key)) || (alimtalkEnabled() && Boolean(templateId(key)))

const maskPhone = (p) => p.replace(/^(\d{3})\d+(\d{4})$/, '$1-****-$2')

/**
 * 응답을 늦추지 않게 응답 뒤에 보냅니다. 실패해도 로그만 남깁니다.
 * build는 받는 사람·변수를 만드는 함수({ to, vars } 또는 그 배열, 없으면 null). 준비 전이면 부르지도 않습니다.
 * @param {string} key
 * @param {() => Promise<{ to: string, vars: object } | { to: string, vars: object }[] | null>} build
 */
export function alimtalkLater(key, build) {
  if (!alimtalkReady(key)) return
  const run = async () => {
    try {
      const list = [(await build()) ?? []].flat()
      for (const m of list) if (m?.to) await sendAlimtalk(key, m.to, m.vars)
    } catch (error) {
      console.error('[alimtalk]', key, error?.message ?? error)
    }
  }
  try {
    after(run)
  } catch {
    run()
  }
}
