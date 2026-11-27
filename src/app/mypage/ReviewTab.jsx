'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import PhotoPicker from '@/components/PhotoPicker.jsx'
import { Spinner } from '@/components/Progress.jsx'

// 마이페이지 → 구매 후기. 받은 주문(배송 완료·구매 확정)의 상품에 구매 후기를 쓰고, 쓴 구매 후기를 고칩니다. (/api/reviews)

const MAX = 1000
const formatDate = (iso) => new Date(iso).toLocaleDateString('ko-KR', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'Asia/Seoul' })

const send = async (url, method, payload) => {
  const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? '저장하지 못했어요.')
  return data
}

export default function ReviewTab({ rates }) {
  const [data, setData] = useState(null)
  const [failed, setFailed] = useState(false)
  // 지금 쓰거나 고치는 것: { kind: 'new', id: orderItemId } | { kind: 'edit', id: reviewId }
  const [editing, setEditing] = useState(null)

  const load = () =>
    fetch('/api/reviews')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error())))
      .then(setData)
      .catch(() => setFailed(true))

  useEffect(() => {
    load()
  }, [])

  if (failed) return <p className="mk-empty">구매 후기를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</p>
  if (!data) return <p className="mk-empty">불러오고 있어요…</p>

  const saved = () => {
    setEditing(null)
    load()
  }

  return (
    <div className="mk-reviews">
      <section className="mk-panel">
        <h2 className="mk-panel__title">구매 후기를 기다리는 상품 {data.writable.length}</h2>
        {data.writable.length === 0 ? (
          <p className="mk-shop__hint">배송 완료된 상품이 생기면 여기서 구매 후기를 쓸 수 있어요.</p>
        ) : (
          <ul className="mk-lines mk-lines--compact">
            {data.writable.map((it) => (
              <li key={it.orderItemId} className="mk-reviews__item">
                <div className="mk-reviews__row">
                  {it.image ? <img className="mk-lines__img" src={it.image} alt="" /> : <span className="mk-lines__img" />}
                  <div className="mk-lines__info">
                    <strong>{it.name}</strong>
                    <span>
                      {it.option} · {it.qty}개 · {formatDate(it.orderedAt)} 주문
                    </span>
                  </div>
                  {!(editing?.kind === 'new' && editing.id === it.orderItemId) && (
                    <button type="button" className="mk-btn mk-btn--outline" onClick={() => setEditing({ kind: 'new', id: it.orderItemId })}>
                      구매 후기 쓰기
                    </button>
                  )}
                </div>
                {editing?.kind === 'new' && editing.id === it.orderItemId && (
                  <ReviewForm
                    rates={rates}
                    onCancel={() => setEditing(null)}
                    onSubmit={(v) => send('/api/reviews', 'POST', { orderItemId: it.orderItemId, ...v }).then(saved)}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mk-panel">
        <h2 className="mk-panel__title">내가 쓴 구매 후기 {data.written.length}</h2>
        {data.written.length === 0 ? (
          <p className="mk-shop__hint">아직 쓴 구매 후기가 없어요.</p>
        ) : (
          <ul className="mk-reviews__list">
            {data.written.map((r) => (
              <li key={r.id} className="mk-reviews__item">
                <div className="mk-reviews__head">
                  <div>
                    {r.productId ? <Link href={`/products/${r.productId}#review`}>{r.name}</Link> : <strong>{r.name}</strong>}
                    <span className="mk-reviews__meta">
                      {[r.option, formatDate(r.createdAt)].filter(Boolean).join(' · ')}
                      {r.hidden && ' · 운영 정책에 따라 숨겨진 구매 후기'}
                    </span>
                  </div>
                  {!(editing?.kind === 'edit' && editing.id === r.id) && (
                    <button type="button" className="mk-link-btn" onClick={() => setEditing({ kind: 'edit', id: r.id })}>
                      고치기
                    </button>
                  )}
                </div>
                {editing?.kind === 'edit' && editing.id === r.id ? (
                  <ReviewForm
                    initial={r}
                    rates={rates}
                    onCancel={() => setEditing(null)}
                    onSubmit={(v) => send(`/api/reviews/${r.id}`, 'PATCH', v).then(saved)}
                  />
                ) : (
                  <>
                    <p className="mk-reviews__stars" aria-label={`별점 ${r.rating}점`}>
                      {'★'.repeat(r.rating)}
                      {'☆'.repeat(5 - r.rating)}
                    </p>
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
                    {r.sellerReply && (
                      <div className="mk-reviews__reply">
                        <strong>판매자 답글</strong>
                        <p>{r.sellerReply}</p>
                      </div>
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

// 적립 안내 (관리자 → 설정 → 구매 후기 적립금). 꺼져 있거나 아직 못 불러왔으면 숨깁니다.
const won = (n) => `${n.toLocaleString('ko-KR')}원`
function pointsHint(rates) {
  if (!rates || rates.on === false || (!rates.photo && !rates.text)) return ''
  if (!rates.text) return `사진을 붙이면 적립금 ${won(rates.photo)}을 드려요`
  if (rates.photo > rates.text) return `사진을 붙이면 적립금을 더 드려요 (글 ${won(rates.text)} · 사진 ${won(rates.photo)})`
  return `구매 후기를 쓰면 적립금 최대 ${won(Math.max(rates.photo, rates.text))}을 드려요`
}

function ReviewForm({ initial, rates, onSubmit, onCancel }) {
  const [rating, setRating] = useState(initial?.rating ?? 5)
  const [body, setBody] = useState(initial?.body ?? '')
  const [photos, setPhotos] = useState((initial?.images ?? []).map((url) => ({ url })))
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    if (body.trim().length < 5) {
      setError('구매 후기를 5자 이상 적어 주세요.')
      return
    }
    setSending(true)
    setError('')
    try {
      await onSubmit({ rating, body: body.trim(), images: photos.map((p) => p.url) })
    } catch (err) {
      setError(err.message)
      setSending(false)
    }
  }

  return (
    <form className="mk-reviews__form" onSubmit={submit}>
      <fieldset className="mk-stars">
        <legend>별점</legend>
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className={n <= rating ? 'is-on' : ''}>
            <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} />
            <span aria-hidden="true">★</span>
            <span className="sr-only">{n}점</span>
          </label>
        ))}
      </fieldset>
      <textarea
        value={body}
        maxLength={MAX}
        rows={4}
        aria-label="구매 후기 내용"
        placeholder="맛·신선도·포장은 어땠나요? 다른 분들께 도움이 되게 적어 주세요."
        onChange={(e) => setBody(e.target.value)}
      />
      <PhotoPicker kind="review" value={photos} onChange={setPhotos} onBusy={setUploading} />
      {pointsHint(rates) && <p className="mk-field__hint">{pointsHint(rates)}</p>}
      {error && (
        <p className="mk-field__error" role="alert">
          {error}
        </p>
      )}
      <div className="mk-reviews__actions">
        <button type="button" className="mk-btn mk-btn--outline" onClick={onCancel}>
          취소
        </button>
        <button type="submit" className="mk-btn mk-btn--green" disabled={sending || uploading}>
          {sending ? <Spinner size={16} label="저장 중" /> : initial ? '고친 구매 후기 저장' : '구매 후기 올리기'}
        </button>
      </div>
    </form>
  )
}
