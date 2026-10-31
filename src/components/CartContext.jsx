'use client'

import { useEffect, useState } from 'react'
import { CartContext } from './cart.js'
import { read, write } from './storage.js'
import { ORDERS_KEY } from './orders.js'

const CART_KEY = 'yunju-cart'
const WISH_KEY = 'yunju-wish'

const sameLine = (a, b) => a.productId === b.productId && a.option === b.option

export function CartProvider({ children }) {
  const [items, setItems] = useState([])
  // 찜한 상품 id 목록 (최근에 찜한 것이 앞)
  const [wish, setWish] = useState([])
  // 저장된 장바구니를 불러오기 전에는 '비어 있음'으로 잘못 보이지 않도록 ready로 구분합니다.
  const [ready, setReady] = useState(false)

  // localStorage는 서버에 없으므로 화면이 뜬 뒤에 불러옵니다. (AuthContext와 같은 방식)
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    setItems(read(CART_KEY, []))
    setWish(read(WISH_KEY, []))
    setReady(true)
  }, [])

  const toggleWish = (productId) => {
    const next = wish.includes(productId) ? wish.filter((id) => id !== productId) : [productId, ...wish]
    setWish(next)
    write(WISH_KEY, next)
  }

  const save = (next) => {
    setItems(next)
    write(CART_KEY, next)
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
