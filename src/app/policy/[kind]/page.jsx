import Link from 'next/link'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { policyDoc } from '@/data/policies.js'
import { getPolicyPage } from '@/lib/content/policies.js'

// 약관·방침 (/policy/terms · /policy/privacy · /policy/noemail · /policy/marketing)
// 본문은 관리자 화면에서 입력한 그대로(줄바꿈 포함) 보여 줍니다. ?v=v1.0 으로 지난 버전도 볼 수 있습니다.

const koreaDate = (iso) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })

export async function generateMetadata({ params }) {
  const { kind } = await params
  return { title: policyDoc(kind)?.title ?? '문서를 찾을 수 없습니다' }
}

export default async function PolicyPage({ params, searchParams }) {
  const { kind } = await params
  const { v } = await searchParams
  const doc = policyDoc(kind)
  if (!doc) notFound()

  await connection()
  const { versions, current, upcoming } = await getPolicyPage(kind)
  const shown = (v && versions.find((p) => p.version === v)) || current

  return (
    <section className="section">
      <div className="container policy">
        <h1>{doc.title}</h1>

        {upcoming && shown !== upcoming && (
          <p className="policy__notice">
            {koreaDate(upcoming.effective_at)}부터 {doc.title}이 바뀝니다.{' '}
            <Link href={`/policy/${kind}?v=${upcoming.version}`}>바뀌는 내용 보기</Link>
          </p>
        )}

        {shown ? (
          <>
            <p className="policy__meta">
              {shown.version} · 시행일 {koreaDate(shown.effective_at)}
              {shown.upcoming ? ' (시행 예정)' : shown !== current && ' (지난 버전)'}
            </p>
            <div className="policy__body">{shown.body}</div>
          </>
        ) : (
          <p className="policy__empty">아직 준비 중인 문서예요.</p>
        )}

        {versions.length > 1 && (
          <nav className="policy__versions" aria-label={`${doc.title} 버전`}>
            <h2>버전 기록</h2>
            <ul>
              {versions.map((p) => (
                <li key={p.id}>
                  {p === shown ? (
                    <strong>
                      {p.version} · {koreaDate(p.effective_at)}
                    </strong>
                  ) : (
                    <Link href={`/policy/${kind}?v=${p.version}`}>
                      {p.version} · {koreaDate(p.effective_at)}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
    </section>
  )
}
