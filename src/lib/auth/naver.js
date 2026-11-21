import 'server-only'
import { db } from '@/lib/db/supabase.js'

// 네이버 로그인 (네이버 아이디로 로그인 API). Supabase에 네이버 공급자가 없어서 서버가 직접 처리합니다.
//
//   1. /api/auth/naver/start     state 쿠키를 남기고 네이버 로그인 화면으로 보냅니다.
//   2. /api/auth/naver/callback  code → 접근 토큰 → 네이버 프로필(id·이메일·이름)
//   3. 처음이면 Supabase 계정을 만들고(app_metadata.provider = 'naver', naver_id), 일회용 로그인 링크 토큰으로
//      서버에서 세션을 만들어 쿠키로 내려 줍니다. 비밀번호는 없습니다.
//   4. 처음 가입한 계정은 동의 기록이 없으니 로그인 창의 약관 동의 화면이 자동으로 뜹니다. (AuthContext)
//
// 같은 이메일로 이미 이메일·Google로 가입한 계정이 있으면 자동으로 합치지 않습니다.
// (네이버 계정의 이메일만 믿고 남의 계정에 들어가는 일을 막기 위해) 원래 방법으로 로그인하라고 안내합니다.
//
// 환경 변수: NEXT_PUBLIC_NAVER_CLIENT_ID(없으면 버튼이 안 보임), NAVER_CLIENT_SECRET
// 네이버 개발자센터에 등록할 Callback URL: https://<도메인>/api/auth/naver/callback (개발: http://localhost:3000/...)

export const STATE_COOKIE = 'yj_naver_state'

export const naverConfigured = () => Boolean(process.env.NEXT_PUBLIC_NAVER_CLIENT_ID && process.env.NAVER_CLIENT_SECRET)

/** 이 사이트 주소. 배포(Railway) 프록시 뒤에서는 request.url이 내부 주소일 수 있어 전달된 호스트를 씁니다. */
export function originOf(request) {
  const fixed = process.env.NEXT_PUBLIC_SITE_URL
  if (fixed) return fixed.replace(/\/+$/, '')
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host')
  const proto = request.headers.get('x-forwarded-proto')?.split(',')[0].trim() ?? new URL(request.url).protocol.replace(':', '')
  return host ? `${proto}://${host}` : new URL(request.url).origin
}

export const callbackUrl = (request) => `${originOf(request)}/api/auth/naver/callback`

/** 로그인 뒤 돌아갈 경로. 이 사이트 안의 경로('/…')만 받습니다. */
export const safeNext = (next) => (typeof next === 'string' && /^\/(?![/\\])/.test(next) ? next.slice(0, 300) : '/')

export function authorizeUrl(request, state) {
  const url = new URL('https://nid.naver.com/oauth2.0/authorize')
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: process.env.NEXT_PUBLIC_NAVER_CLIENT_ID,
    redirect_uri: callbackUrl(request),
    state,
  })
  return url.toString()
}

/** code → 네이버 프로필 { id, email, name }. 실패하면 사람이 읽을 메시지로 throw 합니다. */
export async function fetchNaverProfile(code, state) {
  const tokenUrl = new URL('https://nid.naver.com/oauth2.0/token')
  tokenUrl.search = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: process.env.NEXT_PUBLIC_NAVER_CLIENT_ID,
    client_secret: process.env.NAVER_CLIENT_SECRET,
    code,
    state,
  })
  const token = await fetch(tokenUrl, { method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(10_000) })
    .then((r) => r.json())
    .catch(() => null)
  if (!token?.access_token) {
    console.error('[naver] 토큰 받기 실패', token?.error ?? 'no response')
    throw new Error('네이버 로그인에 실패했어요. 잠시 후 다시 시도해주세요.')
  }

  const me = await fetch('https://openapi.naver.com/v1/nid/me', {
    headers: { Authorization: `Bearer ${token.access_token}` },
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  })
    .then((r) => r.json())
    .catch(() => null)
  const profile = me?.resultcode === '00' ? me.response : null
  if (!profile?.id) {
    console.error('[naver] 프로필 받기 실패', me?.resultcode ?? 'no response')
    throw new Error('네이버 회원 정보를 받지 못했어요. 잠시 후 다시 시도해주세요.')
  }
  const email = String(profile.email ?? '').trim().toLowerCase()
  if (!email.includes('@')) throw new Error('네이버 로그인 화면에서 이메일 제공에 동의해야 가입할 수 있어요.')
  return { id: String(profile.id), email, name: String(profile.name || profile.nickname || '').trim().slice(0, 30) }
}

/**
 * 네이버 프로필로 우리 계정을 찾거나 만들고, 세션을 만들 일회용 토큰(token_hash)을 돌려줍니다.
 * @returns {Promise<{ tokenHash: string }>}
 */
export async function naverSignInToken(profile) {
  const admin = db().auth.admin
  const { error: createError } = await admin.createUser({
    email: profile.email,
    email_confirm: true,
    user_metadata: { name: profile.name },
    app_metadata: { provider: 'naver', providers: ['naver'], naver_id: profile.id },
  })
  if (createError && createError.code !== 'email_exists' && !/already been registered/i.test(createError.message)) {
    console.error('[naver] 계정 만들기 실패', createError.message)
    throw new Error('가입 처리 중 문제가 발생했어요. 잠시 후 다시 시도해주세요.')
  }

  // 메일은 보내지 않고 로그인 토큰만 받습니다. 이 이메일의 계정 정보도 같이 옵니다.
  const { data, error } = await admin.generateLink({ type: 'magiclink', email: profile.email })
  if (error || !data?.user || !data.properties?.hashed_token) {
    console.error('[naver] 로그인 토큰 만들기 실패', error?.message)
    throw new Error('네이버 로그인에 실패했어요. 잠시 후 다시 시도해주세요.')
  }
  if (data.user.app_metadata?.naver_id !== profile.id) {
    throw new Error('같은 이메일로 이미 가입한 계정이 있어요. 처음 가입한 방법(이메일 또는 Google)으로 로그인해주세요.')
  }
  return { tokenHash: data.properties.hashed_token }
}
