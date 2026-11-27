'use client'

import { useState } from 'react'
import { matches } from '../_ui/format.js'
import { Badge, Drawer, Empty, SearchInput, Switch, Toolbar } from '../_ui/ui.jsx'
import { send } from './api.js'
import EditorFooter, { DrawerError } from './EditorFooter.jsx'
import { Spinner } from '@/components/Progress.jsx'

const EMPTY = { id: null, title: '', pinned: false, body: '' }

// 쇼핑몰 공지 목록과 같은 순서: 고정 공지 먼저, 그다음 최신순
const sortNotices = (list) =>
  [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt))

export default function NoticesTab({ notices, setNotices, act, busy, error }) {
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState(null)

  const visible = sortNotices(notices).filter((n) => matches(n, query, ['title']))
  const original = editing?.id ? notices.find((n) => n.id === editing.id) : null
  const changed =
    !original || original.title !== editing.title || original.pinned !== editing.pinned || original.body !== editing.body
  const valid = editing && editing.title.trim() && editing.body.trim()

  const replace = (item) => setNotices((list) => list.map((n) => (n.id === item.id ? item : n)))

  const save = async () => {
    const body = { title: editing.title.trim(), pinned: editing.pinned, body: editing.body.trim() }
    const ok = await act(async () => {
      if (editing.id) {
        const { item } = await send(`notices/${editing.id}`, 'PATCH', { action: 'edit', ...body })
        replace(item)
        return `'${item.title}' 공지를 수정했습니다.`
      }
      const { item } = await send('notices', 'POST', body)
      setNotices((list) => [...list, item])
      return `'${item.title}' 공지를 등록했습니다.`
    })
    if (ok) setEditing(null)
  }

  const remove = async () => {
    if (!window.confirm(`'${original.title}' 공지를 삭제할까요?`)) return
    const ok = await act(async () => {
      await send(`notices/${original.id}`, 'DELETE')
      setNotices((list) => list.filter((n) => n.id !== original.id))
      return `'${original.title}' 공지를 삭제했습니다.`
    })
    if (ok) setEditing(null)
  }

  const toggle = (n, on) =>
    act(async () => {
      replace((await send(`notices/${n.id}`, 'PATCH', { action: 'toggle', on })).item)
      return `'${n.title}' 공지를 ${on ? '노출로' : '숨김으로'} 바꿨습니다.`
    })

  return (
    <section className="admin-panel">
      <Toolbar>
        <SearchInput value={query} onChange={setQuery} placeholder="공지 제목 검색" />
        <button type="button" className="admin-btn admin-btn--primary" onClick={() => setEditing({ ...EMPTY })}>
          + 공지 작성
        </button>
      </Toolbar>

      {visible.length === 0 ? (
        <Empty />
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>제목</th>
                <th>작성일</th>
                <th>노출</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((n) => (
                <tr key={n.id} className="is-clickable" onClick={() => setEditing({ ...n })}>
                  <td>
                    {n.pinned && <Badge tone="blue">고정</Badge>} <strong>{n.title}</strong>
                  </td>
                  <td>{n.createdAt}</td>
                  {/* 스위치를 눌러도 편집 패널이 열리지 않게 합니다. */}
                  <td onClick={(e) => e.stopPropagation()}>
                    <Switch checked={n.visible} label={`${n.title} 노출`} onChange={(on) => !busy && toggle(n, on)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Drawer
        open={Boolean(editing)}
        title={editing?.id ? '공지 수정' : '공지 작성'}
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
              <span>제목</span>
              <input
                className="admin-input"
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
              />
            </label>
            <label className="content-inline">
              <input
                type="checkbox"
                checked={editing.pinned}
                onChange={(e) => setEditing({ ...editing, pinned: e.target.checked })}
              />
              목록 맨 위에 고정
            </label>
            <label className="admin-field">
              <span>본문</span>
              <textarea
                className="admin-input"
                rows={10}
                value={editing.body}
                onChange={(e) => setEditing({ ...editing, body: e.target.value })}
                placeholder="공지 내용을 입력하세요."
              />
              {!editing.id && <small>등록 즉시 공개 · 숨기기는 목록에서 노출 끄기</small>}
            </label>
            <DrawerError message={error} />
          </>
        )}
      </Drawer>
    </section>
  )
}
