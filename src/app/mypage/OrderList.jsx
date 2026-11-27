'use client'

import { useState } from 'react'
import Link from 'next/link'
import { CANCELABLE, CONFIRMABLE, RETURNABLE } from '@/components/orders.js'
import { formatPrice } from '@/data/products.js'
import PhotoPicker from '@/components/PhotoPicker.jsx'
import { trackingUrl } from '@/lib/shop/tracking.js'

const REASONS = {
  cancel: ['단순 변심', '주문 정보를 잘못 입력함', '다른 상품으로 다시 주문', '기타'],
  return: ['상품이 상했거나 파손됨', '주문과 다른 상품이 옴', '수량이 부족함', '기타'],
}

const formatDate = (iso) => {
  const d = new Date(iso)
  return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`
}

// 마이페이지의 주문 목록. 주문 내역 탭과 취소/반품 탭이 같이 씁니다.
// onClaim(order, kind, reason, photos)이 있으면 (photos: 반품 사진 주소. withPhotos일 때만 사진 칸을 보여 줍니다)
// onClaim(order, kind, reason)이 있으면 주문마다 취소·반품 버튼을 보여줍니다.
// onConfirm(order)이 있으면 배송 완료 주문에 [구매 확정] 버튼을 보여줍니다.
export default function OrderList({ orders, onClaim, onConfirm, empty, withPhotos = false }) {
  // 지금 사유를 고르고 있는 주문 { id, kind }
  const [open, setOpen] = useState(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [photos, setPhotos] = useState([])
  const [want, setWant] = useState('refund')
  const [uploading, setUploading] = useState(false)

  if (orders.length === 0) return empty

  const start = (id, kind) => {
    setOpen({ id, kind })
    setReason(REASONS[kind][0])
    setError('')
  }

  return (
    <ul className="mk-orders">
      {orders.map((o) => {
        const kind = CANCELABLE.includes(o.status) ? 'cancel' : RETURNABLE.includes(o.status) ? 'return' : null
        const editing = open?.id === o.id
        return (
          <li key={o.id} className="mk-panel">
            <div className="mk-orders__head">
              <span>
                {formatDate(o.createdAt)} · {o.id}
              </span>
              <span className={`mk-pill ${o.claim ? 'mk-pill--warn' : 'mk-pill--tint'}`}>{o.status}</span>
            </div>
            <strong>
              {/* 상품이 지워져 품목이 비어 있어도 목록이 깨지지 않게 합니다. */}
              {o.items?.[0] ? `${o.items[0].name} ${o.items[0].option ?? ''}` : '주문 상품'}
              {o.items?.length > 1 && ` 외 ${o.items.length - 1}건`}
            </strong>
            {o.claim && (
              <p className="mk-orders__claim">
                {o.claim.kind === 'cancel' ? '취소' : (o.claim.label ?? '반품')} 사유: {o.claim.reason} · {formatDate(o.claim.at)}
                {o.claim.resultNote && <span className="mk-orders__claim-result"> · {o.claim.resultNote}</span>}
              </p>
            )}
            {o.claim?.returnTrackingNo && (
              <p className="mk-orders__claim">
                회수 송장 {o.claim.returnCarrier} {o.claim.returnTrackingNo}{' '}
                <a className="mk-track-link" href={trackingUrl(o.claim.returnCarrier, o.claim.returnTrackingNo)} target="_blank" rel="noreferrer">
                  회수 조회
                </a>
              </p>
            )}
            <div className="mk-orders__foot">
              <span>{formatPrice(o.total)}</span>
              <span className="mk-orders__actions">
                {onConfirm && o.status === CONFIRMABLE && !editing && (
                  <button
                    type="button"
                    className="mk-btn mk-btn--dark mk-btn--sm"
                    disabled={busy}
                    onClick={async () => {
                      if (!window.confirm('구매를 확정할까요? 확정한 뒤에는 반품을 신청할 수 없어요.')) return
                      setBusy(true)
                      setError('')
                      try {
                        await onConfirm(o)
                      } catch (err) {
                        setError(err.message)
                      } finally {
                        setBusy(false)
                      }
                    }}
                  >
                    구매 확정
                  </button>
                )}
                {onClaim && kind && !editing && (
                  <button type="button" className="mk-btn mk-btn--outline mk-btn--sm" onClick={() => start(o.id, kind)}>
                    {kind === 'cancel' ? '주문 취소' : '반품 신청'}
                  </button>
                )}
                <Link href={`/order/complete?id=${o.id}`} className="mk-more">
                  상세 보기 →
                </Link>
              </span>
            </div>
            {error && !editing && <p className="mk-field__error" role="alert">{error}</p>}

            {editing && (
              <form
                className="mk-claim"
                onSubmit={async (e) => {
                  e.preventDefault()
                  setBusy(true)
                  setError('')
                  try {
                    await onClaim(o, open.kind, reason, open.kind === 'return' ? photos.map((p) => p.url) : undefined, open.kind === 'return' ? want : undefined)
                    setPhotos([])
                    setOpen(null)
                  } catch (err) {
                    setError(err.message)
                  } finally {
                    setBusy(false)
                  }
                }}
              >
                <label htmlFor={`reason-${o.id}`}>{open.kind === 'cancel' ? '취소' : '반품'} 사유</label>
                <select id={`reason-${o.id}`} value={reason} onChange={(e) => setReason(e.target.value)}>
                  {REASONS[open.kind].map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
                {open.kind === 'return' && (
                  <div className="mk-claim__want" role="group" aria-label="원하는 처리">
                    {[
                      ['refund', '환불'],
                      ['exchange', '교환'],
                    ].map(([k, l]) => (
                      <button key={k} type="button" className={`mk-chip ${want === k ? 'is-on' : ''}`} aria-pressed={want === k} onClick={() => setWant(k)}>
                        {l}
                      </button>
                    ))}
                  </div>
                )}
                {open.kind === 'return' && withPhotos && (
                  <div className="mk-claim__photos">
                    <span className="mk-field__label">상품 사진 (상한 부분·상자, 최대 3장)</span>
                    <PhotoPicker kind="review" value={photos} onChange={setPhotos} onBusy={setUploading} />
                  </div>
                )}
                <p className="mk-form__hint">
                  {open.kind === 'cancel'
                    ? '아직 보내기 전이라 바로 취소되고, 결제한 수단으로 환불돼요. (카드는 카드사에 따라 3~7일)'
                    : withPhotos
                      ? '사진을 붙이면 더 빨리 확인해요 · 수령 후 24시간 안'
                      : '관리자가 확인한 뒤 환불해 드려요. 상품 사진을 1:1 문의로 보내 주시면 더 빨라요. (수령 후 24시간 이내)'}
                </p>
                {error && <p className="mk-field__error" role="alert">{error}</p>}
                <div className="mk-claim__actions">
                  <button type="button" className="mk-btn mk-btn--outline mk-btn--sm" onClick={() => setOpen(null)}>
                    닫기
                  </button>
                  <button type="submit" className="mk-btn mk-btn--dark mk-btn--sm" disabled={busy || uploading}>
                    {busy ? '처리 중…' : open.kind === 'cancel' ? '주문 취소하기' : '반품 신청하기'}
                  </button>
                </div>
              </form>
            )}
          </li>
        )
      })}
    </ul>
  )
}
