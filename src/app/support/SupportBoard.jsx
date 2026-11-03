'use client'

import { useEffect, useState } from 'react'
import { company } from '@/data/company.js'
import { useAuth } from '@/components/auth.js'
import { MailIcon, PhoneIcon } from '@/components/Icons.jsx'
import { MAX_BODY_LENGTH, MAX_TITLE_LENGTH, SITE_CATEGORIES } from '@/lib/shop/inquiryOptions.js'

// 고객센터 게시판. 공지·FAQ는 고정 글이고, 1:1 문의는 회원이 남기면 관리자가 답합니다.
// 1:1 문의는 남이 볼 수 없고, 로그인한 회원에게 자기 문의만 보입니다. (/api/inquiries, 관리자 → 문의 관리)

const NOTICES = [
  {
    id: 'n3',
    num: 3,
    category: '공지',
    title: '윤주 새 홈페이지 오픈 안내',
    author: '윤주',
    date: '2026-10-01',
    content: '윤주 홈페이지가 새롭게 단장했습니다. 상품 소개와 상추봇 상담, 고객센터 게시판을 이용해보세요.',
    pinned: true,
  },
  {
    id: 'n2',
    num: 2,
    category: 'FAQ',
    title: '주문 후 배송까지 얼마나 걸리나요?',
    author: '윤주',
    date: '2026-09-20',
    content:
      '산지에서 수확·선별 후 바로 발송하며, 보통 결제 완료 후 2~3일 이내 받아보실 수 있습니다. 명절 등 물량이 많은 시기에는 다소 지연될 수 있습니다.',
  },
  {
    id: 'n1',
    num: 1,
    category: 'FAQ',
    title: '받은 상품에 문제가 있어요.',
    author: '윤주',
    date: '2026-09-15',
    content:
      '상품 수령 후 24시간 이내에 사진과 함께 1:1 문의를 남겨주시거나 고객센터로 전화 주시면 확인 후 교환·환불을 도와드립니다.',
  },
]

const CATEGORIES = ['전체', '공지', 'FAQ', '1:1 문의']
const QNA = '1:1 문의'
const EMPTY_FORM = { category: SITE_CATEGORIES[0], title: '', content: '' }

const toDate = (iso) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })

// 내 1:1 문의 → 게시판 줄
const toPost = (q) => ({
  id: q.id,
  num: q.status === 'answered' ? '답변' : '대기',
  category: QNA,
  title: `[${q.category}] ${q.title}`,
  author: '나',
  date: toDate(q.createdAt),
  content: q.body,
  answers: q.answers,
  waiting: q.status === 'waiting',
})

