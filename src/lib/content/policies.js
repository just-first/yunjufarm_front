import 'server-only'
import { db, must } from '@/lib/db/supabase.js'
import { POLICY_DOCS, bumpVersion, policyDoc } from '@/data/policies.js'

// 약관·방침(policies 테이블)을 읽고 씁니다.
// 고칠 때 덮어쓰지 않고 새 버전 행을 더합니다. 회원이 동의한 버전(consents.version)과 짝을 맞추기 위해서입니다.
// 시행일(effective_at)이 오늘 이후인 버전은 그날부터 손님 화면에 보입니다. (약관 변경은 미리 알려야 해서)

export const BODY_MAX = 50_000

const COLUMNS = 'id, kind, version, body, effective_at'

/** 한 문서의 모든 버전. 시행일이 늦은 것이 앞입니다. */
export async function listPolicyVersions(kind) {
  return must(await db().from('policies').select(COLUMNS).eq('kind', kind).order('effective_at', { ascending: false }))
}

/**
 * 손님 화면용: 모든 버전 + 지금 시행 중인 것 + 시행 예정인 것(가장 가까운 것)
 * 각 버전에 시행 전이면 upcoming: true를 붙입니다.
 */
export async function getPolicyPage(kind) {
  const now = Date.now()
  const versions = (await listPolicyVersions(kind)).map((v) => ({ ...v, upcoming: Date.parse(v.effective_at) > now }))
  return {
    versions,
    current: versions.find((v) => !v.upcoming) ?? null,
    // 목록이 늦은 순이라 시행 예정 중 가장 가까운 것은 뒤에서 찾습니다.
    upcoming: versions.findLast((v) => v.upcoming) ?? null,
  }
}

/**
 * 회원가입 동의 화면용: 문서마다 지금 시행 중인 버전 하나씩. 아직 등록된 버전이 없으면 null입니다.
 * @param {string[]} kinds
 * @returns {Promise<Record<string, {version: string, body: string, effective_at: string} | null>>}
 */
export async function currentPolicies(kinds) {
  const wanted = kinds.filter((k) => policyDoc(k))
  if (!wanted.length) return {}
  const rows = must(
    await db()
      .from('policies')
      .select('kind, version, body, effective_at')
      .in('kind', wanted)
      .lte('effective_at', new Date().toISOString())
      .order('effective_at', { ascending: false }),
  )
  return Object.fromEntries(
    wanted.map((kind) => {
      const row = rows.find((r) => r.kind === kind)
      return [kind, row ? { version: row.version, body: row.body, effective_at: row.effective_at } : null]
    }),
  )
}

/** 관리자 화면용: 문서마다 가장 최근에 저장한 버전 */
export async function listLatestPolicies() {
  const rows = must(await db().from('policies').select(COLUMNS).order('effective_at', { ascending: false }))
  return POLICY_DOCS.map((doc) => ({ ...doc, latest: rows.find((r) => r.kind === doc.kind) ?? null }))
}

/**
 * 새 버전을 저장합니다.
 * @param {{ kind: string, body: string, effectiveDate?: string }} input effectiveDate: 'YYYY-MM-DD'(한국 날짜), 없으면 지금
 * @returns {Promise<{error: string} | {item: object}>}
 */
export async function savePolicy({ kind, body, effectiveDate }) {
  if (!policyDoc(kind)) return { error: '없는 문서입니다.' }
  const text = typeof body === 'string' ? body.trim() : ''
  if (!text) return { error: '본문을 입력해 주세요.' }
  if (text.length > BODY_MAX) return { error: `본문은 ${BODY_MAX.toLocaleString('ko-KR')}자까지 넣을 수 있어요.` }
  if (effectiveDate && !/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)) return { error: '시행일 형식이 잘못됐어요.' }

  const versions = await listPolicyVersions(kind)
  // 시행일 순서와 저장 순서가 다를 수 있어(예약 저장) 번호가 가장 큰 버전 다음 번호를 씁니다.
  const top = versions.map((v) => v.version).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1)
  // 시행일이 오늘(또는 지난 날)이면 지금 시각으로 둡니다. 같은 날 두 번 고쳐도 나중 것이 시행 중이 되게요.
  const scheduled = effectiveDate ? Date.parse(`${effectiveDate}T00:00:00+09:00`) : NaN
  const row = {
    kind,
    version: bumpVersion(top),
    body: text,
    effective_at: new Date(scheduled > Date.now() ? scheduled : Date.now()).toISOString(),
  }
  return { item: must(await db().from('policies').insert(row).select(COLUMNS).single()) }
}
