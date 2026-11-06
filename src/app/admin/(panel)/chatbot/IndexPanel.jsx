'use client'

import { useEffect, useState } from 'react'
import { getIndexStatus, rebuildIndex } from './api.js'

// 상추봇 검색 색인(knowledge_chunks) 현황과 "지금 맞추기" 버튼입니다.
// 평소에는 상담·상품 수정·지식 저장 뒤에 자동으로 맞춰집니다. OPENROUTER_API_KEY를 처음 넣었거나
// 색인이 비어 상추봇이 검색 없이 전체 정보로만 답할 때 여기서 직접 맞춥니다.

const SOURCE_LABELS = { product: '상품', policy: '운영 정책', faq: 'FAQ', knowledge: '공통 지식', cache: '캐시 답변' }

const koreaTime = (iso) =>
  iso ? new Date(iso).toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 16) : '-'

export default function IndexPanel({ setFlash }) {
  const [status, setStatus] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = () =>
    getIndexStatus()
      .then((s) => {
        setStatus(s)
        setError('')
      })
      .catch((err) => setError(`색인 현황을 불러오지 못했습니다. ${err.message}`))

  useEffect(() => {
    load()
  }, [])

  const rebuild = async () => {
    setBusy(true)
    setError('')
    try {
      const r = await rebuildIndex()
      const changes = [
        r.embedded && `새로 반영 ${r.embedded}건`,
        r.revived && `다시 켬 ${r.revived}건`,
        r.deactivated && `검색에서 뺌 ${r.deactivated}건`,
      ].filter(Boolean)
      setFlash(`색인을 맞췄습니다. 문서 ${r.total}건 — ${changes.length ? changes.join(', ') : '바뀐 내용 없음'}`)
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const empty = status && status.active === 0

  return (
    <section className="admin-panel chatbot-index">
      <div className="admin-panel__head">
        <h2>검색 색인</h2>
        <button type="button" className="admin-btn" disabled={busy} onClick={rebuild}>
          {busy ? '맞추는 중…' : '지금 색인 맞추기'}
        </button>
      </div>
      <p className="chatbot-note">
        상추봇은 질문과 관련된 문서만 골라 답합니다. 상품·지식을 바꾸면 자동으로 다시 맞추니 평소에는 누를 필요가
        없습니다. 바뀐 문서만 다시 읽어 AI 비용이 듭니다.
      </p>

      {error && (
        <p className="chatbot-error" role="alert">
          {error}
        </p>
      )}

      {status && (
        <>
          {empty && (
            <p className="admin-mock" role="status">
              <strong>색인이 비어 있습니다.</strong> 상추봇이 검색 없이 전체 정보로 답하고 있습니다. OPENROUTER_API_KEY를
              확인한 뒤 ‘지금 색인 맞추기’를 눌러 주세요.
            </p>
          )}
          <dl className="chatbot-index__list">
            <div>
              <dt>검색 중인 문서</dt>
              <dd>{status.active}건</dd>
            </div>
            {Object.entries(status.bySource).map(([type, count]) => (
              <div key={type}>
                <dt>{SOURCE_LABELS[type] ?? type}</dt>
                <dd>{count}건</dd>
              </div>
            ))}
            {status.inactive > 0 && (
              <div>
                <dt>검색에서 뺀 문서</dt>
                <dd>{status.inactive}건</dd>
              </div>
            )}
            <div>
              <dt>마지막 갱신</dt>
              <dd>{koreaTime(status.updatedAt)}</dd>
            </div>
          </dl>
        </>
      )}
    </section>
  )
}
