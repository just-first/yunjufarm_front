import 'server-only'
import { db, must } from '@/lib/db/supabase.js'

// 단골 농부 (farmer_follows). 농부 상점(/people/:id)의 [단골 맺기]. 로그인한 회원 본인 것만 읽고 씁니다.
// 탈퇴하면 계정 삭제(FK cascade) 또는 개인정보 삭제(src/lib/account/withdraw.js)로 함께 지워집니다.

const UUID = /^[0-9a-f-]{36}$/i

export async function isFollowing(userId, farmerId) {
  if (!UUID.test(String(farmerId ?? ''))) return false
  const row = must(await db().from('farmer_follows').select('farmer_id').eq('user_id', userId).eq('farmer_id', farmerId).maybeSingle())
  return Boolean(row)
}

/** @returns {Promise<{ following: boolean } | { error: string, status: number }>} */
export async function setFollow(userId, farmerId, on) {
  if (!UUID.test(String(farmerId ?? ''))) return { error: '농부를 찾을 수 없어요.', status: 404 }
  if (on) {
    const farmer = must(await db().from('farmers').select('id').eq('id', farmerId).maybeSingle())
    if (!farmer) return { error: '농부를 찾을 수 없어요.', status: 404 }
    must(await db().from('farmer_follows').upsert({ user_id: userId, farmer_id: farmerId }, { onConflict: 'user_id,farmer_id', ignoreDuplicates: true }))
  } else {
    must(await db().from('farmer_follows').delete().eq('user_id', userId).eq('farmer_id', farmerId))
  }
  return { following: Boolean(on) }
}
