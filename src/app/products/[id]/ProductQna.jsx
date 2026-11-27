'use client'

import { useEffect, useState } from 'react'
import { useAuth } from '@/components/auth.js'

// 상품 Q&A. 회원이 남긴 질문에 판매자가 답합니다. (/api/inquiries, src/lib/shop/inquiries.js)
// 비밀글은 쓴 사람에게만 내용과 답변이 보입니다.
// preview(생산자 센터 미리보기)에서는 목록을 불러오지 않고 글쓰기도 막습니다.

const MAX = 1000
const formatDate = (iso) => new Date(iso).toLocaleDateString('ko-KR', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'Asia/Seoul' })

export default function ProductQna({ productId, productName, preview = false }) {
  const { user, authReady, openModal } = useAuth()
  const [items, setItems] = useState(null)
  const [loadError, setLoadError] = useState(false)
  const [writing, setWriting] = useState(false)
  const [body, setBody] = useState('')
  const [secret, setSecret] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [openId, setOpenId] = useState(null)

  const userId = user?.id ?? null
  useEffect(() => {
    // 로그인 여부를 확인한 뒤 읽어야 내 비밀글이 보입니다.
    if (preview || !authReady) return
    let active = true
    fetch(`/api/inquiries?product=${encodeURIComponent(productId)}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error())))
      .then((data) => active && setItems(data.items))
      .catch(() => active && setLoadError(true))
    return () => {
      active = false
    }
  }, [productId, preview, authReady, userId])

  const startWriting = () => {
    if (preview) return
    if (!user) {
      openModal('login')
      return
    }
    setWriting(true)
  }

  const submit = async (e) => {
    e.preventDefault()
    const text = body.trim()
    if (text.length < 5) {
      setError('문의 내용을 5자 이상 적어 주세요.')
      return
    }
    setSending(true)
    setError('')
    try {
      const res = await fetch('/api/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'product', productId, body: text, secret }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? '문의를 남기지 못했어요.')
      const list = await fetch(`/api/inquiries?product=${encodeURIComponent(productId)}`).then((r) => r.json())
      setItems(list.items ?? [])
      setBody('')
      setSecret(false)
      setWriting(false)
      setOpenId(data.id)
    } catch (err) {
      setError(err.message)
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="qna">
      <div className="qna__head">
        <h2 className="detail-sec__title">
          상품 문의 <small>{items?.length ?? 0}</small>
        </h2>
        {!writing && (
          <button type="button" className="btn btn--outline btn--sm" onClick={startWriting} disabled={preview}>
            문의하기
          </button>
        )}
      </div>
      <p className="detail-sec__muted">
        {productName}을(를) 보내는 농가가 직접 답해 드려요. 주문·배송 건은 마이페이지 주문 내역에서 확인해 주세요.
      </p>

      {writing && (
        <form className="qna__form" onSubmit={submit}>
          <label htmlFor="qna-body" className="sr-only">
            문의 내용
          </label>
          <textarea
            id="qna-body"
            value={body}
            maxLength={MAX}
            rows={4}
            placeholder="상품에 대해 궁금한 점을 적어 주세요. 연락처·주소 같은 개인정보는 적지 마세요."
            onChange={(e) => setBody(e.target.value)}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'qna-error' : undefined}
          />
          <div className="qna__form-row">
            <label className="qna__secret">
              <input type="checkbox" checked={secret} onChange={(e) => setSecret(e.target.checked)} /> 비밀글 (나와 판매자만 보기)
            </label>
            <span className="qna__count">
              {body.length}/{MAX}
            </span>
          </div>
          {error && (
            <p id="qna-error" className="qna__error" role="alert">
              {error}
            </p>
          )}
          <div className="qna__actions">
            <button type="button" className="btn btn--outline btn--sm" onClick={() => setWriting(false)}>
              취소
            </button>
            <button type="submit" className="btn btn--primary btn--sm" disabled={sending}>
              {sending ? '보내는 중…' : '문의 남기기'}
            </button>
          </div>
        </form>
      )}

      {preview ? null : loadError ? (
        <p className="detail-sec__muted">문의를 불러오지 못했어요.</p>
      ) : items === null ? (
        <p className="detail-sec__muted">문의를 불러오고 있어요…</p>
      ) : items.length === 0 ? (
        <p className="detail-sec__muted">아직 문의가 없어요.</p>
      ) : (
        <ul className="qna__list">
          {items.map((q) => {
            const readable = q.body !== null
            const open = openId === q.id
            return (
              <li key={q.id} className="qna__item">
                <button
                  type="button"
                  className="qna__row"
                  aria-expanded={readable ? open : undefined}
                  disabled={!readable}
                  onClick={() => setOpenId(open ? null : q.id)}
                >
                  <span className={`qna__status ${q.status === 'answered' ? 'is-done' : ''}`}>
                    {q.status === 'answered' ? '답변 완료' : '답변 대기'}
                  </span>
                  <span className="qna__title">
                    {readable ? q.body : '비밀글이에요.'}
                    {q.secret && <span className="qna__lock"> 🔒</span>}
                  </span>
                  <span className="qna__meta">
                    {q.mine ? '내 문의' : q.author} · {formatDate(q.createdAt)}
                  </span>
                </button>
                {open && readable && (
                  <div className="qna__detail">
                    <p className="qna__q">{q.body}</p>
                    {q.answers.length === 0 ? (
                      <p className="detail-sec__muted">아직 답변이 없어요. 판매자가 확인하면 답해 드려요.</p>
                    ) : (
                      q.answers.map((a) => (
                        <div key={a.createdAt} className="qna__a">
                          <strong>
                            {a.by} 답변 · {formatDate(a.createdAt)}
                          </strong>
                          <p>{a.body}</p>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
