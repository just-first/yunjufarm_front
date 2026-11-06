'use client'

import { useEffect, useRef, useState } from 'react'
import { loadTossPayments } from '@tosspayments/tosspayments-sdk'
import { TOSS_CLIENT_KEY } from '@/components/orders.js'

// 토스페이먼츠 결제위젯. 카드·계좌이체·가상계좌·간편결제(토스페이·카카오페이·네이버페이 등)·휴대폰 결제를
// 토스가 그리는 화면에서 고릅니다. 어떤 수단이 보일지는 토스 상점관리자의 결제 UI 설정을 따릅니다.
//
// onReady(widgets): 위젯이 뜨면 결제 요청에 쓸 객체를 넘깁니다. amount가 바뀌면 금액도 바꿉니다.
export default function PaymentWidget({ customerKey, amount, onReady }) {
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
    <section className="mk-panel mk-pay">
      <h2 className="mk-panel__title">결제 방법</h2>
      {error && (
        <p className="mk-field__error" role="alert">
          {error}
        </p>
      )}
      <div id="payment-method" />
      <div id="payment-agreement" />
    </section>
  )
}
