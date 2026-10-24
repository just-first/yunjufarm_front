'use client'

import { useState } from 'react'
import { matches } from '../_ui/format.js'
import {
  Badge,
  DetailList,
  Drawer,
  Empty,
  Flash,
  MockNotice,
  PageHead,
  SearchInput,
  StatRow,
  StatusBadge,
  Tabs,
  Toolbar,
} from '../_ui/ui.jsx'

const TABS = [
  ['site', '사이트 문의'],
  ['seller-late', '판매자 미답변'],
  ['seller', '판매자 문의 전체'],
  ['all', '전체'],
]

const STATUS_FILTERS = [
  ['all', '전체 상태'],
  ['waiting', '답변 대기'],
  ['answered', '답변 완료'],
]

export default function InquiriesManager({ initialInquiries, initialScope, now, replyLimitHours }) {
  const [inquiries, setInquiries] = useState(initialInquiries)
  const [scope, setScope] = useState(TABS.some(([v]) => v === initialScope) ? initialScope : 'site')
  const [status, setStatus] = useState('all')
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState(null)
  const [answer, setAnswer] = useState('')
  const [flash, setFlash] = useState('')

  // 기준 시각(목데이터: 10월 24일 정오)부터 몇 시간 지났는지
  const hoursSince = (at) => Math.floor((new Date(now) - new Date(at.replace(' ', 'T'))) / 36e5)
  const isLate = (q) => q.scope === 'seller' && q.status === 'waiting' && hoursSince(q.createdAt) > replyLimitHours

  const inScope = (q, s) => {
    if (s === 'site') return q.scope === 'site'
    if (s === 'seller-late') return isLate(q)
    if (s === 'seller') return q.scope === 'seller'
    return true
  }

  const open = inquiries.find((q) => q.id === openId)
  const visible = inquiries
    .filter((q) => inScope(q, scope))
    .filter((q) => status === 'all' || q.status === status)
    .filter((q) => matches(q, query, ['title', 'body', 'memberName', 'sellerName']))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  const close = () => {
    setOpenId(null)
    setAnswer('')
  }

  const submitAnswer = (q) => {
    const patch = {
      status: 'answered',
      answer: answer.trim(),
      answeredAt: now.replace('T', ' ').slice(0, 16),
      answeredBy: q.scope === 'seller' ? '관리자 (판매자 대신)' : '관리자',
    }
    setInquiries((list) => list.map((item) => (item.id === q.id ? { ...item, ...patch } : item)))
    setFlash(`"${q.title}" 문의에 답변을 등록했습니다.`)
    close()
  }

  const siteWaiting = inquiries.filter((q) => q.scope === 'site' && q.status === 'waiting').length
  const lateCount = inquiries.filter(isLate).length

  return (
    <>
      <PageHead
        title="문의 관리"
        desc="사이트 전반 1:1 문의에 답변하고, 판매자가 답하지 않은 상품 문의를 챙깁니다."
      />
      <MockNotice />

      <StatRow
        stats={[
          { label: '사이트 문의 답변 대기', value: `${siteWaiting}건`, tone: siteWaiting ? 'orange' : undefined },
          {
            label: '판매자 미답변',
            value: `${lateCount}건`,
            hint: `${replyLimitHours}시간 넘게 답변 없음`,
            tone: lateCount ? 'red' : undefined,
          },
          {
            label: '판매자 문의 답변 대기',
            value: `${inquiries.filter((q) => q.scope === 'seller' && q.status === 'waiting').length}건`,
          },
          { label: '전체 문의', value: `${inquiries.length}건` },
        ]}
      />

      <Flash message={flash} />

      <section className="admin-panel">
        <Toolbar>
          <Tabs
            value={scope}
            onChange={setScope}
            tabs={TABS.map(([value, label]) => ({
              value,
              label,
              count: inquiries.filter((q) => inScope(q, value)).length,
            }))}
          />
          <div className="admin-inline-form">
            <select
              className="admin-select"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              aria-label="답변 상태"
            >
              {STATUS_FILTERS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <SearchInput value={query} onChange={setQuery} placeholder="제목·내용·작성자·판매자 검색" />
          </div>
        </Toolbar>

        {visible.length === 0 ? (
          <Empty />
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>분류</th>
                  <th>문의</th>
                  <th>작성자</th>
                  <th>판매자</th>
                  <th>작성일</th>
                  <th>상태</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((q) => (
                  <tr key={q.id} className="is-clickable" onClick={() => setOpenId(q.id)}>
                    <td>{q.category}</td>
                    <td className="admin-table__wrap-cell">
                      <strong>{q.title}</strong>
                      <span className="admin-table__sub">{q.body}</span>
                    </td>
                    <td>{q.memberName}</td>
                    <td>{q.sellerName ?? <span className="admin-table__sub">사이트</span>}</td>
                    <td>
                      {q.createdAt}
                      {isLate(q) && <span className="admin-table__sub">{hoursSince(q.createdAt)}시간 경과</span>}
                    </td>
                    <td>
                      {isLate(q) ? <Badge tone="red">답변 지연</Badge> : <StatusBadge kind="inquiry" value={q.status} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Drawer
        open={Boolean(open)}
        title={open?.title}
        onClose={close}
        footer={
          open?.status === 'waiting' && (
            <InquiryActions inquiry={open} answer={answer} onAnswer={submitAnswer} onNotify={setFlash} />
          )
        }
      >
        {open && (
          <>
            <div className="admin-btn-group">
              <StatusBadge kind="inquiry" value={open.status} />
              {isLate(open) && <Badge tone="red">{hoursSince(open.createdAt)}시간 경과</Badge>}
            </div>
            <div className="admin-quote">{open.body}</div>
            <DetailList
              rows={[
                ['분류', open.category],
                ['작성자', open.memberName],
                ['받는 곳', open.scope === 'site' ? '사이트 (관리자 답변)' : `${open.sellerName} (판매자 답변)`],
                ['작성일', open.createdAt],
              ]}
            />

            {open.status === 'answered' ? (
              <>
                <h3>답변</h3>
                <div className="admin-quote">{open.answer}</div>
                <DetailList
                  rows={[
                    ['답변일', open.answeredAt],
                    ['답변자', open.answeredBy ?? (open.scope === 'seller' ? open.sellerName : '관리자')],
                  ]}
                />
              </>
            ) : (
              <>
                {open.scope === 'seller' && (
                  <p className="admin-panel__note">
                    판매자가 답변해야 하는 문의입니다. 답변 요청 알림을 보내거나, 급한 경우 관리자가 대신 답변할 수
                    있습니다.
                  </p>
                )}
                <label className="admin-field">
                  <span>{open.scope === 'seller' ? '관리자 대신 답변' : '답변'}</span>
                  <textarea
                    className="admin-input"
                    value={answer}
                    onChange={(e) => setAnswer(e.target.value)}
                    placeholder="고객에게 보낼 답변을 입력하세요."
                  />
                </label>
              </>
            )}
          </>
        )}
      </Drawer>
    </>
  )
}

function InquiryActions({ inquiry, answer, onAnswer, onNotify }) {
  const needAnswer = !answer.trim()
  const submit = (
    <button
      type="button"
      className="admin-btn admin-btn--primary"
      disabled={needAnswer}
      title={needAnswer ? '답변 내용을 입력하세요.' : undefined}
      onClick={() => onAnswer(inquiry)}
    >
      {inquiry.scope === 'seller' ? '관리자가 대신 답변' : '답변 등록'}
    </button>
  )

  if (inquiry.scope === 'site') return submit
  return (
    <>
      <button
        type="button"
        className="admin-btn"
        onClick={() => onNotify(`${inquiry.sellerName}에 답변 요청 알림을 보냈습니다. (목데이터: 실제 발송 안 됨)`)}
      >
        판매자에게 답변 요청 알림
      </button>
      {submit}
    </>
  )
}
