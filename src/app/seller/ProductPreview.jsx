'use client'

import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import ProductDetailView from '@/app/products/[id]/ProductDetailView.jsx'

// 생산자 센터의 '상품 페이지 미리보기'. 실제 상품 페이지 화면(ProductDetailView)을 화면 전체에 띄웁니다.
// 값은 productPreview.js가 저장 전 폼 값으로 만듭니다. 생산자 센터 스타일(.mk)이 섞이지 않게 body에 직접 그립니다.

export default function ProductPreview({ page, onClose }) {
  const closeRef = useRef(null)

  useEffect(() => {
    // 레시피 창이 열려 있으면 Esc는 레시피 창만 닫습니다.
    const onKey = (e) => e.key === 'Escape' && !document.querySelector('.modal-backdrop') && onClose()
    document.addEventListener('keydown', onKey)
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = before
    }
  }, [onClose])

  return createPortal(
    <div className="mk-pv" role="dialog" aria-modal="true" aria-labelledby="mk-pv-title">
      <div className="mk-pv__bar">
        <div>
          <strong id="mk-pv-title">상품 페이지 미리보기</strong>
          <span>손님에게 이렇게 보여요. 저장해야 실제 상품 페이지에 반영돼요.</span>
        </div>
        <button ref={closeRef} type="button" className="mk-pv__close" onClick={onClose}>
          닫고 계속 고치기
        </button>
      </div>
      <ProductDetailView {...page} preview />
    </div>,
    document.body,
  )
}
