import 'server-only'
import { db, must } from '@/lib/db/supabase.js'
import { currentPolicies } from '@/lib/content/policies.js'

// 회원가입·첫 소셜 로그인 때 고른 약관 동의를 consents 테이블에 이력으로 남깁니다.
// 화면(AuthContext)은 동의 목록 [{ kind, agreed, version }]을 가입 정보(user_metadata.consents)에 싣고,
// 로그인되면 /api/account/consents를 불러 여기서 DB로 옮깁니다. (이메일 가입은 인증 메일을 누르기 전엔 세션이 없어서)
// 이미 기록이 있는 회원은 다시 쓰지 않습니다. 마케팅 동의는 buyer_profiles.marketing_opt_in에도 반영합니다.

const KINDS = ['terms', 'privacy', 'marketing', 'age14']

/** user_metadata.consents → 아직 기록이 없으면 consents 테이블에 남깁니다. 남겼으면 true */
export async function syncConsentsFromMetadata(user) {
  const items = Array.isArray(user?.user_metadata?.consents)
    ? user.user_metadata.consents.filter((c) => KINDS.includes(c?.kind))
    : []
  if (!items.length) return false

  const existing = must(await db().from('consents').select('id').eq('user_id', user.id).limit(1))
  if (existing.length) return false

  // 화면이 버전을 못 받았으면(정책 문서 미등록 등) 지금 시행 중인 버전, 그것도 없으면 'unversioned'
  const policies = await currentPolicies(items.map((c) => c.kind)).catch(() => ({}))
  const rows = items.map((c) => ({
    user_id: user.id,
    kind: c.kind,
    version: (typeof c.version === 'string' && c.version) || policies[c.kind]?.version || 'unversioned',
    agreed: c.agreed === true,
  }))
  must(await db().from('consents').insert(rows))

  const marketing = rows.find((r) => r.kind === 'marketing')
  if (marketing) {
    must(await db().from('buyer_profiles').update({ marketing_opt_in: marketing.agreed }).eq('user_id', user.id))
  }
  return true
}
