'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useCart } from './cart.js'
import { flyToCart } from './cartFly.js'

const CartIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="9" cy="20" r="1.2" />
    <circle cx="18" cy="20" r="1.2" />
    <path d="M2 3h3l2.6 12.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.1L21 8H6" />
  </svg>
)

// 상품 카드 사진 아래 '담기' 버튼.
// 판매 단위가 하나면 바로 1개 담고, 여러 개면 단위를 고르러 상품 페이지로 보냅니다. 품절이면 누를 수 없습니다.
// onNavigate: 단위를 고르러 상품 페이지로 갈 때 부릅니다. (상추봇 레시피 창처럼 떠 있는 창을 닫을 때)
export default function CartAddButton({ product, soldOut = false, onNavigate }) {
  const cart = useCart()
  const [done, setDone] = useState(false)
  const options = product.options ?? [product.unit]

  if (soldOut) {
    return (
      <button type="button" className="cart-add" disabled>
        품절
      </button>
    )
  }

  if (options.length > 1 || !(product.price > 0)) {
    return (
      <Link href={`/products/${product.id}`} className="cart-add" aria-label={`${product.name} 단위 고르러 가기`} onClick={onNavigate}>
        <CartIcon />
        담기
      </Link>
    )
  }

  const add = (e) => {
    cart.add({ productId: product.id, option: options[0], qty: 1 })
    flyToCart(e.currentTarget) // 사진이 장바구니로 스르륵 들어갑니다 (src/components/cartFly.js)
    setDone(true)
    setTimeout(() => setDone(false), 1600)
  }

  return (
    <button type="button" className={`cart-add ${done ? 'is-done' : ''}`} onClick={add} aria-label={`${product.name} 장바구니에 담기`}>
      <CartIcon />
      <span aria-live="polite">{done ? '담았어요' : '담기'}</span>
    </button>
  )
}
