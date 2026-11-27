import 'server-only'
import { after } from 'next/server'
import { db } from '@/lib/db/supabase.js'

// 관리자가 돈·권한에 닿는 일을 하면 public.admin_audit_logs(0007)에 한 줄 남깁니다.
// 판매자가 "내가 안 바꿨다", 손님이 "환불 안 받았다"고 할 때 누가 언제 무엇을 했는지 보여 주기 위해서입니다.
// (환불·취소·보상, 설정, 정산, 지급대행, 상품 강제 수정·숨김, 판매자 승인·정지·수수료, 결제 재조회)
//
// 읽기는 관리자만(0009 RLS), 쓰기는 서버(서비스 키)만 합니다. 응답을 다 보낸 뒤 쓰므로 관리자 화면이 느려지지 않고,
// 기록이 실패해도 처리 자체는 되돌리지 않습니다(서버 로그에 남김).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_JSON = 4000

// 요청 본문을 그대로 넣되, 너무 길면 자릅니다. (사유 글 등)
function compact(value) {
  if (value == null) return null
  try {
    const text = JSON.stringify(value)
    return text.length <= MAX_JSON ? JSON.parse(text) : { truncated: text.slice(0, MAX_JSON) }
  } catch {
    return null
  }
}

/** 기록할 줄 만들기 (시험용으로 따로 둡니다) */
export function auditRow(admin, { action, targetType = null, targetId = null, before = null, after: afterValue = null, memo = null }) {
  return {
    admin_id: admin?.id ?? null,
    action: String(action).slice(0, 100),
    target_type: targetType,
    // target_id 칸은 uuid입니다. 정산 여러 건·설정(id=1)처럼 uuid가 아니면 비우고 after에 둡니다.
    target_id: UUID.test(String(targetId ?? '')) ? String(targetId) : null,
    before: compact(before),
    after: compact(afterValue),
    memo: memo == null ? null : String(memo).slice(0, 500),
  }
}

/**
 * 응답을 보낸 뒤 감사 기록을 남깁니다.
 * @param {{id: string} | null} admin adminFromRequest()로 구한 관리자
 * @param {{action: string, targetType?: string, targetId?: string, before?: any, after?: any, memo?: string}} entry
 */
export function audit(admin, entry) {
  const row = auditRow(admin, entry)
  after(async () => {
    const { error } = await db().from('admin_audit_logs').insert(row)
    if (error) console.error('[audit] 관리자 기록 실패', row.action, error.message)
  })
}
