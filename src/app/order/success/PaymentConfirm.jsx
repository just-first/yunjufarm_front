'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCart } from '@/components/cart.js'
import { orderApi } from '@/components/orders.js'

// 결제 승인을 요청하고, 장바구니에서 주문했으면 주문한 상품을 장바구니에서 뺀 뒤 주문 완료 화면으로 갑니다.
export default function PaymentConfirm({ paymentKey, orderId, amount, fromCart }) {
  const router = useRouter()
  const cart = useCart()
  const started = useRef(false)
  const [order, setOrder] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (started.current) return
    started.current = true
    orderApi('/api/payments/confirm', { method: 'POST', body: JSON.stringify({ paymentKey, orderId, amount }) })
      .then(() => orderApi(`/api/orders/${encodeURIComponent(orderId)}`))
      .then((data) => setOrder(data.order))
      .catch((err) => setError(err.message))
  }, [paymentKey, orderId, amount])

  // 장바구니를 다 불러온 뒤에 빼야 다른 상품이 지워지지 않습니다.
  useEffect(() => {
    if (!order) return
    if (fromCart) {
      if (!cart.ready) return
      cart.removeLines(order.items.filter((it) => it.productId).map((it) => ({ productId: it.productId, option: it.option })))
    }
    router.replace(`/order/complete?id=${encodeURIComponent(order.id)}`)
    // cart 전체가 아니라 준비 여부만 보면 됩니다. (빼고 나면 items가 바뀌어 다시 돌지 않게)
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [order, cart.ready])

  if (error) {
    return (
      <div className="mk">
        <div className="mk-wrap mk-empty" role="alert">
          <p>결제를 마치지 못했어요. {error}</p>
          <p className="mk-form__hint">결제된 금액이 있다면 자동으로 취소돼요.</p>
          <Link href={fromCart ? '/cart' : '/'} className="mk-btn mk-btn--green" style={{ marginTop: 16 }}>
            {fromCart ? '장바구니로 돌아가기' : '쇼핑 계속하기'}
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="mk">
      <p className="mk-empty" role="status">
        결제를 확인하고 있어요. 창을 닫지 말고 잠시만 기다려 주세요…
      </p>
    </div>
  )
}
