// src/lib/db/supabase.js 가짜. 시험이 globalThis.__db에 가짜 클라이언트(test/helpers/fakeDb.mjs)를 넣습니다.
export function db() {
  if (!globalThis.__db) throw new Error('시험: globalThis.__db가 없습니다 (DB에 닿으면 안 되는 시험)')
  return globalThis.__db
}
export function must({ data, error }) {
  if (error) throw Object.assign(new Error(`Supabase: ${error.message}`), { code: error.code, details: error.details })
  return data
}
