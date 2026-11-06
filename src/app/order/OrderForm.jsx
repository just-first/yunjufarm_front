'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/components/auth.js'
import { useCart } from '@/components/cart.js'
import { ORDERING_OPEN } from '@/components/orders.js'
import { useCartSummary } from '@/components/useCartSummary.js'
import { formatPrice } from '@/data/products.js'
import OrderSummary from './OrderSummary.jsx'

const PAYMENTS = [
  { id: 'bank', label: '무통장입금', note: '주문 후 안내되는 계좌로 입금해 주세요.' },
  { id: 'card', label: '카드 결제', note: '준비 중이에요.', disabled: true },
]

const pad = (n) => String(n).padStart(2, '0')

// 주문번호(예: YJ-20261031-4821)와 주문 시각을 만듭니다.
const stampOrder = () => {
  const d = new Date()
  return {
    id: `YJ-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${Math.floor(1000 + Math.random() * 9000)}`,
    createdAt: d.toISOString(),
  }
}

const FIELDS = [
  { key: 'name', label: '받는 분', placeholder: '홍길동', autoComplete: 'name' },
  { key: 'phone', label: '연락처', placeholder: '010-1234-5678', autoComplete: 'tel', inputMode: 'tel' },
  { key: 'address', label: '주소', placeholder: '충남 천안시 서북구 …', autoComplete: 'street-address' },
  { key: 'detail', label: '상세 주소', placeholder: '동·호수', autoComplete: 'address-line2', optional: true },
  { key: 'memo', label: '배송 요청사항', placeholder: '예) 문 앞에 놓아 주세요', optional: true },
]

const validate = (form) => ({
  name: !form.name.trim() && '받는 분 이름을 적어 주세요.',
  phone: !/^0\d{1,2}-?\d{3,4}-?\d{4}$/.test(form.phone.trim()) && '연락처를 010-1234-5678 형식으로 적어 주세요.',
  address: !form.address.trim() && '받으실 주소를 적어 주세요.',
  agree: !form.agree && '주문 내용을 확인하고 체크해 주세요.',
})

