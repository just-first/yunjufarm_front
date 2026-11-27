'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'

// 마이페이지 → 문의. 내가 남긴 상품 문의(판매자 답변)와 1:1 문의(윤주농장 답변)를 함께 봅니다. (/api/inquiries?mine=1)

const formatDate = (iso) => new Date(iso).toLocaleDateString('ko-KR', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'Asia/Seoul' })

export default function InquiryTab() {
  const [items, setItems] = useState(null)
  const [failed, setFailed] = useState(false)
  const [openId, setOpenId] = useState(null)

  useEffect(() => {
    let active = true
    fetch('/api/inquiries?mine=1')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error())))
      .then((data) => active && setItems(data.items))
      .catch(() => active && setFailed(true))
    return () => {
      active = false
    }
  }, [])

  if (failed) return <p className="mk-empty">문의를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</p>
  if (!items) return <p className="mk-empty">불러오고 있어요…</p>

  return (
    <>
      <p className="mk-shop__hint">
        상품 문의는 상품 페이지의 &lsquo;상품 문의&rsquo;에서, 주문·배송·교환 문의는{' '}
        <Link href="/support#qna">고객센터 1:1 문의</Link>에서 남길 수 있어요.
      </p>
      {items.length === 0 ? (
        <p className="mk-empty">남긴 문의가 없어요.</p>
      ) : (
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
                      {q.scope === 'site' ? `1:1 문의 · ${q.category}` : `상품 문의 · ${q.product?.name ?? '판매가 끝난 상품'}`}
                      {q.secret && ' · 비밀글'} · {formatDate(q.createdAt)}
                    </small>
                  </span>
                </button>
                {open && (
                  <div className="mk-inquiries__detail">
                    <p className="mk-reviews__body">{q.body}</p>
                    {q.images?.length > 0 && (
                      <p className="photo-row">
                        {q.images.map((src, i) => (
                          <a key={src} href={src} target="_blank" rel="noreferrer">
                            <img src={src} alt={`첨부 사진 ${i + 1}`} />
                          </a>
                        ))}
                      </p>
                    )}
                    {q.product && (
                      <Link href={`/products/${q.product.id}#qna`} className="mk-link-btn">
                        상품 페이지에서 보기
                      </Link>
                    )}
                    {q.answers.length === 0 ? (
                      <p className="mk-shop__hint">{q.to}에서 확인하고 답해 드려요.</p>
                    ) : (
                      q.answers.map((a) => (
                        <div key={a.createdAt} className="mk-reviews__reply">
                          <strong>
                            {q.scope === 'site' ? '윤주농장' : q.to} 답변 · {formatDate(a.createdAt)}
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
    </>
  )
}
