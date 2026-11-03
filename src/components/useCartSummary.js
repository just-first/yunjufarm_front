'use client'

import { useEffect, useState } from 'react'
import { summarize } from '@/lib/shop/cartSummary.js'

// 장바구니·주문서 줄의 가격·재고·배송비를 DB 상품 정보로 계산합니다.
// 담긴 상품이 바뀌면 /api/cart/products에서 다시 읽습니다. (가격·재고는 저장하지 않음)
// @returns {{ summary, ready, failed }} ready가 false면 상품 정보를 읽는 중, failed면 읽지 못한 것입니다.
export function useCartSummary(items) {
  const slugs = [...new Set(items.map((it) => it.productId))].sort()
  const key = slugs.join(',')
  // fetched: 이미 물어본 slug들 (판매하지 않는 상품이면 products에 없습니다)
  const [loaded, setLoaded] = useState({ fetched: [], products: {}, failed: false })

  // 줄을 지워서 상품이 줄어든 경우는 이미 아는 정보로 계산하고, 새 상품이 있을 때만 다시 읽습니다.
  const ready = slugs.every((s) => loaded.fetched.includes(s))

  useEffect(() => {
    if (!key || ready) return
    let active = true
    fetch(`/api/cart/products?ids=${encodeURIComponent(key)}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error())))
      .then((data) => active && setLoaded({ fetched: key.split(','), products: data.products ?? {}, failed: false }))
      .catch(() => active && setLoaded((prev) => ({ ...prev, failed: true })))
    return () => {
      active = false
    }
    // ready는 key와 loaded에서 나오는 값이라 key가 바뀔 때만 다시 읽으면 됩니다.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return {
    summary: summarize(ready ? items : [], loaded.products),
    ready: ready || loaded.failed,
    failed: !ready && loaded.failed,
  }
}
