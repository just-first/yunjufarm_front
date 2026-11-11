'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useAuth } from '@/components/auth.js'
import { useCart } from '@/components/cart.js'
import { ORDERING_OPEN, orderApi } from '@/components/orders.js'
import { useCartSummary } from '@/components/useCartSummary.js'
import { formatPrice } from '@/data/products.js'
import OrderSummary from './OrderSummary.jsx'
import PaymentWidget from './PaymentWidget.jsx'

const FIELDS = [
  { key: 'name', label: '받는 분', placeholder: '홍길동', autoComplete: 'name' },
  { key: 'phone', label: '연락처', placeholder: '010-1234-5678', autoComplete: 'tel', inputMode: 'tel' },
  { key: 'address', label: '주소', placeholder: '충남 천안시 서북구 …', autoComplete: 'street-address' },
  { key: 'detail', label: '상세 주소', placeholder: '동·호수', autoComplete: 'address-line2', optional: true },
  { key: 'memo', label: '배송 요청사항', placeholder: '예) 문 앞에 놓아 주세요', optional: true },
]

// 주소 찾기: 카카오(다음) 우편번호 서비스. 키 없이 쓰는 무료 서비스라 누를 때만 스크립트를 불러옵니다.
// 못 불러와도 주소 칸에 직접 적을 수 있습니다.
const POSTCODE_SCRIPT = 'https://t1.daumcdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js'
let postcodeLoading = null
const loadPostcode = () => {
  if (window.daum?.Postcode) return Promise.resolve()
  postcodeLoading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = POSTCODE_SCRIPT
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => {
      postcodeLoading = null
      reject(new Error('주소 찾기를 불러오지 못했어요. 주소를 직접 적어 주세요.'))
    }
    document.head.appendChild(script)
  })
  return postcodeLoading
}

const validate = (form) => ({
  name: !form.name.trim() && '받는 분 이름을 적어 주세요.',
  phone: !/^0\d{1,2}-?\d{3,4}-?\d{4}$/.test(form.phone.trim()) && '연락처를 010-1234-5678 형식으로 적어 주세요.',
  address: !form.address.trim() && '받으실 주소를 적어 주세요.',
})

// 결제 흐름: [결제하기] → 서버에 주문 생성(/api/orders, 가격·재고 재확인) → 토스 결제창
// → 성공하면 /order/success(승인) → /order/complete, 실패·취소하면 /order/fail
// 결제수단 선택과 약관 동의는 토스 결제위젯(PaymentWidget)이 받습니다.
export default function OrderForm({ direct, customerKey, email }) {
  const { user } = useAuth()
  const cart = useCart()
  const [form, setForm] = useState({ name: '', phone: '', postcode: '', address: '', detail: '', memo: '' })
  const [findError, setFindError] = useState('')
  const [finding, setFinding] = useState(false)
  const finder = useRef(null)
  const [tried, setTried] = useState(false)
  const [widgets, setWidgets] = useState(null)
  const [busy, setBusy] = useState(false)
  const [payError, setPayError] = useState('')

  const { summary, ready: infoReady, failed } = useCartSummary(direct ? [direct] : cart.items)
  const errors = validate(form)
  const shown = tried ? errors : {}
  // 주소를 손으로 고치면 찾은 우편번호와 어긋날 수 있어 우편번호를 비웁니다.
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value, ...(key === 'address' && { postcode: '' }) })

  // 팝업 창은 막힐 수 있어 화면 위 레이어에 띄웁니다.
  const findAddress = async () => {
    setFindError('')
    try {
      await loadPostcode()
      setFinding(true)
    } catch (err) {
      setFindError(err.message)
    }
  }

  useEffect(() => {
    if (!finding || !finder.current) return
    new window.daum.Postcode({
      width: '100%',
      height: '100%',
      oncomplete: (data) => {
        const extra = [data.bname, data.buildingName].filter(Boolean).join(', ')
        const road = data.roadAddress || data.address
        setForm((f) => ({ ...f, postcode: data.zonecode, address: extra && data.roadAddress ? `${road} (${extra})` : road }))
        setFinding(false)
        setTimeout(() => document.getElementById('order-detail')?.focus(), 0)
      },
    }).embed(finder.current)
  }, [finding])

  const submit = async (e) => {
    e.preventDefault()
    if (!ORDERING_OPEN || !widgets || busy) return
    setTried(true)
    setPayError('')
    if (Object.values(errors).some(Boolean)) return

    setBusy(true)
    try {
      const order = await orderApi('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          items: summary.buyable.map((l) => ({ productId: l.product.id, option: l.option, qty: l.qty })),
          receiver: form,
          expectedTotal: summary.total,
        }),
      })
      await widgets.setAmount({ currency: 'KRW', value: order.amount })
      const origin = window.location.origin
      await widgets.requestPayment({
        orderId: order.orderId,
        orderName: order.orderName,
        successUrl: `${origin}/order/success${direct ? '' : '?from=cart'}`,
        failUrl: `${origin}/order/fail`,
        customerName: form.name.trim(),
        customerMobilePhone: form.phone.replace(/\D/g, ''),
        ...(email && { customerEmail: email }),
      })
      // 결제창으로 이동합니다. (돌아오면 success/fail 화면)
    } catch (err) {
      // 결제창을 닫은 경우(USER_CANCEL)는 조용히 둡니다.
      if (err?.code !== 'USER_CANCEL') setPayError(err?.message ?? '결제를 시작하지 못했어요.')
      setBusy(false)
    }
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
                    {f.key === 'address' && (
                      <>
                        {form.postcode && <small> 우편번호 {form.postcode}</small>}{' '}
                        <button type="button" className="mk-link-btn" onClick={findAddress}>
                          주소 찾기
                        </button>
                      </>
                    )}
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
                  {f.key === 'address' && findError && <span className="mk-field__error">{findError}</span>}
                </div>
              ))}
            </section>

            {finding && (
              <div className="mk-postcode" role="dialog" aria-modal="true" aria-label="주소 찾기">
                <div className="mk-postcode__box">
                  <div className="mk-shop__row">
                    <strong>주소 찾기</strong>
                    <button type="button" className="mk-link-btn" onClick={() => setFinding(false)}>
                      닫기
                    </button>
                  </div>
                  <div ref={finder} className="mk-postcode__frame" />
                </div>
              </div>
            )}

            {ORDERING_OPEN && <PaymentWidget customerKey={customerKey} amount={summary.total} onReady={setWidgets} />}
          </div>

          <OrderSummary summary={summary}>
            {payError && (
              <span className="mk-field__error" role="alert">
                {payError}
              </span>
            )}
            {/* 토스 클라이언트 키가 없으면 주소를 직접 쳐서 들어와도 주문을 받지 않습니다. (ORDERING_OPEN) */}
            <button type="submit" className="mk-btn mk-btn--green mk-submit" disabled={!ORDERING_OPEN || !widgets || busy}>
              {!ORDERING_OPEN
                ? '결제 준비 중이에요'
                : busy
                  ? '결제창을 여는 중…'
                  : !widgets
                    ? '결제 수단을 불러오는 중…'
                    : `${formatPrice(summary.total)} 결제하기`}
            </button>
          </OrderSummary>
        </div>
      </form>
    </div>
  )
}
