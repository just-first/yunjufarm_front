'use client'

import { useState } from 'react'
import { Drawer, Empty, Switch } from '../_ui/ui.jsx'
import { createItem, deleteItem, updateItem } from './api.js'

export default function KnowledgeTab({ knowledge, setKnowledge, setFlash }) {
  // editing: null(닫힘) 또는 { id(새 항목이면 null), title, body }
  const [editing, setEditing] = useState(null)

  const original = editing?.id ? knowledge.find((k) => k.id === editing.id) : null
  const changed = !original || original.title !== editing.title || original.body !== editing.body
  const valid = editing && editing.title.trim() && editing.body.trim()

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const open = (item) => {
    setEditing(item)
    setError('')
  }

  // 저장·삭제는 서버에 반영된 뒤 화면을 바꿉니다. 실패하면 서랍을 열어 둔 채 이유를 보여 줍니다.
  const run = async (task) => {
    setSaving(true)
    setError('')
    try {
      await task()
      setEditing(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const save = () =>
    run(async () => {
      const values = { title: editing.title.trim(), body: editing.body.trim() }
      if (editing.id) {
        const item = await updateItem('knowledge', editing.id, values)
        setKnowledge((list) => list.map((k) => (k.id === item.id ? item : k)))
        setFlash(`'${item.title}' 지식을 수정했습니다.`)
      } else {
        const item = await createItem('knowledge', values)
        setKnowledge((list) => [item, ...list])
        setFlash(`'${item.title}' 지식을 추가했습니다.`)
      }
    })

  const remove = () => {
    if (!window.confirm(`'${original.title}' 지식을 삭제할까요? 챗봇이 더 이상 이 내용을 참고하지 않습니다.`)) return
    run(async () => {
      await deleteItem('knowledge', original.id)
      setKnowledge((list) => list.filter((k) => k.id !== original.id))
      setFlash(`'${original.title}' 지식을 삭제했습니다.`)
    })
  }

  const toggle = async (k, on) => {
    try {
      const item = await updateItem('knowledge', k.id, { active: on })
      setKnowledge((list) => list.map((x) => (x.id === item.id ? item : x)))
      setFlash(`'${k.title}' 지식을 ${on ? '켰' : '껐'}습니다.`)
    } catch (err) {
      setFlash(err.message)
    }
  }

  return (
    <section className="admin-panel">
      <div className="admin-panel__head">
        <h2>공통 지식</h2>
        <button
          type="button"
          className="admin-btn admin-btn--primary"
          onClick={() => open({ id: null, title: '', body: '' })}
        >
          + 지식 추가
        </button>
      </div>
      <p className="chatbot-note">
        챗봇이 답할 때 참고하는 운영 정보입니다. 저장하면 다음 상담부터 반영되고, 끈 지식은 참고하지 않습니다.
        상품마다 다른 내용은 상품 상세에, 고객센터에 보일 질문은 콘텐츠 관리 → FAQ에 적어 주세요.
      </p>

      {knowledge.length === 0 ? (
        <Empty>등록된 지식이 없습니다.</Empty>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>사용</th>
                <th>제목</th>
                <th>내용</th>
                <th>수정일</th>
              </tr>
            </thead>
            <tbody>
              {knowledge.map((k) => (
                <tr key={k.id} className="is-clickable" onClick={() => open({ ...k })}>
                  <td onClick={(e) => e.stopPropagation()}>
                    <Switch checked={k.active} label={`${k.title} 사용`} onChange={(on) => toggle(k, on)} />
                  </td>
                  <td>
                    <strong>{k.title}</strong>
                  </td>
                  <td className="admin-table__wrap-cell chatbot-wrap">{k.body}</td>
                  <td>{k.updatedAt}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Drawer
        open={Boolean(editing)}
        title={editing?.id ? '지식 수정' : '지식 추가'}
        onClose={() => setEditing(null)}
        footer={
          editing && (
            <>
              {error && (
                <span className="chatbot-error" role="alert">
                  {error}
                </span>
              )}
              {original && (
                <button type="button" className="admin-btn admin-btn--danger" disabled={saving} onClick={remove}>
                  삭제
                </button>
              )}
              <button
                type="button"
                className="admin-btn admin-btn--primary"
                disabled={!valid || !changed || saving}
                onClick={save}
              >
                {saving ? '저장 중…' : '저장'}
              </button>
            </>
          )
        }
      >
        {editing && (
          <>
            <label className="admin-field">
              <span>제목</span>
              <input
                className="admin-input"
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                placeholder="예: 배송 정책"
              />
            </label>
            <label className="admin-field">
              <span>내용</span>
              <textarea
                className="admin-input"
                rows={8}
                value={editing.body}
                onChange={(e) => setEditing({ ...editing, body: e.target.value })}
              />
            </label>
          </>
        )}
      </Drawer>
    </section>
  )
}
