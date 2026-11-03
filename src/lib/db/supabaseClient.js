import { createBrowserClient } from '@supabase/ssr'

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

export const supabase = createBrowserClient(url, key)
