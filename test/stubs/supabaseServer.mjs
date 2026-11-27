// src/lib/db/supabaseServer.js 가짜: 로그인하지 않은 손님
// globalThis.__serverUser(사용자)·__serverAccessToken(쿠키의 접근 토큰)으로 바꿀 수 있음
export async function createSupabaseServerClient() {
  return {
    auth: {
      getUser: async () => ({ data: { user: globalThis.__serverUser ?? null }, error: globalThis.__serverUser ? null : { message: 'no session' } }),
      getSession: async () => ({
        data: { session: globalThis.__serverUser ? { user: globalThis.__serverUser, access_token: globalThis.__serverAccessToken ?? null } : null },
        error: null,
      }),
    },
    from: () => {
      throw new Error('시험: 서버 세션 DB 조회는 가짜로 막혀 있습니다')
    },
  }
}