export default function SupportBoard() {
  const { user, authReady, openModal } = useAuth()
  const [mine, setMine] = useState([])
  const [category, setCategory] = useState('전체')
  const [openId, setOpenId] = useState(null)
  const [writing, setWriting] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  // 주소 끝이 #qna면 1:1 문의 탭을 엽니다. (마이페이지 → 문의에서 넘어올 때)
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    if (window.location.hash === '#qna') setCategory(QNA)
  }, [])

  const userId = user?.id ?? null
  const loadMine = () =>
    fetch('/api/inquiries?mine=1')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error())))
      .then((data) => setMine(data.items.filter((q) => q.scope === 'site').map(toPost)))
      .catch(() => setMine([]))

  useEffect(() => {
    if (!authReady) return
    if (userId) loadMine()
    // oxlint-disable-next-line react/set-state-in-effect
    else setMine([])
  }, [authReady, userId])

  const list = [...mine, ...NOTICES]
    .filter((p) => category === '전체' || p.category === category)
    .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0))

  const toggleWriting = () => {
    if (!user) {
      openModal('login')
      return
    }
    setWriting((v) => !v)
    setError('')
  }

  const submit = async (e) => {
    e.preventDefault()
    setSending(true)
    setError('')
    try {
      const res = await fetch('/api/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'site', category: form.category, title: form.title, body: form.content }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? '문의를 남기지 못했어요.')
      await loadMine()
      setForm(EMPTY_FORM)
      setWriting(false)
      setCategory(QNA)
      setOpenId(data.id)
    } catch (err) {
      setError(err.message)
    } finally {
      setSending(false)
    }
  }

  return (
    <>
      <section className="section">
        <div className="container">
          <div className="board-toolbar">
            <div className="chips" role="tablist">
              {CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="tab"
                  aria-selected={category === c}
                  className={`chip ${category === c ? 'is-active' : ''}`}
                  onClick={() => setCategory(c)}
                >
                  {c}
                </button>
              ))}
            </div>
            <button type="button" className="btn btn--primary" onClick={toggleWriting}>
              {writing ? '작성 취소' : '1:1 문의 작성'}
            </button>
          </div>

          {writing && (
            <form className="form board-form" onSubmit={submit}>
              <label className="field">
                <span>문의 종류</span>
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {SITE_CATEGORIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>제목</span>
                <input
                  value={form.title}
                  maxLength={MAX_TITLE_LENGTH}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="문의 제목을 입력해주세요"
                  required
                />
              </label>
              <label className="field">
                <span>내용</span>
                <textarea
                  rows={5}
                  value={form.content}
                  maxLength={MAX_BODY_LENGTH}
                  onChange={(e) => setForm({ ...form, content: e.target.value })}
                  placeholder="주문번호, 상품명 등을 함께 적어주시면 더 빠르게 안내해드릴 수 있어요."
                  required
                  minLength={5}
                />
              </label>
              {error && (
                <p className="qna__error" role="alert">
                  {error}
                </p>
              )}
              <p className="board-form__note">1:1 문의는 작성하신 분만 볼 수 있어요. 답변이 달리면 여기와 마이페이지 → 문의에서 확인할 수 있어요.</p>
              <button type="submit" className="btn btn--primary" disabled={sending}>
                {sending ? '등록 중…' : '등록하기'}
              </button>
            </form>
          )}

          {category === QNA && !user && authReady && (
            <p className="board__notice">
              1:1 문의는 로그인한 분만 남기고 볼 수 있어요.{' '}
              <button type="button" className="board__link" onClick={() => openModal('login')}>
                로그인
              </button>
            </p>
          )}

          <div className="board">
            <div className="board__head" aria-hidden="true">
              <span>번호</span>
              <span>분류</span>
              <span>제목</span>
              <span>작성자</span>
              <span>작성일</span>
            </div>
            {list.length === 0 && <p className="board__empty">등록된 글이 없습니다.</p>}
            {list.map((p) => (
              <div key={p.id} className={`board__row ${openId === p.id ? 'is-open' : ''}`}>
                <button
                  type="button"
                  className="board__summary"
                  onClick={() => setOpenId(openId === p.id ? null : p.id)}
                  aria-expanded={openId === p.id}
                >
                  <span className="board__num">{p.pinned ? '공지' : p.num}</span>
                  <span className={`badge badge--${p.category === '공지' ? 'notice' : p.category === 'FAQ' ? 'faq' : 'qna'}`}>
                    {p.category}
                  </span>
                  <span className="board__title">{p.title}</span>
                  <span className="board__author">{p.author}</span>
                  <span className="board__date">{p.date}</span>
                </button>
                {openId === p.id && (
                  <div className="board__content">
                    {p.content}
                    {p.category === QNA &&
                      (p.answers.length === 0 ? (
                        <p className="board__answer board__answer--waiting">답변을 준비하고 있어요. 조금만 기다려 주세요.</p>
                      ) : (
                        p.answers.map((a) => (
                          <div key={a.createdAt} className="board__answer">
                            <strong>
                              {a.by} 답변 · {toDate(a.createdAt)}
                            </strong>
                            {a.body}
                          </div>
                        ))
                      ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="callcenter">
            <div className="callcenter__icon">
              <PhoneIcon />
            </div>
            <div className="callcenter__text">
              <p className="callcenter__label">고객센터 전화번호</p>
              <a href={`tel:${company.phone}`} className="callcenter__phone">
                {company.phone}
              </a>
              <p className="callcenter__hours">
                {company.hours.weekday} <span>({company.hours.lunch})</span>
                <br />
                {company.hours.closed}
              </p>
              <p className="callcenter__sub">
                <MailIcon /> <a href={`mailto:${company.email}`}>{company.email}</a>
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
