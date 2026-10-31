'use client'

import { useEffect, useState } from 'react'
import { company } from '@/data/company.js'
import { useAuth } from '@/components/auth.js'
import { MailIcon, PhoneIcon } from '@/components/Icons.jsx'

const STORAGE_KEY = 'yunju-support-posts'

const SEED_POSTS = [
  {
    id: 3,
    category: '공지',
    title: '윤주 새 홈페이지 오픈 안내',
    author: '윤주',
    date: '2026-10-01',
    content: '윤주 홈페이지가 새롭게 단장했습니다. 상품 소개와 상추봇 상담, 고객센터 게시판을 이용해보세요.',
    pinned: true,
  },
  {
    id: 2,
    category: 'FAQ',
    title: '주문 후 배송까지 얼마나 걸리나요?',
    author: '윤주',
    date: '2026-09-20',
    content: '산지에서 수확·선별 후 바로 발송하며, 보통 결제 완료 후 2~3일 이내 받아보실 수 있습니다. 명절 등 물량이 많은 시기에는 다소 지연될 수 있습니다.',
  },
  {
    id: 1,
    category: 'FAQ',
    title: '받은 상품에 문제가 있어요.',
    author: '윤주',
    date: '2026-09-15',
    content: '상품 수령 후 24시간 이내에 사진과 함께 1:1 문의를 남겨주시거나 고객센터로 전화 주시면 확인 후 교환·환불을 도와드립니다.',
  },
]

const CATEGORIES = ['전체', '공지', 'FAQ', '1:1 문의']

const loadPosts = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
    return Array.isArray(saved) ? saved : SEED_POSTS
  } catch {
    return SEED_POSTS
  }
}

const savePosts = (posts) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(posts))
  } catch {
    // 저장소를 쓸 수 없으면 새로고침 전까지만 유지됩니다.
  }
}

export default function SupportBoard() {
  const { user } = useAuth()
  const [posts, setPosts] = useState(SEED_POSTS)
  const [category, setCategory] = useState('전체')
  const [openId, setOpenId] = useState(null)
  const [writing, setWriting] = useState(false)
  const [form, setForm] = useState({ title: '', content: '' })

  // 서버에서 미리 만든 목록과 어긋나지 않도록, 저장된 글은 화면이 뜬 뒤에 불러옵니다.
  // localStorage는 서버에 없으므로 첫 렌더에서는 읽을 수 없습니다.
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    setPosts(loadPosts())
  }, [])

  const list = posts
    .filter((p) => category === '전체' || p.category === category)
    .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.id - a.id)

  const submit = (e) => {
    e.preventDefault()
    const next = [
      {
        id: Math.max(0, ...posts.map((p) => p.id)) + 1,
        category: '1:1 문의',
        title: form.title.trim(),
        content: form.content.trim(),
        author: user?.name ?? '비회원',
        date: new Date().toISOString().slice(0, 10),
      },
      ...posts,
    ]
    setPosts(next)
    savePosts(next)
    setForm({ title: '', content: '' })
    setWriting(false)
    setCategory('1:1 문의')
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
            <button type="button" className="btn btn--primary" onClick={() => setWriting((v) => !v)}>
              {writing ? '작성 취소' : '문의 작성'}
            </button>
          </div>

          {writing && (
            <form className="form board-form" onSubmit={submit}>
              <label className="field">
                <span>제목</span>
                <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="문의 제목을 입력해주세요" required />
              </label>
              <label className="field">
                <span>내용</span>
                <textarea
                  rows={5}
                  value={form.content}
                  onChange={(e) => setForm({ ...form, content: e.target.value })}
                  placeholder="주문번호, 상품명 등을 함께 적어주시면 더 빠르게 안내해드릴 수 있어요."
                  required
                />
              </label>
              <button type="submit" className="btn btn--primary">
                등록하기
              </button>
            </form>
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
                <button type="button" className="board__summary" onClick={() => setOpenId(openId === p.id ? null : p.id)} aria-expanded={openId === p.id}>
                  <span className="board__num">{p.pinned ? '공지' : p.id}</span>
                  <span className={`badge badge--${p.category === '공지' ? 'notice' : p.category === 'FAQ' ? 'faq' : 'qna'}`}>{p.category}</span>
                  <span className="board__title">{p.title}</span>
                  <span className="board__author">{p.author}</span>
                  <span className="board__date">{p.date}</span>
                </button>
                {openId === p.id && <div className="board__content">{p.content}</div>}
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
