'use client'

import { useState } from 'react'
import { matches } from '../_ui/format.js'
import { DetailList, Drawer, Empty, SearchInput, StatusBadge, Tabs, Toolbar } from '../_ui/ui.jsx'
import { newId } from './reorder.js'

const FILTERS = [
  ['all', '전체'],
  ['failed', '답변 실패'],
  ['unhelpful', '도움 안 됨'],
]

const SOURCE = { cache: '캐시', knowledge: '지식', ai: 'AI' }

export default function LogsTab({ logs, cached, setCached, setFlash }) {
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState(null)
  const [draft, setDraft] = useState('')

  const open = logs.find((l) => l.id === openId)
  const visible = logs
    .filter((l) => filter === 'all' || l.result === filter)
    .filter((l) => matches(l, query, ['question', 'answer']))
  // 같은 질문이 이미 캐시에 있으면 중복 등록하지 않습니다. (수정은 캐시 답변 탭에서)
  const alreadyCached = open && cached.some((c) => c.question.trim() === open.question.trim())

  const openLog = (log) => {
    setOpenId(log.id)
    setDraft(log.answer)
  }

  const register = () => {
    setCached((list) => [
      { id: newId('ca'), question: open.question, answer: draft.trim(), hits: 0, updatedAt: '2026-10-24' },
      ...list,
    ])
    setFlash(`'${open.question}' 질문을 캐시 답변으로 등록했습니다.`)
    setOpenId(null)
  }

  return (
    <section className="admin-panel">
      <Toolbar>
        <Tabs
          label="대화 결과 필터"
          value={filter}
          onChange={setFilter}
          tabs={FILTERS.map(([value, label]) => ({
            value,
            label,
            count: value === 'all' ? logs.length : logs.filter((l) => l.result === value).length,
          }))}
        />
        <SearchInput value={query} onChange={setQuery} placeholder="질문·답변 검색" />
      </Toolbar>

      {visible.length === 0 ? (
        <Empty />
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>시각</th>
                <th>질문</th>
                <th>답변 미리보기</th>
                <th>결과</th>
                <th>출처</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((l) => (
                <tr key={l.id} className="is-clickable" onClick={() => openLog(l)}>
                  <td>{l.at}</td>
                  <td>
                    <strong>{l.question}</strong>
                  </td>
                  <td className="admin-table__wrap-cell chatbot-wrap">
                    {l.answer.length > 40 ? `${l.answer.slice(0, 40)}…` : l.answer}
                  </td>
                  <td>
                    <StatusBadge kind="chat" value={l.result} />
                  </td>
                  <td>{SOURCE[l.source] ?? l.source}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Drawer
        open={Boolean(open)}
        title="대화 상세"
        onClose={() => setOpenId(null)}
        footer={
          open && (
            <button
              type="button"
              className="admin-btn admin-btn--primary"
              disabled={!draft.trim() || alreadyCached}
              title={alreadyCached ? '이미 캐시에 있는 질문입니다.' : !draft.trim() ? '답변을 입력하세요.' : undefined}
              onClick={register}
            >
              캐시 답변으로 등록
            </button>
          )
        }
      >
        {open && (
          <>
            <DetailList
              rows={[
                ['시각', open.at],
                ['결과', <StatusBadge key="r" kind="chat" value={open.result} />],
                ['출처', SOURCE[open.source] ?? open.source],
              ]}
            />
            <h3>질문</h3>
            <p className="admin-quote">{open.question}</p>
            <h3>챗봇 답변</h3>
            <p className="admin-quote">{open.answer}</p>
            {alreadyCached ? (
              <p className="admin-panel__note">이 질문은 이미 캐시 답변에 있습니다. 수정은 캐시 답변 탭에서 하세요.</p>
            ) : (
              <label className="admin-field">
                <span>캐시에 등록할 답변</span>
                <textarea className="admin-input" value={draft} onChange={(e) => setDraft(e.target.value)} />
                <small>같은 질문이 다시 들어오면 AI를 부르지 않고 이 답변을 바로 보여줍니다.</small>
              </label>
            )}
          </>
        )}
      </Drawer>
    </section>
  )
}
