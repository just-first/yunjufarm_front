'use client'

import { useState } from 'react'
import { Drawer, Empty, Switch } from '../_ui/ui.jsx'
import { createItem, deleteItem, reorderButtons, updateItem } from './api.js'
import { byOrder, move } from './reorder.js'
import { Spinner } from '@/components/Progress.jsx'

// 챗봇 창이 좁아 버튼이 많으면 두 줄을 넘깁니다.
const MAX_BUTTONS = 6

export default function QuickButtonsTab({ buttons, setButtons, setFlash }) {
  // editing: null(닫힘) 또는 { id(새 항목이면 null), label, message }
  const [editing, setEditing] = useState(null)

  const sorted = byOrder(buttons)
  const enabled = sorted.filter((b) => b.enabled)
  const full = buttons.length >= MAX_BUTTONS
  const original = editing?.id ? buttons.find((b) => b.id === editing.id) : null
  const changed = !original || original.label !== editing.label || original.message !== editing.message
  const valid = editing && editing.label.trim() && editing.message.trim()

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

  const replace = (item) => setButtons((list) => list.map((b) => (b.id === item.id ? item : b)))

  const save = () =>
    run(async () => {
      const values = { label: editing.label.trim(), message: editing.message.trim() }
      if (editing.id) {
        const item = await updateItem('buttons', editing.id, values)
        replace(item)
        setFlash(`'${item.label}' 버튼을 수정했습니다.`)
      } else {
        const item = await createItem('buttons', values)
        setButtons((list) => [...list, item])
        setFlash(`'${item.label}' 버튼을 추가했습니다.`)
      }
    })

  const remove = () => {
    if (!window.confirm(`'${original.label}' 버튼을 삭제할까요?`)) return
    run(async () => {
      await deleteItem('buttons', original.id)
      setButtons((list) => list.filter((b) => b.id !== original.id))
      setFlash(`'${original.label}' 버튼을 삭제했습니다.`)
    })
  }

  const toggle = async (b, on) => {
    try {
      replace(await updateItem('buttons', b.id, { enabled: on }))
      setFlash(`'${b.label}' 버튼을 ${on ? '켰' : '껐'}습니다.`)
    } catch (err) {
      setFlash(err.message)
    }
  }

  // 화면을 먼저 옮기고 서버에 저장합니다. 실패하면 되돌립니다.
  const reorder = async (id, dir) => {
    const before = buttons
    const next = move(buttons, id, dir)
    setButtons(next)
    try {
      setButtons(await reorderButtons(byOrder(next).map((b) => b.id)))
    } catch (err) {
      setButtons(before)
      setFlash(err.message)
    }
  }

  return (
    <section className="admin-panel">
      <div className="admin-panel__head">
        <h2>빠른 버튼</h2>
        <button
          type="button"
          className="admin-btn admin-btn--primary"
          disabled={full}
          title={full ? `버튼은 최대 ${MAX_BUTTONS}개까지 만들 수 있습니다.` : undefined}
          onClick={() => open({ id: null, label: '', message: '' })}
        >
          + 버튼 추가 ({buttons.length}/{MAX_BUTTONS})
        </button>
      </div>

      <p className="chatbot-note">
        미리보기 · 챗봇 첫 화면에 이렇게 보입니다. 맨 앞 &lsquo;맞춤 상품 추천&rsquo;은 늘 보이고, 켜진 버튼이 없으면 기본
        버튼이 나옵니다.
      </p>
      <div className="chatbot-preview">
        <span className="chatbot-chip">맞춤 상품 추천</span>
        {enabled.length === 0 ? (
          <span className="admin-table__sub">켜진 버튼이 없어 기본 버튼을 보여줍니다.</span>
        ) : (
          enabled.map((b) => (
            <span key={b.id} className="chatbot-chip" title={b.message}>
              {b.label}
            </span>
          ))
        )}
      </div>

      {sorted.length === 0 ? (
        <Empty>등록된 버튼이 없습니다.</Empty>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th className="admin-table__num">순서</th>
                <th>노출</th>
                <th>버튼 이름</th>
                <th>보내는 메시지</th>
                <th>순서 변경</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {sorted.map((b, i) => (
                <tr key={b.id}>
                  <td className="admin-table__num">{b.order}</td>
                  <td>
                    <Switch
                      checked={b.enabled}
                      label={`${b.label} 노출`}
                      onChange={(on) => toggle(b, on)}
                    />
                  </td>
                  <td>
                    <strong>{b.label}</strong>
                  </td>
                  <td>{b.message}</td>
                  <td>
                    <span className="chatbot-arrows">
                      <button
                        type="button"
                        className="admin-btn"
                        disabled={i === 0}
                        aria-label={`${b.label} 위로`}
                        onClick={() => reorder(b.id, -1)}
                      >
                        ▲
                      </button>
                      <button
                        type="button"
                        className="admin-btn"
                        disabled={i === sorted.length - 1}
                        aria-label={`${b.label} 아래로`}
                        onClick={() => reorder(b.id, 1)}
                      >
                        ▼
                      </button>
                    </span>
                  </td>
                  <td className="admin-table__actions">
                    <button type="button" className="admin-btn" onClick={() => open({ ...b })}>
                      수정
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Drawer
        open={Boolean(editing)}
        title={editing?.id ? '빠른 버튼 수정' : '빠른 버튼 추가'}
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
                {saving ? <Spinner size={16} label="저장 중" /> : '저장'}
              </button>
            </>
          )
        }
      >
        {editing && (
          <>
            <label className="admin-field">
              <span>버튼 이름</span>
              <input
                className="admin-input"
                maxLength={10}
                value={editing.label}
                onChange={(e) => setEditing({ ...editing, label: e.target.value })}
                placeholder="예: 배송 조회"
              />
              <small>최대 10자</small>
            </label>
            <label className="admin-field">
              <span>누르면 보내는 메시지</span>
              <input
                className="admin-input"
                value={editing.message}
                onChange={(e) => setEditing({ ...editing, message: e.target.value })}
                placeholder="예: 내 주문 배송 조회해줘"
              />
              <small>고객이 직접 입력한 것처럼 챗봇에 전달됩니다.</small>
            </label>
          </>
        )}
      </Drawer>
    </section>
  )
}
