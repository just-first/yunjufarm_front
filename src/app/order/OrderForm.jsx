'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ANONYMOUS } from '@tosspayments/tosspayments-sdk'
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

const PHONE = /^0\d{1,2}-?\d{3,4}-?\d{4}$/

const validate = (form) => ({
  name: !form.name.trim() && '받는 분 이름을 적어 주세요.',
  phone: !PHONE.test(form.phone.trim()) && '연락처를 010-1234-5678 형식으로 적어 주세요.',
  address: !form.address.trim() && '받으실 주소를 적어 주세요.',
})

// 비회원 주문: 주문하시는 분 + 주문 조회 비밀번호 + 개인정보 수집·이용 동의 (서버 확인은 src/lib/shop/guestOrders.js)
const GUEST_FIELDS = [
  { key: 'name', label: '주문하시는 분', placeholder: '홍길동', autoComplete: 'name' },
  { key: 'phone', label: '연락처', placeholder: '010-1234-5678', autoComplete: 'tel', inputMode: 'tel' },
  { key: 'password', label: '주문 조회 비밀번호', placeholder: '4~20자', autoComplete: 'new-password', type: 'password' },
]

const validateGuest = (g) => ({
  'guest-name': !g.name.trim() && '주문하시는 분 이름을 적어 주세요.',
  'guest-phone': !PHONE.test(g.phone.trim()) && '연락처를 010-1234-5678 형식으로 적어 주세요.',
  'guest-password': (g.password.length < 4 || g.password.length > 20) && '주문 조회 비밀번호를 4~20자로 정해 주세요.',
  'guest-agreed': !g.agreed && '개인정보 수집·이용에 동의해야 비회원으로 주문할 수 있어요.',
})

// 결제 흐름: [결제하기] → 서버에 주문 생성(/api/orders, 가격·재고 재확인) → 토스 결제창
// → 성공하면 /order/success(승인) → /order/complete, 실패·취소하면 /order/fail
// 결제수단 선택과 약관 동의는 토스 결제위젯(PaymentWidget)이 받습니다.
// guest: 로그인하지 않은 손님. 주문자 정보와 조회 비밀번호를 받고, 토스에는 비회원(ANONYMOUS)으로 결제합니다.
export default function OrderForm({ direct, customerKey, email, guest = false, loginHref = '/?login=1' }) {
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
  const [buyer, setBuyer] = useState({ name: '', phone: '', password: '', agreed: false })

  const { summary, ready: infoReady, failed } = useCartSummary(direct ? [direct] : cart.items)
  // 비회원 칸이 위에 있으니 비회원 확인을 먼저 둡니다. (틀린 첫 칸으로 옮길 때 순서)
  const errors = { ...(guest && validateGuest(buyer)), ...validate(form) }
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
    const wrong = Object.keys(errors).find((k) => errors[k])
    if (wrong) {
      setTimeout(() => document.getElementById(`order-${wrong}`)?.focus(), 0)
      return
    }

    setBusy(true)
    try {
      const order = await orderApi('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          items: summary.buyable.map((l) => ({ productId: l.product.id, option: l.option, qty: l.qty })),
          receiver: form,
          expectedTotal: summary.total,
          ...(guest && { guest: { ...buyer, name: buyer.name.trim(), phone: buyer.phone.trim() } }),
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

            {guest && (
              <section className="mk-panel mk-form">
                <div className="mk-shop__row">
                  <h2 className="mk-panel__title">비회원 주문</h2>
                  <Link href={loginHref} className="mk-link-btn">
                    회원이면 로그인하고 주문하기
                  </Link>
                </div>
                <p className="mk-form__hint">주문번호와 아래 비밀번호로 [주문조회]에서 주문을 보고 취소할 수 있어요.</p>
                {GUEST_FIELDS.map((f) => {
                  const key = `guest-${f.key}`
                  return (
                    <div key={key} className="mk-field">
                      <label htmlFor={`order-${key}`}>
                        {f.label} <span className="mk-req">*</span>
                      </label>
                      <input
                        id={`order-${key}`}
                        type={f.type ?? 'text'}
                        value={buyer[f.key]}
                        onChange={(e) => setBuyer({ ...buyer, [f.key]: e.target.value })}
                        placeholder={f.placeholder}
                        autoComplete={f.autoComplete}
                        inputMode={f.inputMode}
                        maxLength={f.type === 'password' ? 20 : undefined}
                        aria-invalid={Boolean(shown[key])}
                        aria-describedby={shown[key] ? `order-${key}-error` : undefined}
                      />
                      {shown[key] && (
                        <span id={`order-${key}-error`} className="mk-field__error">
                          {shown[key]}
                        </span>
                      )}
                    </div>
                  )
                })}
                <details className="mk-agree">
                  <summary>개인정보 수집·이용 안내 (비회원 주문)</summary>
                  <ul>
                    <li>수집 항목: 주문하시는 분 이름·연락처, 주문 조회 비밀번호(암호화해 저장), 받는 분 이름·연락처·주소</li>
                    <li>목적: 주문·결제 확인, 상품 배송, 주문 조회·취소, 문의 응대</li>
                    <li>보관 기간: 전자상거래법에 따라 주문·결제 기록 5년, 불만·분쟁 기록 3년 보관 후 파기</li>
                    <li>동의하지 않으면 비회원 주문을 할 수 없어요. 회원으로 주문할 수는 있어요.</li>
                  </ul>
                </details>
                <label className="mk-agree__check" htmlFor="order-guest-agreed">
                  <input
                    id="order-guest-agreed"
                    type="checkbox"
                    checked={buyer.agreed}
                    onChange={(e) => setBuyer({ ...buyer, agreed: e.target.checked })}
                    aria-invalid={Boolean(shown['guest-agreed'])}
                  />
                  <span>
                    비회원 주문을 위한 개인정보 수집·이용에 동의해요 <span className="mk-req">*</span>
                  </span>
                </label>
                {shown['guest-agreed'] && <span className="mk-field__error">{shown['guest-agreed']}</span>}
              </section>
            )}

            <section className="mk-panel mk-form">
              <div className="mk-shop__row">
                <h2 className="mk-panel__title">받는 분 정보</h2>
                {user && !form.name && (
                  <button type="button" className="mk-link-btn" onClick={() => setForm({ ...form, name: user.name })}>
                    내 이름 넣기
                  </button>
                )}
                {guest && buyer.name.trim() && !form.name && (
                  <button
                    type="button"
                    className="mk-link-btn"
                    onClick={() => setForm({ ...form, name: buyer.name.trim(), phone: form.phone || buyer.phone.trim() })}
                  >
                    주문하시는 분과 같아요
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

            {ORDERING_OPEN && <PaymentWidget customerKey={guest ? ANONYMOUS : customerKey} amount={summary.total} onReady={setWidgets} />}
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
