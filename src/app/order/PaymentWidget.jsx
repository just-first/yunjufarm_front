'use client'

import { useEffect, useRef, useState } from 'react'
import { loadTossPayments } from '@tosspayments/tosspayments-sdk'
import { TOSS_CLIENT_KEY, TOSS_WIDGET } from '@/components/orders.js'

// 토스페이먼츠 결제 수단 선택. 키 종류에 따라 두 방식 중 하나로 동작합니다.
// - 결제위젯 연동 키(test_gck_/live_gck_): 토스가 그리는 위젯에서 수단·약관을 고릅니다.
//   어떤 수단이 보일지는 토스 상점관리자의 결제 UI 설정을 따릅니다.
// - API 개별 연동 키(test_ck_/live_ck_): 아래 버튼에서 수단을 고르고 토스 결제창이 뜹니다.
//   간편결제(토스페이·카카오페이·네이버페이 등)는 '카드·간편결제' 결제창 안에서 고릅니다.
// 시크릿 키(TOSS_SECRET_KEY)도 같은 종류(gsk / sk)여야 승인됩니다.
//
// onReady(payer): 결제 요청에 쓸 객체를 넘깁니다. { setAmount({currency, value}), requestPayment(params) }
// params는 위젯 requestPayment와 같은 모양(orderId, orderName, successUrl, failUrl, customer…)입니다.

const METHODS = [
  ['CARD', '카드·간편결제', '신용·체크카드, 토스페이·카카오페이·네이버페이 등'],
  ['TRANSFER', '계좌이체', '내 계좌에서 바로 이체'],
  ['VIRTUAL_ACCOUNT', '가상계좌(무통장입금)', '발급된 계좌로 24시간 안에 입금'],
  ['MOBILE_PHONE', '휴대폰 결제', '휴대폰 요금과 함께 청구'],
]

// 결제창 방식에서 수단별로 넘길 추가 옵션
const METHOD_OPTIONS = {
  CARD: { card: { flowMode: 'DEFAULT', useEscrow: false, useCardPoint: false, useAppCardOnly: false } },
  TRANSFER: { transfer: { cashReceipt: { type: '소득공제' }, useEscrow: false } },
  VIRTUAL_ACCOUNT: { virtualAccount: { cashReceipt: { type: '소득공제' }, useEscrow: false, validHours: 24 } },
  MOBILE_PHONE: {},
}

export default function PaymentWidget(props) {
  return TOSS_WIDGET ? <WidgetMode {...props} /> : <WindowMode {...props} />
}

function PaySection({ error, children }) {
  return (
    <section className="mk-panel mk-pay">
      <h2 className="mk-panel__title">결제 방법</h2>
      {error && (
        <p className="mk-field__error" role="alert">
          {error}
        </p>
      )}
      {children}
    </section>
  )
}

function WidgetMode({ customerKey, amount, onReady }) {
  const widgetsRef = useRef(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const rendered = []
    ;(async () => {
      try {
        const toss = await loadTossPayments(TOSS_CLIENT_KEY)
        const widgets = toss.widgets({ customerKey })
        await widgets.setAmount({ currency: 'KRW', value: amount })
        if (!active) return
        rendered.push(
          await widgets.renderPaymentMethods({ selector: '#payment-method', variantKey: 'DEFAULT' }),
          await widgets.renderAgreement({ selector: '#payment-agreement', variantKey: 'AGREEMENT' }),
        )
        if (!active) return
        widgetsRef.current = widgets
        onReady(widgets)
      } catch (err) {
        console.error('[toss] 결제위젯을 띄우지 못했습니다', err)
        if (active) setError('결제 수단을 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.')
      }
    })()
    return () => {
      active = false
      // 개발 모드(StrictMode)에서 두 번 그려지지 않게 지웁니다.
      for (const w of rendered) w?.destroy?.().catch?.(() => {})
      widgetsRef.current = null
    }
    // 위젯은 한 번만 띄우고, 금액은 아래 effect가 바꿉니다.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [customerKey])

  useEffect(() => {
    widgetsRef.current?.setAmount({ currency: 'KRW', value: amount }).catch(() => {})
  }, [amount])

  return (
    <PaySection error={error}>
      <div id="payment-method" />
      <div id="payment-agreement" />
    </PaySection>
  )
}

function WindowMode({ customerKey, amount, onReady }) {
  const [method, setMethod] = useState('CARD')
  const [error, setError] = useState('')
  // 결제 요청 때 최신 값을 읽도록 ref에 둡니다. (onReady는 한 번만 부릅니다)
  const state = useRef({ method, amount })
  state.current.method = method

  useEffect(() => {
    state.current.amount = amount
  }, [amount])

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const toss = await loadTossPayments(TOSS_CLIENT_KEY)
        const payment = toss.payment({ customerKey })
        if (!active) return
        onReady({
          setAmount: async ({ value }) => {
            state.current.amount = value
          },
          requestPayment: (params) => {
            const m = state.current.method
            return payment.requestPayment({
              ...params,
              method: m,
              amount: { currency: 'KRW', value: state.current.amount },
              ...METHOD_OPTIONS[m],
            })
          },
        })
      } catch (err) {
        console.error('[toss] 결제창을 준비하지 못했습니다', err)
        if (active) setError('결제를 준비하지 못했어요. 잠시 뒤 새로고침해 주세요.')
      }
    })()
    return () => {
      active = false
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [customerKey])

  return (
    <PaySection error={error}>
      {METHODS.map(([value, label, hint]) => (
        <label key={value} className="mk-pay__option">
          <input type="radio" name="pay-method" value={value} checked={method === value} onChange={() => setMethod(value)} />
          <span>
            <strong>{label}</strong>
            <small>{hint}</small>
          </span>
        </label>
      ))}
      <small style={{ color: 'var(--mk-muted)' }}>결제하기를 누르면 토스페이먼츠 결제창이 열려요. 약관 동의도 결제창에서 받아요.</small>
    </PaySection>
  )
}
