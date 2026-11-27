'use client'

import { useState } from 'react'
import { useAuth } from '@/components/auth.js'
import { orderApi } from '@/components/orders.js'
import OrderList from '../mypage/OrderList.jsx'

// 비회원 주문 조회: 주문번호 + 주문할 때 정한 비밀번호. 맞으면 주문을 보여 주고 취소·반품·구매 확정을 할 수 있습니다.
export default function GuestOrderLookup({ initialOrder }) {
  const { openModal } = useAuth()
  const [order, setOrder] = useState(initialOrder)
  const [orderId, setOrderId] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const lookup = async (e) => {
    e.preventDefault()
    if (!orderId.trim() || !password) return setError('주문번호와 비밀번호를 적어 주세요.')
    setBusy(true)
    setError('')
    try {
      const data = await orderApi('/api/orders/lookup', { method: 'POST', body: JSON.stringify({ orderId: orderId.trim(), password }) })
      setOrder(data.order)
      setPassword('')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const patch = async (o, body) => {
    const { order: next } = await orderApi(`/api/orders/${encodeURIComponent(o.id)}`, { method: 'PATCH', body: JSON.stringify(body) })
    setOrder(next)
  }

  return (
    <div className="mk">
      <div className="mk-wrap mk-shop">
        <h1 className="mk-shop__title">주문조회</h1>

        {order ? (
          <>
            <OrderList
              orders={[order]}
              onClaim={(o, kind, reason, images, want) => patch(o, { action: kind, reason, ...(want && { want }) })}
              onConfirm={(o) => patch(o, { action: 'confirm' })}
              empty={null}
            />
            <button type="button" className="mk-link-btn" style={{ marginTop: 16 }} onClick={() => setOrder(null)}>
              다른 주문 조회하기
            </button>
          </>
        ) : (
          <form className="mk-panel mk-form" onSubmit={lookup} noValidate style={{ maxWidth: 480 }}>
            <h2 className="mk-panel__title">비회원 주문 조회</h2>
            <p className="mk-form__hint">
              회원이시면{' '}
              <button type="button" className="mk-link-btn" onClick={() => openModal('login')}>
                로그인
              </button>
              하면 마이페이지에서 주문 내역을 볼 수 있어요.
            </p>
            <div className="mk-field">
              <label htmlFor="lookup-id">주문번호</label>
              <input
                id="lookup-id"
                value={orderId}
                onChange={(e) => setOrderId(e.target.value)}
                placeholder="YJ로 시작하는 주문번호"
                autoComplete="off"
                autoCapitalize="characters"
              />
            </div>
            <div className="mk-field">
              <label htmlFor="lookup-pw">주문 조회 비밀번호</label>
              <input
                id="lookup-pw"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                maxLength={20}
              />
            </div>
            {error && (
              <p className="mk-field__error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="mk-btn mk-btn--green mk-submit" disabled={busy}>
              {busy ? '찾는 중…' : '주문 조회하기'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
