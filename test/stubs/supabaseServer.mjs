// src/lib/db/supabaseServer.js 가짜: 로그인하지 않은 손님 (globalThis.__serverUser로 바꿀 수 있음)
export async function createSupabaseServerClient() {
  return {
    auth: { getUser: async () => ({ data: { user: globalThis.__serverUser ?? null }, error: globalThis.__serverUser ? null : { message: 'no session' } }) },
    from: () => {
      throw new Error('시험: 서버 세션 DB 조회는 가짜로 막혀 있습니다')
    },
  }
}
