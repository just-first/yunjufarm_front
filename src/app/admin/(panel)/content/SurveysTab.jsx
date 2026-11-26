'use client'

import { useState } from 'react'
import { num } from '../_ui/format.js'
import { Badge, BarList, Drawer, Empty, Switch } from '../_ui/ui.jsx'
import { send } from './api.js'
import EditorFooter, { DrawerError } from './EditorFooter.jsx'
import { newId } from './reorder.js'
import { Spinner } from '@/components/Progress.jsx'

const TYPES = { single: '단일 선택', multiple: '복수 선택' }
const MAX_OPTIONS = 8

// 편집 중 선택지는 { key, id, label, count }로 들고 있습니다.
// 기존 선택지는 id를 그대로 보내 이름을 바꿔도 응답 수가 따라가고, 지우면 응답도 함께 사라집니다.
const toDraft = (s) => ({
  id: s.id,
  question: s.question,
  type: s.type,
  options: s.options.map((o) => ({ key: o.id, id: o.id, label: o.label, count: o.count })),
})

const newOption = () => ({ key: newId('n'), id: null, label: '', count: 0 })

export default function SurveysTab({ surveys, setSurveys, act, busy, error }) {
  const [editing, setEditing] = useState(null)

  const original = editing?.id ? surveys.find((s) => s.id === editing.id) : null
  const labels = editing ? editing.options.map((o) => o.label.trim()) : []
  const duplicated = new Set(labels).size !== labels.length
  const valid = editing && editing.question.trim() && labels.length >= 2 && labels.every(Boolean) && !duplicated
  const changed =
    !original ||
    original.question !== editing.question ||
    original.type !== editing.type ||
    original.options.map((o) => `${o.id}:${o.label}`).join('\n') !==
      editing.options.map((o, i) => `${o.id}:${labels[i]}`).join('\n')

  const setOption = (key, label) =>
    setEditing((e) => ({ ...e, options: e.options.map((o) => (o.key === key ? { ...o, label } : o)) }))

  const replace = (item) => setSurveys((list) => list.map((s) => (s.id === item.id ? item : s)))

  const save = async () => {
    const body = {
      question: editing.question.trim(),
      type: editing.type,
      options: editing.options.map((o, i) => ({ id: o.id, label: labels[i] })),
    }
    const ok = await act(async () => {
      if (editing.id) {
        replace((await send(`surveys/${editing.id}`, 'PATCH', { action: 'edit', ...body })).item)
        return '설문을 수정했습니다.'
      }
      const { item } = await send('surveys', 'POST', body)
      setSurveys((list) => [...list, item])
      return '설문을 추가했습니다. 확인 후 진행을 켜 주세요.'
    })
    if (ok) setEditing(null)
  }

  const remove = async () => {
    if (!window.confirm(`'${original.question}' 설문을 삭제할까요? 응답 기록도 함께 사라집니다.`)) return
    const ok = await act(async () => {
      await send(`surveys/${original.id}`, 'DELETE')
      setSurveys((list) => list.filter((s) => s.id !== original.id))
      return '설문을 삭제했습니다.'
    })
    if (ok) setEditing(null)
  }

  const toggle = (s, on) =>
    act(async () => {
      replace((await send(`surveys/${s.id}`, 'PATCH', { action: 'toggle', on })).item)
      return `설문을 ${on ? '진행' : '중지'}했습니다.`
    })

  return (
    <section className="admin-panel">
      <div className="admin-panel__head">
        <h2>설문</h2>
        <button
          type="button"
          className="admin-btn admin-btn--primary"
          onClick={() => setEditing({ id: null, question: '', type: 'single', options: [newOption(), newOption()] })}
        >
          + 설문 추가
        </button>
      </div>
      <p className="content-note">마이페이지·주문 완료 화면에 표시</p>

      {surveys.length === 0 && <Empty>등록된 설문이 없습니다.</Empty>}
      <div className="content-surveys">
        {surveys.map((s) => {
          const total = s.options.reduce((sum, o) => sum + o.count, 0)
          return (
            <article key={s.id} className="content-survey">
              <div className="content-survey__head">
                <div>
                  <strong>{s.question}</strong>
                  <span className="admin-table__sub">
                    {TYPES[s.type]} · 응답 {num(total)}
                    {s.type === 'multiple' ? '표' : '명'}
                  </span>
                </div>
                <span className="content-inline">
                  <Switch checked={s.active} label={`${s.question} 진행`} onChange={(on) => !busy && toggle(s, on)} />
                </span>
              </div>
              <div>
                <Badge tone={s.active ? 'green' : 'gray'}>{s.active ? '진행 중' : '중지'}</Badge>
              </div>
              <BarList
                items={s.options.map((o) => ({ label: o.label, value: o.count }))}
                format={(n) => `${num(n)} (${total ? Math.round((n / total) * 100) : 0}%)`}
              />
              <div>
                <button type="button" className="admin-btn" onClick={() => setEditing(toDraft(s))}>
                  질문·선택지 수정
                </button>
              </div>
            </article>
          )
        })}
      </div>

      <Drawer
        open={Boolean(editing)}
        title={editing?.id ? '설문 수정' : '설문 추가'}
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
              <span>질문</span>
              <input
                className="admin-input"
                value={editing.question}
                onChange={(e) => setEditing({ ...editing, question: e.target.value })}
              />
            </label>
            <label className="admin-field">
              <span>응답 방식</span>
              <select
                className="admin-select"
                value={editing.type}
                onChange={(e) => setEditing({ ...editing, type: e.target.value })}
              >
                {Object.entries(TYPES).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <div className="admin-field">
              <span>선택지</span>
              <div className="content-options">
                {editing.options.map((o, i) => (
                  <div key={o.key} className="content-option">
                    <input
                      className="admin-input"
                      value={o.label}
                      onChange={(e) => setOption(o.key, e.target.value)}
                      placeholder={`선택지 ${i + 1}`}
                      aria-label={`선택지 ${i + 1}`}
                    />
                    {o.count > 0 && <small>{num(o.count)}</small>}
                    <button
                      type="button"
                      className="admin-btn admin-btn--danger"
                      disabled={editing.options.length <= 2}
                      onClick={() => setEditing({ ...editing, options: editing.options.filter((x) => x.key !== o.key) })}
                    >
                      삭제
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="admin-btn"
                disabled={editing.options.length >= MAX_OPTIONS}
                onClick={() => setEditing({ ...editing, options: [...editing.options, newOption()] })}
              >
                + 선택지 추가
              </button>
              <small>
                선택지는 2~{MAX_OPTIONS}개입니다. 지운 선택지의 응답 수는 함께 사라집니다.
                {duplicated && ' 같은 이름의 선택지가 있습니다.'}
              </small>
            </div>
            <DrawerError message={error} />
          </>
        )}
      </Drawer>
    </section>
  )
}