export default function OrderForm({ direct }) {
  const router = useRouter()
  const { user } = useAuth()
  const cart = useCart()
  const [form, setForm] = useState({ name: '', phone: '', address: '', detail: '', memo: '', payment: 'bank', agree: false })
  const [tried, setTried] = useState(false)

  const { summary, ready: infoReady, failed } = useCartSummary(direct ? [direct] : cart.items)
  const errors = validate(form)
  const shown = tried ? errors : {}
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })

  const submit = (e) => {
    e.preventDefault()
    if (!ORDERING_OPEN) return
    setTried(true)
    if (Object.values(errors).some(Boolean)) return

    const { id, createdAt } = stampOrder()
    cart.placeOrder(
      {
        id,
        createdAt,
        status: '입금 대기',
        items: summary.buyable.map((l) => ({
          productId: l.product.id,
          option: l.option,
          qty: l.qty,
          name: l.product.name,
          farmer: l.seller,
          unitPrice: l.unitPrice,
          total: l.total,
        })),
        subtotal: summary.subtotal,
        shipping: summary.shipping,
        total: summary.total,
        payment: PAYMENTS.find((p) => p.id === form.payment).label,
        receiver: { name: form.name.trim(), phone: form.phone.trim(), address: `${form.address.trim()} ${form.detail.trim()}`.trim(), memo: form.memo.trim() },
      },
      { fromCart: !direct },
    )
    router.push(`/order/complete?id=${id}`)
  }

  if ((!direct && !cart.ready) || !infoReady) {
    return (
      <div className="mk">
        <p className="mk-empty">주문 정보를 불러오고 있어요…</p>
      </div>
    )
  }

  if (failed) {
    return (
      <div className="mk">
        <p className="mk-empty">상품 정보를 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.</p>
      </div>
    )
  }

  // 재고·구매 제한(최대 수량)을 넘는 상품이 있으면 주문을 받지 않습니다. (주소를 직접 바꿔 들어온 경우도 막습니다)
  const overStock = summary.buyable.filter((l) => l.qty > l.stock)
  if (overStock.length > 0) {
    return (
      <div className="mk">
        <div className="mk-wrap mk-empty">
          <p>
            {overStock.map((l) => `${l.product.name}은(는) 최대 ${l.stock}개`).join(', ')}까지 주문할 수 있어요.
          </p>
          <Link href={direct ? `/products/${direct.productId}` : '/cart'} className="mk-btn mk-btn--green" style={{ marginTop: 16 }}>
            {direct ? '상품으로 돌아가기' : '장바구니에서 수량 고치기'}
          </Link>
        </div>
      </div>
    )
  }

  if (summary.buyable.length === 0) {
    return (
      <div className="mk">
        <div className="mk-wrap mk-empty">
          <p>주문할 수 있는 상품이 없어요.</p>
          <Link href="/cart" className="mk-btn mk-btn--green" style={{ marginTop: 16 }}>
            장바구니로 가기
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="mk">
      <form className="mk-wrap mk-shop" onSubmit={submit} noValidate>
        <h1 className="mk-shop__title">주문서</h1>

        <div className="mk-shop__layout">
          <div className="mk-shop__main">
            <section className="mk-panel">
              <h2 className="mk-panel__title">주문 상품</h2>
              <ul className="mk-lines mk-lines--compact">
                {summary.buyable.map((l) => (
                  <li key={l.key}>
                    {l.product.image ? <img className="mk-lines__img" src={l.product.image} alt="" /> : <span className="mk-lines__img" />}
                    <div className="mk-lines__info">
                      <strong>{l.product.name}</strong>
                      <span>
                        {l.seller} · {l.option} · {l.qty}개
                      </span>
                    </div>
                    <strong className="mk-lines__total">{formatPrice(l.total)}</strong>
                  </li>
                ))}
              </ul>
            </section>

            <section className="mk-panel mk-form">
              <div className="mk-shop__row">
                <h2 className="mk-panel__title">받는 분 정보</h2>
                {user && !form.name && (
                  <button type="button" className="mk-link-btn" onClick={() => setForm({ ...form, name: user.name })}>
                    내 이름 넣기
                  </button>
                )}
              </div>
              {FIELDS.map((f) => (
                <div key={f.key} className="mk-field">
                  <label htmlFor={`order-${f.key}`}>
                    {f.label} {f.optional ? <small>(선택)</small> : <span className="mk-req">*</span>}
                  </label>
                  <input
                    id={`order-${f.key}`}
                    value={form[f.key]}
                    onChange={set(f.key)}
                    placeholder={f.placeholder}
                    autoComplete={f.autoComplete}
                    inputMode={f.inputMode}
                    aria-invalid={Boolean(shown[f.key])}
                    aria-describedby={shown[f.key] ? `order-${f.key}-error` : undefined}
                  />
                  {shown[f.key] && (
                    <span id={`order-${f.key}-error`} className="mk-field__error">
                      {shown[f.key]}
                    </span>
                  )}
                </div>
              ))}
            </section>

            <fieldset className="mk-panel mk-pay">
              <legend className="mk-panel__title">결제 방법</legend>
              {PAYMENTS.map((p) => (
                <label key={p.id} className={`mk-pay__option ${p.disabled ? 'is-disabled' : ''}`}>
                  <input type="radio" name="payment" value={p.id} checked={form.payment === p.id} disabled={p.disabled} onChange={set('payment')} />
                  <span>
                    <strong>{p.label}</strong>
                    <small>{p.note}</small>
                  </span>
                </label>
              ))}
            </fieldset>
          </div>

          <OrderSummary summary={summary}>
            <label className="mk-agree">
              <input type="checkbox" checked={form.agree} onChange={(e) => setForm({ ...form, agree: e.target.checked })} />
              주문 상품과 결제 금액을 확인했어요.
            </label>
            {shown.agree && <span className="mk-field__error">{shown.agree}</span>}
            {/* 결제를 붙이기 전에는 주소를 직접 쳐서 들어와도 주문을 받지 않습니다. (ORDERING_OPEN) */}
            <button type="submit" className="mk-btn mk-btn--green mk-submit" disabled={!ORDERING_OPEN}>
              {ORDERING_OPEN ? `${formatPrice(summary.total)} 주문하기` : '결제 준비 중이에요'}
            </button>
          </OrderSummary>
        </div>
      </form>
    </div>
  )
}
