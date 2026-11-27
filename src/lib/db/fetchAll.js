import 'server-only'
import { must } from '@/lib/db/supabase.js'

// Supabase(PostgREST)는 한 번에 최대 1000줄만 돌려줍니다. .limit(10000)을 걸어도 1000줄에서 끊깁니다.
// 전부 읽어야 하는 집계(정산·매출·잔액 등)는 이 함수로 1000줄씩 나눠 끝까지 읽습니다.
//
//   const rows = await fetchAll(() => db().from('orders').select('id, amount').eq('status', 'confirmed').order('id'))
//
// - build는 매번 새 쿼리를 만들어 돌려주는 함수여야 합니다. (쿼리 객체는 한 번만 쓸 수 있어서)
// - 쪽 사이에 줄이 빠지거나 겹치지 않게, 겹치지 않는 칸(id 등)으로 끝나는 정렬을 꼭 붙이세요.

export const PAGE_SIZE = 1000

/**
 * 오류를 throw하지 않고 { data, error }로 돌려줍니다. (칸이 없을 때 다른 칸으로 다시 읽는 곳 등)
 * @param {() => any} build 새 Supabase 쿼리를 만드는 함수 (.range를 붙이기 전)
 * @param {{ max?: number }} [opts] max: 최대 줄 수 (기본 끝까지)
 * @returns {Promise<{ data: any[] | null, error: any }>}
 */
export async function fetchAllResult(build, { max = Infinity } = {}) {
  const rows = []
  while (rows.length < max) {
    const { data, error } = await build().range(rows.length, rows.length + PAGE_SIZE - 1)
    if (error) return { data: null, error }
    rows.push(...(data ?? []))
    if (!data || data.length < PAGE_SIZE) break
  }
  return { data: rows.length > max ? rows.slice(0, max) : rows, error: null }
}

/** fetchAllResult와 같지만 실패하면 throw 합니다. (must와 같은 규칙) */
export async function fetchAll(build, opts) {
  return must(await fetchAllResult(build, opts))
}
