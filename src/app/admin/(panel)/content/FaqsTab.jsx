'use client'

import { useState } from 'react'
import { matches } from '../_ui/format.js'
import { Badge, Drawer, Empty, SearchInput, Tabs, Toolbar } from '../_ui/ui.jsx'
import { send } from './api.js'
import EditorFooter, { DrawerError } from './EditorFooter.jsx'
import { Spinner } from '@/components/Progress.jsx'

const CATEGORIES = ['배송', '주문', '환불', '회원', '판매자']

export default function FaqsTab({ faqs, setFaqs, act, busy, error }) {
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

  const save = async () => {
    const body = { category: editing.category, question: editing.question.trim(), answer: editing.answer.trim() }
    const ok = await act(async () => {
      if (editing.id) {
        const { item } = await send(`faqs/${editing.id}`, 'PATCH', { action: 'edit', ...body })
        setFaqs((list) => list.map((f) => (f.id === item.id ? item : f)))
        return 'FAQ를 수정했습니다.'
      }
      const { item } = await send('faqs', 'POST', body)
      setFaqs((list) => [...list, item])
      return 'FAQ를 추가했습니다.'
    })
    if (ok) setEditing(null)
  }

  const remove = async () => {
    if (!window.confirm(`'${original.question}' FAQ를 삭제할까요?`)) return
    const ok = await act(async () => {
      await send(`faqs/${original.id}`, 'DELETE')
      setFaqs((list) => list.filter((f) => f.id !== original.id))
      return 'FAQ를 삭제했습니다.'
    })
    if (ok) setEditing(null)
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
          editing && (
            <EditorFooter
              onDelete={original && !busy && remove}
              onSave={save}
              canSave={valid && changed && !busy}
              saveLabel={busy ? <Spinner size={16} label="저장 중" /> : '저장'}
            />
          )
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
            <DrawerError message={error} />
          </>
        )}
      </Drawer>
    </section>
  )
}
