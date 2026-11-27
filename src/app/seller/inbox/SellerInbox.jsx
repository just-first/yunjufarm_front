'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import SellerBar from '../SellerBar.jsx'
import { Spinner } from '@/components/Progress.jsx'

// 판매자 센터 → 문의·구매 후기함.
// - 문의: 내 상품에 온 손님 문의. 답변을 달면 손님 화면(상품 문의·마이페이지)에 바로 보입니다.
// - 구매 후기: 내 상품 구매 후기. 답글은 한 개이고 고치거나 지울 수 있습니다.
// (GET /api/seller/inbox · POST /api/seller/inquiries/[id] · PATCH /api/seller/reviews/[id])

const MAX = 1000
const formatDate = (iso) => new Date(iso).toLocaleDateString('ko-KR', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'Asia/Seoul' })

const send = async (url, method, payload) => {
  const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? '저장하지 못했어요.')
  return data
}

export default function SellerInbox() {
  const [tab, setTab] = useState('inquiries')
  const [data, setData] = useState(null)
  const [failed, setFailed] = useState(false)
  const [openId, setOpenId] = useState(null)

  const load = () =>
    fetch('/api/seller/inbox')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error())))
      .then(setData)
      .catch(() => setFailed(true))

  useEffect(() => {
    load()
  }, [])

  const waiting = data?.inquiries.filter((q) => q.status === 'waiting').length ?? 0
  const unreplied = data?.reviews.filter((r) => !r.sellerReply).length ?? 0
  const tabs = [
    { id: 'inquiries', label: '상품 문의', count: waiting },
    { id: 'reviews', label: '구매 후기', count: unreplied },
  ]

  return (
    <div className="mk mk-studio">
      <SellerBar />

      <div className="mk-wrap mk-studio__layout">
        <div className="mk-studio__main">
          <section className="mk-panel">
            <h1 className="mk-panel__title">문의·구매 후기함</h1>
            <p className="mk-shop__hint">답변 대기 먼저 · 답변은 바로 공개</p>

            <div className="mk-tabs" role="tablist">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  id={`inbox-tab-${t.id}`}
                  aria-selected={tab === t.id}
                  aria-controls="inbox-panel"
                  className="mk-tab"
                  onClick={() => {
                    setTab(t.id)
                    setOpenId(null)
                  }}
                >
                  {t.label}
                  {data && t.count > 0 && <span className="mk-tab__count">{t.count}</span>}
                </button>
              ))}
            </div>

            <div id="inbox-panel" role="tabpanel" aria-labelledby={`inbox-tab-${tab}`} className="mk-tabpanel">
              {failed ? (
                <p className="mk-empty">목록을 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.</p>
              ) : !data ? (
                <p className="mk-empty">불러오고 있어요…</p>
              ) : tab === 'inquiries' ? (
                <InquiryList items={data.inquiries} openId={openId} setOpenId={setOpenId} reload={load} />
              ) : (
                <ReviewList items={data.reviews} reload={load} />
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}

function InquiryList({ items, openId, setOpenId, reload }) {
  if (items.length === 0) return <p className="mk-empty">아직 온 문의가 없어요.</p>
  return (
    <ul className="mk-inquiries">
      {items.map((q) => {
        const open = openId === q.id
        return (
          <li key={q.id} className="mk-panel mk-inquiries__item">
            <button type="button" className="mk-inquiries__row" aria-expanded={open} onClick={() => setOpenId(open ? null : q.id)}>
              <span className={`mk-inquiries__status ${q.status === 'answered' ? 'is-done' : ''}`}>
                {q.status === 'answered' ? '답변 완료' : '답변 대기'}
              </span>
              <span className="mk-inquiries__title">
                <strong>{q.title}</strong>
                <small>
                  {q.product?.name ?? '판매가 끝난 상품'} · {q.author}
                  {q.secret && ' · 비밀글'} · {formatDate(q.createdAt)}
                </small>
              </span>
            </button>
            {open && (
              <div className="mk-inquiries__detail">
                <p className="mk-reviews__body">{q.body}</p>
                {q.answers.map((a) => (
                  <div key={a.createdAt} className="mk-reviews__reply">
                    <strong>
                      {a.by} 답변 · {formatDate(a.createdAt)}
                    </strong>
                    <p>{a.body}</p>
                  </div>
                ))}
                <ReplyForm
                  label={q.answers.length ? '답변 더 달기' : '답변'}
                  placeholder="손님이 궁금해하는 점에 답해 주세요. 비밀글이 아니면 다른 손님에게도 보여요."
                  submitLabel="답변 올리기"
                  onSubmit={(body) => send(`/api/seller/inquiries/${q.id}`, 'POST', { body }).then(reload)}
                />
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function ReviewList({ items, reload }) {
  const [editing, setEditing] = useState(null)
  if (items.length === 0) return <p className="mk-empty">아직 온 구매 후기가 없어요.</p>
  return (
    <ul className="mk-reviews__list">
      {items.map((r) => (
        <li key={r.id} className="mk-reviews__item">
          <div className="mk-reviews__head">
            <div>
              {r.product ? <Link href={`/products/${r.product.id}#review`}>{r.product.name}</Link> : <strong>판매가 끝난 상품</strong>}
              <span className="mk-reviews__meta">
                {[r.author, r.option, formatDate(r.createdAt)].filter(Boolean).join(' · ')}
                {r.hidden && ' · 운영 정책에 따라 숨겨진 구매 후기'}
              </span>
            </div>
            <span className="mk-reviews__stars" aria-label={`별점 ${r.rating}점`}>
              {'★'.repeat(r.rating)}
              {'☆'.repeat(5 - r.rating)}
            </span>
          </div>
          <p className="mk-reviews__body">{r.body}</p>
          {r.images?.length > 0 && (
            <p className="photo-row">
              {r.images.map((src, i) => (
                <a key={src} href={src} target="_blank" rel="noreferrer">
                  <img src={src} alt={`구매 후기 사진 ${i + 1}`} />
                </a>
              ))}
            </p>
          )}
          {editing === r.id ? (
            <ReplyForm
              initial={r.sellerReply ?? ''}
              label="답글"
              placeholder="구매 후기를 남겨 준 손님께 한마디 남겨 주세요."
              submitLabel="답글 저장"
              allowEmpty={Boolean(r.sellerReply)}
              onCancel={() => setEditing(null)}
              onSubmit={(reply) =>
                send(`/api/seller/reviews/${r.id}`, 'PATCH', { reply }).then(() => {
                  setEditing(null)
                  return reload()
                })
              }
            />
          ) : r.sellerReply ? (
            <div className="mk-reviews__reply">
              <strong>
                내 답글{r.sellerRepliedAt && ` · ${formatDate(r.sellerRepliedAt)}`}{' '}
                <button type="button" className="mk-link-btn" onClick={() => setEditing(r.id)}>
                  고치기
                </button>
              </strong>
              <p>{r.sellerReply}</p>
            </div>
          ) : (
            <div className="mk-reviews__actions">
              <button type="button" className="mk-btn mk-btn--outline" onClick={() => setEditing(r.id)}>
                답글 달기
              </button>
            </div>
          )}
        </li>
      ))}
    </ul>
  )
}

function ReplyForm({ initial = '', label, placeholder, submitLabel, allowEmpty = false, onSubmit, onCancel }) {
  const [text, setText] = useState(initial)
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    if (!text.trim() && !allowEmpty) {
      setError('내용을 적어 주세요.')
      return
    }
    setSending(true)
    setError('')
    try {
      await onSubmit(text.trim())
      setText('')
    } catch (err) {
      setError(err.message)
    } finally {
      setSending(false)
    }
  }

  return (
    <form className="mk-inbox__form" onSubmit={submit}>
      <textarea value={text} maxLength={MAX} rows={3} aria-label={label} placeholder={placeholder} onChange={(e) => setText(e.target.value)} />
      {allowEmpty && <p className="mk-shop__hint">내용을 모두 지우고 저장하면 답글이 지워져요.</p>}
      {error && (
        <p className="mk-field__error" role="alert">
          {error}
        </p>
      )}
      <div className="mk-reviews__actions">
        {onCancel && (
          <button type="button" className="mk-btn mk-btn--outline" onClick={onCancel}>
            취소
          </button>
        )}
        <button type="submit" className="mk-btn mk-btn--green" disabled={sending}>
          {sending ? <Spinner size={16} label="저장 중" /> : submitLabel}
        </button>
      </div>
    </form>
  )
}
