'use client'

import { useCart } from './cart.js'

// 찜(하트) 버튼. 상품 카드 사진 위(overlay)나 상품 상세 구매 버튼 옆(labeled)에 씁니다.
// disabled: 생산자 센터 미리보기처럼 모양만 보여 줄 때
export default function WishButton({ productId, name, variant = 'overlay', disabled = false }) {
  const { wish, toggleWish } = useCart()
  const on = wish.includes(productId)

  return (
    <button
      type="button"
      className={`wish wish--${variant} ${on ? 'is-on' : ''}`}
      aria-pressed={on}
      disabled={disabled}
      aria-label={on ? `${name} 찜 해제` : `${name} 찜하기`}
      onClick={() => toggleWish(productId)}
    >
      <svg viewBox="0 0 24 24" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
      </svg>
      {variant === 'labeled' && <span>찜</span>}
    </button>
  )
}
