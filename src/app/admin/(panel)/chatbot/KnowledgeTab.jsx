'use client'

import { useState } from 'react'
import { Drawer, Empty } from '../_ui/ui.jsx'
import { newId } from './reorder.js'

export default function KnowledgeTab({ knowledge, setKnowledge, setFlash }) {
  // editing: null(닫힘) 또는 { id(새 항목이면 null), title, body }
  const [editing, setEditing] = useState(null)

  const original = editing?.id ? knowledge.find((k) => k.id === editing.id) : null
  const changed = !original || original.title !== editing.title || original.body !== editing.body
  const valid = editing && editing.title.trim() && editing.body.trim()

  const save = () => {
    const patch = { title: editing.title.trim(), body: editing.body.trim(), updatedAt: '2026-10-24' }
    if (editing.id) {
      setKnowledge((list) => list.map((k) => (k.id === editing.id ? { ...k, ...patch } : k)))
      setFlash(`'${patch.title}' 지식을 수정했습니다.`)
    } else {
      setKnowledge((list) => [...list, { id: newId('k'), ...patch }])
      setFlash(`'${patch.title}' 지식을 추가했습니다.`)
    }
    setEditing(null)
  }

  const remove = () => {
    if (!window.confirm(`'${original.title}' 지식을 삭제할까요? 챗봇이 더 이상 이 내용을 참고하지 않습니다.`)) return
    setKnowledge((list) => list.filter((k) => k.id !== original.id))
    setFlash(`'${original.title}' 지식을 삭제했습니다.`)
    setEditing(null)
  }

  return (
    <section className="admin-panel">
      <div className="admin-panel__head">
        <h2>공통 지식</h2>
        <button
          type="button"
          className="admin-btn admin-btn--primary"
          onClick={() => setEditing({ id: null, title: '', body: '' })}
        >
          + 지식 추가
        </button>
      </div>
      <p className="chatbot-note">
        챗봇이 답할 때 항상 참고하는 운영 정보입니다. 상품마다 다른 내용은 상품 상세에 적어 주세요.
      </p>

      {knowledge.length === 0 ? (
        <Empty>등록된 지식이 없습니다.</Empty>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>제목</th>
                <th>내용</th>
                <th>수정일</th>
              </tr>
            </thead>
            <tbody>
              {knowledge.map((k) => (
                <tr key={k.id} className="is-clickable" onClick={() => setEditing({ ...k })}>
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
              {original && (
                <button type="button" className="admin-btn admin-btn--danger" onClick={remove}>
                  삭제
                </button>
              )}
              <button type="button" className="admin-btn admin-btn--primary" disabled={!valid || !changed} onClick={save}>
                저장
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
