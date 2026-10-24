'use client'

import { useState } from 'react'
import { matches } from '../_ui/format.js'
import { Badge, Drawer, Empty, SearchInput, Tabs, Toolbar } from '../_ui/ui.jsx'
import EditorFooter from './EditorFooter.jsx'
import { newId } from './reorder.js'

const CATEGORIES = ['배송', '주문', '환불', '회원', '판매자']

export default function FaqsTab({ faqs, setFaqs, setFlash }) {
  const [category, setCategory] = useState('all')
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState(null)

  const categories = [...new Set([...CATEGORIES, ...faqs.map((f) => f.category)])]
  const visible = [...faqs]
    .sort((a, b) => a.order - b.order)
    .filter((f) => category === 'all' || f.category === category)
    .filter((f) => matches(f, query, ['question', 'answer']))
  const original = editing?.id ? faqs.find((f) => f.id === editing.id) : null
  const changed =
    !original ||
    original.category !== editing.category ||
    original.question !== editing.question ||
    original.answer !== editing.answer
  const valid = editing && editing.question.trim() && editing.answer.trim()

  const save = () => {
    const p = { category: editing.category, question: editing.question.trim(), answer: editing.answer.trim() }
    if (editing.id) {
      setFaqs((list) => list.map((f) => (f.id === editing.id ? { ...f, ...p } : f)))
      setFlash('FAQ를 수정했습니다.')
    } else {
      setFaqs((list) => [...list, { id: newId('f'), ...p, order: Math.max(0, ...list.map((f) => f.order)) + 1 }])
      setFlash('FAQ를 추가했습니다.')
    }
    setEditing(null)
  }

  const remove = () => {
    if (!window.confirm(`'${original.question}' FAQ를 삭제할까요?`)) return
    setFaqs((list) => list.filter((f) => f.id !== original.id))
    setFlash('FAQ를 삭제했습니다.')
    setEditing(null)
  }

  return (
    <section className="admin-panel">
      <Toolbar>
        <Tabs
          label="FAQ 분류"
          value={category}
          onChange={setCategory}
          tabs={[
            { value: 'all', label: '전체', count: faqs.length },
            ...categories.map((c) => ({ value: c, label: c, count: faqs.filter((f) => f.category === c).length })),
          ]}
        />
        <span className="admin-btn-group">
          <SearchInput value={query} onChange={setQuery} placeholder="질문·답변 검색" />
          <button
            type="button"
            className="admin-btn admin-btn--primary"
            onClick={() =>
              setEditing({ id: null, category: category === 'all' ? CATEGORIES[0] : category, question: '', answer: '' })
            }
          >
            + FAQ 추가
          </button>
        </span>
      </Toolbar>

      {visible.length === 0 ? (
        <Empty />
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>분류</th>
                <th>질문 · 답변</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((f) => (
                <tr key={f.id} className="is-clickable" onClick={() => setEditing({ ...f })}>
                  <td>
                    <Badge>{f.category}</Badge>
                  </td>
                  <td className="admin-table__wrap-cell content-wrap">
                    <strong>{f.question}</strong>
                    <span className="admin-table__sub">{f.answer}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Drawer
        open={Boolean(editing)}
        title={editing?.id ? 'FAQ 수정' : 'FAQ 추가'}
        onClose={() => setEditing(null)}
        footer={
          editing && <EditorFooter onDelete={original && remove} onSave={save} canSave={valid && changed} />
        }
      >
        {editing && (
          <>
            <label className="admin-field">
              <span>분류</span>
              <select
                className="admin-select"
                value={editing.category}
                onChange={(e) => setEditing({ ...editing, category: e.target.value })}
              >
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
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
                rows={6}
                value={editing.answer}
                onChange={(e) => setEditing({ ...editing, answer: e.target.value })}
              />
            </label>
          </>
        )}
      </Drawer>
    </section>
  )
}
