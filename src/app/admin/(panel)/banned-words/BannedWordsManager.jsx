'use client'

import { useState } from 'react'
import { matches, num } from '../_ui/format.js'
import { Badge, Empty, Flash, PageHead, SearchInput, Tabs, Toolbar } from '../_ui/ui.jsx'

const CATEGORIES = ['효능 표현', '과장 광고', '인증 표현', '기타']

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// 서버 검사(src/lib/catalog/bannedWords.js)처럼 띄어쓰기를 무시하고 찾습니다. ('면역 력'도 잡힘)
const spaced = (word) => [...word.replace(/\s+/g, '')].map(escapeRegExp).join('\\s*')
const squash = (text) => text.replace(/\s+/g, '').toLowerCase()

async function call(url, method, body) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    ...(body && { body: JSON.stringify(body) }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? `저장하지 못했습니다. (${res.status})`)
  return data
}

export default function BannedWordsManager({ initialWords, builtIn, dbError }) {
  const [words, setWords] = useState(initialWords)
  const [category, setCategory] = useState('all')
  const [query, setQuery] = useState('')
  const [flash, setFlash] = useState('')
  const [draft, setDraft] = useState({ word: '', category: CATEGORIES[0], reason: '' })
  const [error, setError] = useState('')
  const [sample, setSample] = useState('')
  const [saving, setSaving] = useState(false)

  const visible = words
    .filter((w) => category === 'all' || w.category === category)
    .filter((w) => matches(w, query, ['word', 'reason']))

  const add = async () => {
    const word = draft.word.trim()
    if (!word || saving) return setError(word ? '' : '금지어를 입력하세요.')
    if (words.some((w) => w.word.toLowerCase() === word.toLowerCase())) {
      return setError(`"${word}"은(는) 이미 등록된 금지어입니다.`)
    }
    setSaving(true)
    try {
      const { item } = await call('/api/admin/banned-words', 'POST', { ...draft, word })
      setWords((list) => [item, ...list])
      setDraft({ ...draft, word: '', reason: '' })
      setError('')
      setFlash(`"${word}"을(를) 금지어로 추가했습니다.`)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const remove = async (w) => {
    if (!window.confirm(`"${w.word}"을(를) 금지어에서 삭제할까요?`)) return
    try {
      await call(`/api/admin/banned-words/${w.id}`, 'DELETE')
      setWords((list) => list.filter((item) => item.id !== w.id))
      setFlash(`"${w.word}"을(를) 금지어에서 삭제했습니다.`)
    } catch (err) {
      setFlash(err.message)
    }
  }

  // 문구 검사: 사전 + 기본 목록으로 찾습니다. 긴 단어부터 맞춰야 "면역력 강화"가 짧은 단어에 먼저 잘리지 않습니다.
  const checkList = [
    ...words,
    ...builtIn.defaults
      .filter((d) => !words.some((w) => squash(w.word) === squash(d)))
      .map((d) => ({ id: `default:${d}`, word: d, category: '기본 목록' })),
    ...builtIn.certWords.map((d) => ({ id: `cert:${d}`, word: d, category: '인증 필요' })),
  ]
  const sorted = [...checkList].sort((a, b) => squash(b.word).length - squash(a.word).length)
  const pattern = sorted.length ? new RegExp(`(${sorted.map((w) => spaced(w.word)).join('|')})`, 'gi') : null
  const parts = sample && pattern ? sample.split(pattern) : []
  const found = checkList
    .map((w) => ({ ...w, count: parts.filter((p, i) => i % 2 === 1 && squash(p) === squash(w.word)).length }))
    .filter((w) => w.count > 0)

  return (
    <>
      <PageHead
        title="금지어 사전"
        desc="생산자 상품 소개·AI 상품 문구·레시피·생산자 소개에 이 단어가 들어가면 저장을 막습니다. 효능 표현처럼 법적으로 문제 되는 문구를 관리하세요."
      />
      {dbError && (
        <p className="admin-mock" role="alert">
          <strong>금지어 사전을 불러오지 못했습니다.</strong> {dbError}
        </p>
      )}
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
          <button type="button" className="admin-btn admin-btn--primary" disabled={!draft.word.trim() || saving} onClick={add}>
            {saving ? '추가 중…' : '추가'}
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
        <h2>기본 목록</h2>
        <p className="admin-panel__note">
          사전과 상관없이 늘 검사하는 단어입니다. 바꾸려면 개발자에게 요청하세요. (src/lib/catalog/bannedWords.js)
        </p>
        <p className="admin-panel__note">
          <span className="admin-btn-group">
            {builtIn.defaults.map((w) => (
              <Badge key={w}>{w}</Badge>
            ))}
          </span>
        </p>
        <p className="admin-panel__note">
          인증서가 있어야 쓸 수 있는 표현:{' '}
          <span className="admin-btn-group">
            {builtIn.certWords.map((w) => (
              <Badge key={w} tone="orange">
                {w}
              </Badge>
            ))}
          </span>
        </p>
      </section>

      <section className="admin-panel">
        <h2>문구 검사</h2>
        <label className="admin-field">
          <span>검사할 문구</span>
          <textarea
            className="admin-input"
            value={sample}
            onChange={(e) => setSample(e.target.value)}
            placeholder="상품 설명이나 구매 후기 문구를 붙여 넣으면 걸리는 금지어를 보여줍니다."
          />
          <small>사전 금지어와 기본 목록으로 검사합니다. 인증 표현은 인증서를 등록한 상품이면 허용됩니다.</small>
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
