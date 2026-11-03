import 'server-only'
import { db, must } from '@/lib/db/supabase.js'

// 후기·문의에 붙일 이름들입니다.

/** 손님 화면에 보일 작성자 이름: 가운데를 가립니다. (김민수 → 김*수, 이준 → 이*, 이름 없음 → 회원) */
export function maskName(name) {
  const chars = [...String(name ?? '').trim()]
  if (!chars.length) return '회원'
  if (chars.length <= 2) return `${chars[0]}*`
  return `${chars[0]}${'*'.repeat(chars.length - 2)}${chars.at(-1)}`
}

/** 회원 id → 이름 (profiles.name). 없으면 '회원' */
export async function profileNames(ids) {
  const wanted = [...new Set(ids.filter(Boolean))]
  if (!wanted.length) return new Map()
  const rows = must(await db().from('profiles').select('id, name').in('id', wanted))
  return new Map(rows.map((r) => [r.id, r.name || '회원']))
}

/** 판매자 id → 상점 이름 (상호, 없으면 농가 이름) */
export async function sellerNames(ids) {
  const wanted = [...new Set(ids.filter(Boolean))]
  if (!wanted.length) return new Map()
  const [profiles, farmers] = await Promise.all([
    db().from('seller_profiles').select('user_id, shop_name').in('user_id', wanted),
    db().from('farmers').select('seller_id, name').in('seller_id', wanted).order('created_at', { ascending: true }),
  ])
  const farmerOf = new Map()
  for (const f of must(farmers)) if (!farmerOf.has(f.seller_id)) farmerOf.set(f.seller_id, f.name)
  return new Map(must(profiles).map((p) => [p.user_id, p.shop_name || farmerOf.get(p.user_id) || '판매자']))
}
