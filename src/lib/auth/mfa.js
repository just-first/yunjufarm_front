// 2단계 인증(인증 앱 TOTP, Supabase Auth MFA) 판단 — 구매자·판매자·관리자 공통입니다.
//
// - 인증 앱을 등록한 계정만 로그인 때 6자리 코드를 한 번 더 묻습니다. 등록하지 않은 계정은 그대로입니다(계정마다 켜는 방식).
// - 비밀번호(또는 구글·네이버)만 확인한 세션은 aal1, 코드까지 확인한 세션은 aal2 토큰을 받습니다.
// - 브라우저(AuthContext)와 서버(serverSession.js, admin/session.js)에서 함께 쓰므로 Node 전용 API(Buffer)를 쓰지 않습니다.

/** 인증을 마친 TOTP 수단. 없으면 null (Supabase user.factors) */
export function verifiedTotp(user) {
  return user?.factors?.find((f) => f.factor_type === 'totp' && f.status === 'verified') ?? null
}

/** 접근 토큰(JWT)의 aal 값('aal1'|'aal2'). 서명 검증은 하지 않습니다 — Supabase가 확인한 토큰에만 씁니다. */
export function aalOf(accessToken) {
  try {
    const part = String(accessToken).split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const bytes = Uint8Array.from(atob(part + '='.repeat((4 - (part.length % 4)) % 4)), (c) => c.charCodeAt(0))
    const payload = JSON.parse(new TextDecoder().decode(bytes))
    return typeof payload.aal === 'string' ? payload.aal : null
  } catch {
    return null
  }
}

/** 이 토큰으로 로그인한 것으로 봐도 되는지 (2단계 인증을 켠 계정이면 aal2여야 함) */
export const mfaSatisfied = (user, accessToken) => !verifiedTotp(user) || aalOf(accessToken) === 'aal2'

/** 비밀번호까지만 확인하고 코드를 아직 넣지 않은 세션인지 (브라우저 session 객체) */
export const needsMfa = (session) => Boolean(session?.user) && !mfaSatisfied(session.user, session.access_token)
