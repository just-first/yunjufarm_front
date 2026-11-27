'use client'

import { useState } from 'react'
import { bumpVersion } from '@/data/policies.js'
import { DetailList, Drawer } from '../_ui/ui.jsx'
import EditorFooter from './EditorFooter.jsx'
import { Spinner } from '@/components/Progress.jsx'

// 약관·방침 본문을 직접 입력해 policies 테이블에 저장합니다. (POST /api/policies)
// 저장할 때마다 새 버전이 생기고 이전 버전은 손님 화면(/policy/{kind})의 '버전 기록'에 남습니다.

const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })

export default function PoliciesTab({ policies, setPolicies, setFlash, dbError }) {
  const [openId, setOpenId] = useState(null)
  const [draft, setDraft] = useState('')
  const [effectiveDate, setEffectiveDate] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const open = policies.find((p) => p.id === openId)
  const canSave = open && !saving && draft.trim() && draft.trim() !== open.body

  const openPolicy = (p) => {
    setOpenId(p.id)
    setDraft(p.body)
    setEffectiveDate(today())
    setError('')
  }

  const save = async () => {
    setSaving(true)
    setError('')
    try {
      const res = await fetch('/api/policies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: open.kind, body: draft, effectiveDate }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? `저장하지 못했습니다. (${res.status})`)
      const { version, body } = data.item
      setPolicies((list) => list.map((p) => (p.id === open.id ? { ...p, version, body, updatedAt: effectiveDate } : p)))
      setFlash(`${open.title} ${version} 버전을 저장했습니다.`)
      setOpenId(null)
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="admin-panel">
      <h2>정책 페이지</h2>
      <p className="content-note">
        실제 데이터(Supabase)에 저장됩니다. 저장할 때마다 새 버전이 만들어지고, 이전 버전은 기록으로 남습니다.
      </p>
      {dbError && (
        <p className="admin-mock" role="alert">
          <strong>정책 문서를 불러오지 못했습니다.</strong> {dbError}
        </p>
      )}
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>문서</th>
              <th>버전</th>
              <th>시행일</th>
            </tr>
          </thead>
          <tbody>
            {policies.map((p) => (
              <tr key={p.id} className="is-clickable" onClick={() => openPolicy(p)}>
                <td>
                  <strong>{p.title}</strong>
                  <span className="admin-table__sub">/policy/{p.slug}</span>
                </td>
                <td>{p.version ?? '아직 없음'}</td>
                <td>{p.updatedAt ?? '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Drawer
        open={Boolean(open)}
        title={open?.title}
        onClose={() => setOpenId(null)}
        footer={
          open && <EditorFooter onSave={save} canSave={canSave} saveLabel={saving ? <Spinner size={16} label="저장 중" /> : '새 버전으로 저장'} />
        }
      >
        {open && (
          <>
            <DetailList
              rows={[
                ['현재 버전', open.version ?? '아직 없음'],
                ['시행일', open.updatedAt],
                [
                  '주소',
                  <a key="link" href={`/policy/${open.slug}`} target="_blank" rel="noreferrer">
                    /policy/{open.slug}
                  </a>,
                ],
              ]}
            />
            <label className="admin-field">
              <span>본문</span>
              <textarea
                className="admin-input"
                rows={18}
                value={draft}
                placeholder={'제1조 (목적)\n이 약관은 …\n\n제2조 (정의)\n…'}
                onChange={(e) => setDraft(e.target.value)}
              />
              <small>
                입력한 줄바꿈 그대로 보입니다. 저장하면 {bumpVersion(open.version)}(으)로 올라갑니다. 내용이 바뀌어야 저장할 수
                있습니다.
              </small>
            </label>
            <label className="admin-field">
              <span>시행일</span>
              <input
                type="date"
                className="admin-input"
                value={effectiveDate}
                min={today()}
                onChange={(e) => setEffectiveDate(e.target.value)}
              />
              <small>약관을 바꿀 때는 시행 7일 전(손님에게 불리하면 30일 전)부터 알려야 합니다. 시행일까지는 지금 버전이 보입니다.</small>
            </label>
            {error && (
              <p className="admin-panel__note" role="alert">
                {error}
              </p>
            )}
          </>
        )}
      </Drawer>
    </section>
  )
}
