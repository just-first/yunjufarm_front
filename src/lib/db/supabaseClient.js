import { createBrowserClient } from '@supabase/ssr'
import { KEEP_LOGIN_COOKIE, KEEP_LOGIN_MAX_AGE, applyKeepLogin } from '@/lib/auth/keepLogin.js'

// 브라우저(클라이언트 컴포넌트)에서 쓰는 Supabase 클라이언트입니다.
// 공개 publishable key만 사용하며, secret key(src/lib/db/supabase.js)는 여기서 절대 쓰지 않습니다.
//
// createClient(@supabase/supabase-js) 대신 createBrowserClient(@supabase/ssr)를 씁니다.
// signUp·signInWithPassword·signInWithOAuth·setSession·signOut·onAuthStateChange 등 쓰는
// API는 전부 동일하고, 세션을 localStorage류 대신 쿠키에 저장한다는 점만 다릅니다 — 나중에
// 서버(Server Component·Route Handler)가 이 쿠키를 읽어야 /seller 같은 경로를 보호할 수
// 있어서 바꿉니다. (관리자 로그인의 admin_sb_* 쿠키와는 이름이 달라 겹치지 않습니다.)
//
// 전환 직후 기존에 로그인돼 있던 사용자는 예전 localStorage 세션을 이 클라이언트가 읽지
// 않아 한 번 로그아웃된 것처럼 보일 수 있습니다(토큰 자체가 무효화되는 건 아니며 다시
// 로그인하면 정상 동작합니다).

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY

if (!url || !key) {
  throw new Error(
    'Supabase 설정이 없습니다. .env.local에 NEXT_PUBLIC_SUPABASE_URL과 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY를 넣고 개발 서버를 다시 시작하세요.',
  )
}

// ── 쿠키 읽기·쓰기 ─────────────────────────────────────────────
// 기본 구현과 같지만, 쓸 때 "로그인 상태 유지" 설정(src/lib/auth/keepLogin.js)을 반영합니다.

const decode = (value) => {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

// 서버 렌더링 중에는 document가 없으니 빈 목록으로 둡니다(이 클라이언트는 브라우저에서만 실제로 씁니다).
const readCookies = () =>
  (typeof document === 'undefined' ? '' : document.cookie)
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const i = part.indexOf('=')
      return i < 0 ? { name: part, value: '' } : { name: part.slice(0, i), value: decode(part.slice(i + 1)) }
    })

function writeCookie(name, value, options = {}) {
  if (typeof document === 'undefined') return
  let cookie = `${name}=${encodeURIComponent(value)}; Path=${options.path ?? '/'}`
  if (options.domain) cookie += `; Domain=${options.domain}`
  if (options.maxAge !== undefined) cookie += `; Max-Age=${Math.floor(options.maxAge)}`
  if (options.expires) cookie += `; Expires=${new Date(options.expires).toUTCString()}`
  if (options.sameSite) cookie += `; SameSite=${options.sameSite === true ? 'Strict' : options.sameSite}`
  if (options.secure) cookie += '; Secure'
  document.cookie = cookie
}

/** 로그인 직전에 부릅니다. 체크했으면 표시 쿠키를 남기고, 아니면 지웁니다. */
export function setKeepLogin(keep) {
  writeCookie(KEEP_LOGIN_COOKIE, keep ? '1' : '', { maxAge: keep ? KEEP_LOGIN_MAX_AGE : 0, sameSite: 'lax' })
}

/** 지난번 로그인 때 "로그인 상태 유지"를 체크했는지 (로그인 창 체크박스 기본값) */
export const isKeepLogin = () => readCookies().some((c) => c.name === KEEP_LOGIN_COOKIE && c.value === '1')

export const supabase = createBrowserClient(url, key, {
  cookies: {
    getAll: readCookies,
    setAll(cookiesToSet) {
      const keep = isKeepLogin()
      for (const { name, value, options } of cookiesToSet) writeCookie(name, value, applyKeepLogin(options, keep, value))
    },
  },
})
