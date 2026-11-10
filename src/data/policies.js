// 약관·방침 문서 목록. kind는 DB enum policy_kind 값이고, 주소(/policy/{kind})에도 그대로 씁니다.
// 본문은 관리자 화면(콘텐츠 관리 → 정책 페이지)에서 입력하고 policies 테이블에 버전별로 쌓입니다.
// 문서를 더 늘리려면 policy_kind enum에 값을 추가하는 마이그레이션이 먼저 필요합니다.
export const POLICY_DOCS = [
  { kind: 'terms', title: '이용약관' },
  { kind: 'privacy', title: '개인정보처리방침' },
  { kind: 'noemail', title: '이메일무단수집거부' },
  { kind: 'marketing', title: '마케팅 정보 수신 동의' },
]

export const policyDoc = (kind) => POLICY_DOCS.find((d) => d.kind === kind) ?? null

// 없음 → v1.0, v1.2 → v1.3. 형식이 다르면 끝에 .1을 붙입니다.
export const bumpVersion = (v) => {
  if (!v) return 'v1.0'
  const m = /^v(\d+)\.(\d+)$/.exec(v)
  return m ? `v${m[1]}.${Number(m[2]) + 1}` : `${v}.1`
}
