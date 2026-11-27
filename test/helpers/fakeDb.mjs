// supabase-js 비슷한 가짜 클라이언트. 어떤 체인(.from().select().eq()…)이든 받아 두었다가,
// await할 때 handler({ table, calls })의 반환값({ data, error })을 돌려줍니다. rpc·storage도 같은 handler로 갑니다.
// 모든 호출은 log 배열에 남아 시험이 "무엇을 했는지" 확인할 수 있습니다.
export function fakeDb(handler) {
  const log = []
  const chain = (state) =>
    new Proxy(() => {}, {
      get(_, prop) {
        if (prop === 'then') {
          log.push(state)
          const p = Promise.resolve(handler(state) ?? { data: null, error: null })
          return p.then.bind(p)
        }
        return (...args) => chain({ ...state, calls: [...state.calls, [prop, args]] })
      },
    })
  const client = {
    from: (table) => chain({ table, calls: [] }),
    rpc: (fn, args) => chain({ rpc: fn, args, calls: [] }),
    storage: { from: (bucket) => chain({ bucket, calls: [] }) },
    auth: { admin: { signOut: async () => ({ error: null }) } },
  }
  return { client, log }
}

/** 이 체인에 이 메서드 호출이 있는지 (예: has(state, 'insert')) */
export const has = (state, method) => state.calls.some(([m]) => m === method)
