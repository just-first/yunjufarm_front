import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'

export const SESSION_COOKIE = 'yunju-admin'
const MAX_AGE = 60 * 60 * 8 // 8시간

const secret = () => {
  const value = process.env.ADMIN_SESSION_SECRET
  if (!value || value.length < 32) {
    throw new Error(
      'ADMIN_SESSION_SECRET 환경 변수가 없거나 너무 짧습니다. .env.example을 참고해 .env.development(개발) 또는 배포 환경 변수에 32자 이상으로 설정해주세요.',
    )
  }
  return value
}

const sign = (data) => createHmac('sha256', secret()).update(data).digest('base64url')

// 쿠키 값 형식: <base64url(JSON)>.<서명>
// 서명으로 위조만 막을 뿐 암호화는 아니므로, 관리자 id와 만료 시각 외의 정보는 넣지 않습니다.
export function encodeSession({ adminId, sessionVersion }) {
  const payload = { adminId, v: sessionVersion, exp: Date.now() + MAX_AGE * 1000 }
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url')
  return `${data}.${sign(data)}`
}

export function decodeSession(token) {
  const [data, signature] = String(token ?? '').split('.')
  if (!data || !signature) return null
  const expected = Buffer.from(sign(data))
  const actual = Buffer.from(signature)
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null
  try {
    const payload = JSON.parse(Buffer.from(data, 'base64url').toString())
    return payload.exp > Date.now() ? payload : null
  } catch {
    return null
  }
}

export async function createSession(admin) {
  const cookieStore = await cookies()
  cookieStore.set(SESSION_COOKIE, encodeSession({ adminId: admin.id, sessionVersion: admin.sessionVersion }), {
    httpOnly: true,
    // 개발 서버는 http로 접속하는 경우가 있어 배포 환경에서만 https 전용으로 둡니다.
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: MAX_AGE,
  })
}

export async function deleteSession() {
  const cookieStore = await cookies()
  cookieStore.delete(SESSION_COOKIE)
}
