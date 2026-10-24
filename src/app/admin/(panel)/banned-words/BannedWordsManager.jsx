'use client'

import { useState } from 'react'
import { matches, num } from '../_ui/format.js'
import { Badge, Empty, Flash, MockNotice, PageHead, SearchInput, Tabs, Toolbar } from '../_ui/ui.jsx'

const CATEGORIES = ['효능 표현', '과장 광고', '인증 표현', '기타']

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export default function BannedWordsManager({ initialWords, today }) {
  const [words, setWords] = useState(initialWords)
  const [category, setCategory] = useState('all')
  const [query, setQuery] = useState('')
  const [flash, setFlash] = useState('')
  const [draft, setDraft] = useState({ word: '', category: CATEGORIES[0], reason: '' })
  const [error, setError] = useState('')
  const [sample, setSample] = useState('')

  const visible = words
    .filter((w) => category === 'all' || w.category === category)
    .filter((w) => matches(w, query, ['word', 'reason']))

  const add = () => {
    const word = draft.word.trim()
    if (!word) return setError('금지어를 입력하세요.')
    if (words.some((w) => w.word.toLowerCase() === word.toLowerCase())) {
      return setError(`"${word}"은(는) 이미 등록된 금지어입니다.`)
    }
    setWords((list) => [
      { id: `w-${Date.now()}`, word, category: draft.category, reason: draft.reason.trim() || null, addedAt: today, hits: 0 },
      ...list,
    ])
    setDraft({ ...draft, word: '', reason: '' })
    setError('')
    setFlash(`"${word}"을(를) 금지어로 추가했습니다.`)
  }

  const remove = (w) => {
    if (!window.confirm(`"${w.word}"을(를) 금지어에서 삭제할까요?`)) return
    setWords((list) => list.filter((item) => item.id !== w.id))
    setFlash(`"${w.word}"을(를) 금지어에서 삭제했습니다.`)
  }

  // 문구 검사: 긴 단어부터 맞춰야 "면역력 강화"가 다른 짧은 단어에 먼저 잘리지 않습니다.
  const sorted = [...words].sort((a, b) => b.word.length - a.word.length)
  const pattern = sorted.length ? new RegExp(`(${sorted.map((w) => escapeRegExp(w.word)).join('|')})`, 'gi') : null
  const parts = sample && pattern ? sample.split(pattern) : []
  const found = words
    .map((w) => ({ ...w, count: parts.filter((p, i) => i % 2 === 1 && p.toLowerCase() === w.word.toLowerCase()).length }))
    .filter((w) => w.count > 0)

  return (
    <>
      <PageHead
        title="금지어 사전"
        desc="상품 등록·리뷰·챗봇 답변에 이 단어가 들어가면 자동으로 막습니다. 효능 표현처럼 법적으로 문제 되는 문구를 관리하세요."
      />
      <MockNotice />
      <Flash message={flash} />

      <section className="admin-panel">
        <h2>금지어 추가</h2>
        {/* 입력칸에 size={1}을 주는 이유: 기본 너비 때문에 모바일에서 패널 밖으로 넘치지 않게 */}
        <div className="admin-inline-form">
          <input
            className="admin-input"
            value={draft.word}
            onChange={(e) => {
              setDraft({ ...draft, word: e.target.value })
              setError('')
            }}
            onKeyDown={(e) => e.key === 'Enter' && add()}
            placeholder="금지어 (예: 혈압)"
            size={1}
            aria-label="금지어"
          />
          <select
            className="admin-select"
            value={draft.category}
            onChange={(e) => setDraft({ ...draft, category: e.target.value })}
            aria-label="분류"
          >
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <input
            className="admin-input"
            value={draft.reason}
            onChange={(e) => setDraft({ ...draft, reason: e.target.value })}
            onKeyDown={(e) => e.key === 'Enter' && add()}
            placeholder="사유 (예: 질병 치료 효능 오인)"
            size={1}
            aria-label="사유"
          />
          <button type="button" className="admin-btn admin-btn--primary" disabled={!draft.word.trim()} onClick={add}>
            추가
          </button>
        </div>
        {error && (
          <p className="admin-panel__note" role="alert">
            <Badge tone="red">{error}</Badge>
          </p>
        )}
      </section>

      <section className="admin-panel">
        <Toolbar>
          <Tabs
            value={category}
            onChange={setCategory}
            tabs={[
              { value: 'all', label: '전체', count: words.length },
              ...CATEGORIES.map((c) => ({ value: c, label: c, count: words.filter((w) => w.category === c).length })),
            ]}
          />
          <SearchInput value={query} onChange={setQuery} placeholder="금지어·사유 검색" />
        </Toolbar>

        {visible.length === 0 ? (
          <Empty />
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>금지어</th>
                  <th>분류</th>
                  <th>사유</th>
                  <th className="admin-table__num">적발 횟수</th>
                  <th>등록일</th>
                  <th className="admin-table__actions">관리</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((w) => (
                  <tr key={w.id}>
                    <td>
                      <strong>{w.word}</strong>
                    </td>
                    <td>{w.category}</td>
                    <td className="admin-table__wrap-cell">{w.reason ?? '-'}</td>
                    <td className="admin-table__num">{num(w.hits)}회</td>
                    <td>{w.addedAt}</td>
                    <td className="admin-table__actions">
                      <button type="button" className="admin-btn admin-btn--danger" onClick={() => remove(w)}>
                        삭제
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="admin-panel">
        <h2>문구 검사</h2>
        <label className="admin-field">
          <span>검사할 문구</span>
          <textarea
            className="admin-input"
            value={sample}
            onChange={(e) => setSample(e.target.value)}
            placeholder="상품 설명이나 리뷰 문구를 붙여 넣으면 걸리는 금지어를 보여줍니다."
          />
          <small>지금 사전에 있는 금지어로 검사합니다. 위에서 추가·삭제하면 바로 반영됩니다.</small>
        </label>
        {sample.trim() && (
          <>
            <p className="admin-panel__note">
              {found.length === 0 ? (
                <Badge tone="green">걸리는 금지어가 없습니다</Badge>
              ) : (
                <span className="admin-btn-group">
                  {found.map((w) => (
                    <Badge key={w.id} tone="red">
                      {w.word} ×{w.count} · {w.category}
                    </Badge>
                  ))}
                </span>
              )}
            </p>
            {found.length > 0 && (
              <p className="admin-quote admin-panel__note">
                {parts.map((p, i) => (i % 2 === 1 ? <mark key={i}>{p}</mark> : p))}
              </p>
            )}
          </>
        )}
      </section>
    </>
  )
}
