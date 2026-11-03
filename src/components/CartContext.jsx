'use client'

import { useEffect, useRef, useState } from 'react'
import { CartContext } from './cart.js'
import { useAuth } from './auth.js'
import { read, write } from './storage.js'
import { ORDERS_KEY } from './orders.js'

// 장바구니·찜.
// - 로그인한 회원: 서버(/api/cart, /api/wishlist)에 저장합니다. 다른 기기에서도 이어집니다.
// - 비로그인: 장바구니는 브라우저(localStorage)에 두었다가 로그인하면 서버 장바구니에 합칩니다.
//   찜은 로그인한 회원만 할 수 있습니다(누르면 로그인 창).
// 가격·재고·배송비는 여기서 다루지 않고 화면이 useCartSummary로 그때그때 계산합니다.

const CART_KEY = 'yunju-cart'
// 예전(서버 연결 전) 브라우저 찜. 로그인하면 서버로 옮기고 지웁니다.
const WISH_KEY = 'yunju-wish'

const sameLine = (a, b) => a.productId === b.productId && a.option === b.option

const api = async (url, init) => {
  const res = await fetch(url, init && { ...init, headers: { 'Content-Type': 'application/json' } })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? '요청을 처리하지 못했어요.')
  return data
}

export function CartProvider({ children }) {
  const { user, authReady, openModal } = useAuth()
  const userId = user?.id ?? null
  const [items, setItems] = useState([])
  // 찜한 상품 id(slug) 목록 (최근에 찜한 것이 앞)
  const [wish, setWish] = useState([])
  // 저장된 장바구니를 불러오기 전에는 '비어 있음'으로 잘못 보이지 않도록 ready로 구분합니다.
  const [ready, setReady] = useState(false)
  // 서버 저장이 여러 번 겹치면 마지막 요청의 결과만 반영합니다.
  const saveSeq = useRef(0)

  useEffect(() => {
    if (!authReady) return
    let active = true

    if (!userId) {
      // oxlint-disable-next-line react/set-state-in-effect
      setItems(read(CART_KEY, []))
      setWish([])
      setReady(true)
      return
    }

    setReady(false)
    ;(async () => {
      // 비로그인 때 담은 장바구니는 서버 장바구니 뒤에 붙입니다(같은 상품·단위는 수량을 합칩니다).
      const local = read(CART_KEY, [])
      let cart
      try {
        cart = (await api('/api/cart')).items
        if (local.length) {
          cart = (await api('/api/cart', { method: 'PUT', body: JSON.stringify({ items: [...cart, ...local] }) })).items
          write(CART_KEY, [])
        }
      } catch {
        cart = local
      }

      let ids = []
      try {
        const oldWish = read(WISH_KEY, [])
        for (const productId of oldWish.slice().reverse()) {
          await api('/api/wishlist', { method: 'POST', body: JSON.stringify({ productId, on: true }) }).catch(() => null)
        }
        if (oldWish.length) write(WISH_KEY, [])
        ids = (await api('/api/wishlist')).ids
      } catch {
        // 찜을 못 불러오면 빈 하트로 보여 줍니다.
      }

      if (!active) return
      setItems(cart)
      setWish(ids)
      setReady(true)
    })()

    return () => {
      active = false
    }
  }, [authReady, userId])

  const save = (next) => {
    setItems(next)
    if (!userId) {
      write(CART_KEY, next)
      return
    }
    const seq = ++saveSeq.current
    api('/api/cart', { method: 'PUT', body: JSON.stringify({ items: next }) })
      .then((data) => seq === saveSeq.current && setItems(data.items))
      .catch(() => null)
  }

  /** 찜하기·풀기. 비로그인이면 로그인 창을 띄우고 false를 돌려줍니다. */
  const toggleWish = (productId) => {
    if (!userId) {
      openModal('login')
      return false
    }
    const on = !wish.includes(productId)
    const before = wish
    setWish(on ? [productId, ...wish] : wish.filter((id) => id !== productId))
    api('/api/wishlist', { method: 'POST', body: JSON.stringify({ productId, on }) })
      .then((data) => setWish(data.ids))
      .catch(() => setWish(before))
    return true
  }

  const add = ({ productId, option, qty }) => {
    const found = items.find((it) => sameLine(it, { productId, option }))
    save(
      found
        ? items.map((it) => (it === found ? { ...it, qty: it.qty + qty } : it))
        : [...items, { productId, option, qty }],
    )
  }

  const setQty = (line, qty) => save(items.map((it) => (sameLine(it, line) ? { ...it, qty: Math.max(1, qty) } : it)))

  const remove = (line) => save(items.filter((it) => !sameLine(it, line)))

  // 주문을 저장합니다. 장바구니에서 주문했으면 주문한 상품을 장바구니에서 뺍니다. (바로 구매는 장바구니를 건드리지 않습니다)
  // 주문·결제는 아직 브라우저에 저장합니다(주문 기능을 서버로 옮길 때 바꿉니다).
  const placeOrder = (order, { fromCart }) => {
    write(ORDERS_KEY, [order, ...read(ORDERS_KEY, [])])
    if (fromCart) save(items.filter((it) => !order.items.some((o) => sameLine(it, o))))
  }

  const count = items.reduce((sum, it) => sum + it.qty, 0)

  return (
    <CartContext.Provider value={{ items, ready, count, add, setQty, remove, placeOrder, wish, toggleWish }}>
      {children}
    </CartContext.Provider>
  )
}
