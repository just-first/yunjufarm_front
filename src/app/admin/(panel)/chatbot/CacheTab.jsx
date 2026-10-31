'use client'

import { useState } from 'react'
import { matches, num } from '../_ui/format.js'
import { Drawer, Empty, SearchInput, Toolbar } from '../_ui/ui.jsx'
import { createCache, deleteCache, updateCache } from './api.js'

export default function CacheTab({ cached, setCached, setFlash }) {
  const [query, setQuery] = useState('')
  // editing: null(닫힘) 또는 { id(새 항목이면 null), question, answer }
  const [editing, setEditing] = useState(null)
  const [error, setError] = useState('')

  const visible = cached.filter((c) => matches(c, query, ['question', 'answer']))
  const original = editing?.id ? cached.find((c) => c.id === editing.id) : null
  const changed = !original || original.question !== editing.question || original.answer !== editing.answer
  const valid = editing && editing.question.trim() && editing.answer.trim()

  // 서버(chatbot_cache)에 저장해야 상추봇 답변에 반영됩니다.
  const save = async () => {
    const patch = { question: editing.question.trim(), answer: editing.answer.trim() }
    setError('')
    try {
      if (editing.id) {
        const item = await updateCache(editing.id, patch)
        setCached((list) => list.map((c) => (c.id === editing.id ? item : c)))
        setFlash('캐시 답변을 수정했습니다.')
      } else {
        const item = await createCache(patch)
        setCached((list) => [item, ...list])
        setFlash('캐시 답변을 추가했습니다.')
      }
      setEditing(null)
    } catch (e) {
      setError(e.message)
    }
  }

  const remove = async () => {
    if (!window.confirm(`'${original.question}' 캐시 답변을 삭제할까요?`)) return
    setError('')
    try {
      await deleteCache(original.id)
      setCached((list) => list.filter((c) => c.id !== original.id))
      setFlash('캐시 답변을 삭제했습니다.')
      setEditing(null)
    } catch (e) {
      setError(e.message)
    }
  }

  return (
    <section className="admin-panel">
      <Toolbar>
        <SearchInput value={query} onChange={setQuery} placeholder="질문·답변 검색" />
        <button
          type="button"
          className="admin-btn admin-btn--primary"
          onClick={() => {
            setError('')
            setEditing({ id: null, question: '', answer: '' })
          }}
        >
          + 캐시 답변 추가
        </button>
      </Toolbar>

      {visible.length === 0 ? (
        <Empty />
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>질문</th>
                <th>답변</th>
                <th className="admin-table__num">사용 횟수</th>
                <th>수정일</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((c) => (
                <tr
                  key={c.id}
                  className="is-clickable"
                  onClick={() => {
                    setError('')
                    setEditing({ ...c })
                  }}
                >
                  <td>
                    <strong>{c.question}</strong>
                  </td>
                  <td className="admin-table__wrap-cell chatbot-wrap">{c.answer}</td>
                  <td className="admin-table__num">{num(c.hits)}회</td>
                  <td>{c.updatedAt}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Drawer
        open={Boolean(editing)}
        title={editing?.id ? '캐시 답변 수정' : '캐시 답변 추가'}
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
              <span>질문</span>
              <input
                className="admin-input"
                value={editing.question}
                onChange={(e) => setEditing({ ...editing, question: e.target.value })}
              />
            </label>
            <label className="admin-field">
              <span>답변</span>
              <textarea
                className="admin-input"
                value={editing.answer}
                onChange={(e) => setEditing({ ...editing, answer: e.target.value })}
              />
            </label>
            {original && (
              <p className="admin-panel__note">
                지금까지 {num(original.hits)}회 사용됐습니다. 마지막 수정 {original.updatedAt}
              </p>
            )}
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
