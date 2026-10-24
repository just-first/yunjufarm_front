'use client'

import { useState } from 'react'
import { DetailList, Drawer } from '../_ui/ui.jsx'
import EditorFooter from './EditorFooter.jsx'

// v1.2 → v1.3. 형식이 다르면 끝에 .1을 붙입니다.
const bumpVersion = (v) => {
  const m = /^v(\d+)\.(\d+)$/.exec(v)
  return m ? `v${m[1]}.${Number(m[2]) + 1}` : `${v}.1`
}

// 목데이터에는 본문이 없어 자리 채움 문구를 넣어 둡니다.
const sampleBody = (p) =>
  `${p.title}\n\n제1조 (목적)\n이 ${p.title}은(는) 윤주팜 쇼핑몰 이용에 관한 사항을 정합니다.\n\n제2조 (정의)\n(본문을 입력하세요)`

export default function PoliciesTab({ policies, setPolicies, setFlash }) {
  const [bodies, setBodies] = useState(() => Object.fromEntries(policies.map((p) => [p.id, sampleBody(p)])))
  const [openId, setOpenId] = useState(null)
  const [draft, setDraft] = useState('')

  const open = policies.find((p) => p.id === openId)
  const canSave = open && draft.trim() && draft !== bodies[open.id]

  const openPolicy = (p) => {
    setOpenId(p.id)
    setDraft(bodies[p.id])
  }

  const save = () => {
    const version = bumpVersion(open.version)
    setPolicies((list) => list.map((p) => (p.id === open.id ? { ...p, version, updatedAt: '2026-10-24' } : p)))
    setBodies((b) => ({ ...b, [open.id]: draft }))
    setFlash(`${open.title} ${version} 버전을 저장했습니다.`)
    setOpenId(null)
  }

  return (
    <section className="admin-panel">
      <h2>정책 페이지</h2>
      <p className="content-note">저장할 때마다 새 버전이 만들어지고, 이전 버전은 기록으로 남습니다.</p>
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>문서</th>
              <th>버전</th>
              <th>최종 수정일</th>
            </tr>
          </thead>
          <tbody>
            {policies.map((p) => (
              <tr key={p.id} className="is-clickable" onClick={() => openPolicy(p)}>
                <td>
                  <strong>{p.title}</strong>
                  <span className="admin-table__sub">/policy/{p.slug}</span>
                </td>
                <td>{p.version}</td>
                <td>{p.updatedAt}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Drawer
        open={Boolean(open)}
        title={open?.title}
        onClose={() => setOpenId(null)}
        footer={open && <EditorFooter onSave={save} canSave={canSave} saveLabel="새 버전으로 저장" />}
      >
        {open && (
          <>
            <DetailList
              rows={[
                ['현재 버전', open.version],
                ['최종 수정일', open.updatedAt],
                ['주소', `/policy/${open.slug}`],
              ]}
            />
            <label className="admin-field">
              <span>본문</span>
              <textarea className="admin-input" rows={14} value={draft} onChange={(e) => setDraft(e.target.value)} />
              <small>저장하면 {bumpVersion(open.version)}(으)로 올라갑니다. 내용이 바뀌어야 저장할 수 있습니다.</small>
            </label>
          </>
        )}
      </Drawer>
    </section>
  )
}
