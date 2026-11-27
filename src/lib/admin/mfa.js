// 관리자 2단계 인증(TOTP, Supabase Auth MFA)입니다.
//
// - 인증 앱(Google Authenticator 등)을 등록한 관리자만 로그인 때 6자리 코드를 한 번 더 묻습니다.
//   등록하지 않은 계정(공용 시연 계정 등)은 비밀번호만으로 들어옵니다 — 계정마다 켜는 방식입니다.
// - 등록한 계정은 관리자 쿠키의 토큰이 aal2(코드까지 확인한 세션)여야 통과합니다(session.js getAdminUser).
// - 등록·해제는 관리자 → 설정 화면(POST /api/admin/mfa)에서 합니다.
//
// 로그인 라우트·session.js·시험(test/)에서 함께 쓰므로 'server-only'를 넣지 않았습니다. 브라우저 코드에서 import하지 마세요.

/** 인증을 마친 TOTP 수단. 없으면 null (Supabase user.factors) */
export function verifiedTotp(user) {
  return user?.factors?.find((f) => f.factor_type === 'totp' && f.status === 'verified') ?? null
}

/** 접근 토큰(JWT)의 aal 값('aal1'|'aal2'). 서명 검증은 하지 않습니다 — Supabase가 확인한 토큰에만 씁니다. */
export function aalOf(accessToken) {
  try {
    const payload = JSON.parse(Buffer.from(String(accessToken).split('.')[1], 'base64url').toString('utf8'))
    return typeof payload.aal === 'string' ? payload.aal : null
  } catch {
    return null
  }
}

/** 이 토큰으로 관리자 화면을 열어도 되는지 (2단계 인증을 켠 계정이면 aal2여야 함) */
export const mfaSatisfied = (user, accessToken) => !verifiedTotp(user) || aalOf(accessToken) === 'aal2'

// Supabase Auth REST(/auth/v1/factors)를 관리자 본인 토큰으로 부릅니다. (supabase-js mfa.*는 브라우저 세션 저장소를 전제로 해서)
async function gotrue(path, accessToken, init = {}) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) return { error: 'Supabase 설정이 없습니다.', status: 500 }
  const res = await fetch(`${url}/auth/v1${path}`, {
    ...init,
    headers: { apikey: key, Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
  })
  const data = await res.json().catch(() => ({}))
  if (res.ok) return { data }
  return { error: data.msg ?? data.message ?? data.error_description ?? `인증 서버 오류(${res.status})`, status: res.status }
}

/** 새 인증 앱 등록 시작 → { factorId, qr(svg data url), secret } */
export async function enrollTotp(accessToken, user) {
  // 지난번에 QR만 띄우고 끝내지 않은 수단이 남아 있으면 지웁니다(미인증 수단은 aal1로도 지울 수 있음).
  for (const f of user?.factors ?? []) {
    if (f.factor_type === 'totp' && f.status !== 'verified') await gotrue(`/factors/${f.id}`, accessToken, { method: 'DELETE' })
  }
  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ')
  const result = await gotrue('/factors', accessToken, {
    method: 'POST',
    body: JSON.stringify({ factor_type: 'totp', friendly_name: `관리자 ${stamp}`, issuer: '윤주팜 관리자' }),
  })
  if (result.error) return result
  return { data: { factorId: result.data.id, qr: result.data.totp?.qr_code, secret: result.data.totp?.secret } }
}

/** 코드 확인 → aal2 세션 { access_token, refresh_token, expires_in } */
export async function verifyTotp(accessToken, factorId, code) {
  const challenge = await gotrue(`/factors/${encodeURIComponent(factorId)}/challenge`, accessToken, { method: 'POST', body: '{}' })
  if (challenge.error) return challenge
  return gotrue(`/factors/${encodeURIComponent(factorId)}/verify`, accessToken, {
    method: 'POST',
    body: JSON.stringify({ challenge_id: challenge.data.id, code }),
  })
}

/** 인증 앱 해제 (aal2 토큰이어야 Supabase가 허락합니다) */
export const unenrollTotp = (accessToken, factorId) =>
  gotrue(`/factors/${encodeURIComponent(factorId)}`, accessToken, { method: 'DELETE' })
