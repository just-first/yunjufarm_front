'use client'

import { useState } from 'react'
import { matches } from '../_ui/format.js'
import { DetailList, Drawer, Empty, SearchInput, StatusBadge, Tabs, Toolbar } from '../_ui/ui.jsx'
import { answerLog } from './api.js'
import { Spinner } from '@/components/Progress.jsx'

// 답변 필요 = 답을 못 했거나 도움이 안 된 상담 중 아직 관리자가 답변을 달지 않은 것.
// 여기서 답변을 달면 같은 질문엔 그 답이 바로 나가고, 비슷한 질문엔 상추봇이 그 답을 근거로 씁니다.
const FILTERS = [
  ['pending', '답변 필요'],
  ['all', '전체'],
  ['failed', '답변 실패'],
  ['unhelpful', '도움 안 됨'],
]

const SOURCE = { cache: '캐시', knowledge: '지식', ai: 'AI' }

export default function LogsTab({ logs, cached, setCached, setFlash }) {
  const [filter, setFilter] = useState('pending')
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState(null)
  const [draft, setDraft] = useState('')
  const [question, setQuestion] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const answered = (l) => l.answered || cached.some((c) => c.sourceMessageId === l.id)
  const needsAnswer = (l) => (l.result === 'failed' || l.result === 'unhelpful') && !answered(l)
  const inFilter = (l) => (filter === 'pending' ? needsAnswer(l) : filter === 'all' || l.result === filter)

  const open = logs.find((l) => l.id === openId)
  const visible = logs.filter(inFilter).filter((l) => matches(l, query, ['question', 'answer']))
  // 같은 질문이 이미 캐시에 있으면 중복 등록하지 않습니다. (수정은 캐시 답변 탭에서)
  const alreadyCached = open && (answered(open) || cached.some((c) => c.question.trim() === open.question.trim()))

  const openLog = (log) => {
    setOpenId(log.id)
    setQuestion(log.question)
    // 못 한 답변을 다듬어 쓸 일은 없으니, 실패·도움 안 됨이면 빈 칸에서 새로 씁니다.
    setDraft(log.result === 'ok' ? log.answer : '')
    setError('')
  }

  const register = async () => {
    setSaving(true)
    setError('')
    try {
      const item = await answerLog(open.id, { question: question.trim(), answer: draft.trim() })
      setCached((list) => [item, ...list])
      setFlash(`'${item.question}' 질문에 답변을 등록했습니다. 다음 문의부터 상추봇이 이 답변으로 안내합니다.`)
      setOpenId(null)
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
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
            count: value === 'all' ? logs.length : logs.filter(value === 'pending' ? needsAnswer : (l) => l.result === value).length,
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
              disabled={!draft.trim() || !question.trim() || alreadyCached || saving}
              title={alreadyCached ? '이미 캐시에 있는 질문입니다.' : !draft.trim() ? '답변을 입력하세요.' : undefined}
              onClick={register}
            >
              {saving ? <Spinner size={16} label="저장 중" /> : '답변 등록'}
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
              <>
                <label className="admin-field">
                  <span>등록할 질문</span>
                  <input className="admin-input" value={question} onChange={(e) => setQuestion(e.target.value)} />
                  <small>오타만 고치기</small>
                </label>
                <label className="admin-field">
                  <span>답변</span>
                  <textarea className="admin-input" value={draft} onChange={(e) => setDraft(e.target.value)} />
                  <small>
                    고객에게 그대로 보여 줄 문장으로 적어 주세요. 같은 질문은 AI 없이 이 답변이 바로 나가고, 표현이
                    다른 비슷한 질문엔 상추봇이 이 내용을 근거로 답합니다.
                  </small>
                </label>
                {error && (
                  <p className="admin-panel__note" role="alert">
                    {error}
                  </p>
                )}
              </>
            )}
          </>
        )}
      </Drawer>
    </section>
  )
}
