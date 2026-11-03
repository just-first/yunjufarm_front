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

// 새로 담는 줄마다 붙이는 식별자(lineId). 지웠다가 같은 상품을 다시 담으면 다른 줄로 구분됩니다.
// 서버는 이 칸을 무시하고 저장하므로 비로그인 장바구니에서만 의미가 있습니다.
let lineSeq = 0
const newLineId = () => `${Date.now().toString(36)}-${(lineSeq++).toString(36)}-${Math.random().toString(36).slice(2, 8)}`

// 같은 줄인지: lineId가 있으면 lineId로, 없으면(이전 버전에서 담은 줄) 상품·단위로 봅니다.
const sameEntry = (a, b) => (a.lineId || b.lineId ? a.lineId === b.lineId : sameLine(a, b))

// cart에서 taken(이미 서버로 옮긴 줄)을 그 수량만큼 뺍니다.
// 그 뒤에 더 담은 수량, 지웠다가 다시 담은 줄(새 lineId)은 남습니다.
const withoutLines = (cart, taken) =>
  cart.flatMap((it) => {
    const t = taken.find((x) => sameEntry(x, it))
    if (!t) return [it]
    const qty = it.qty - t.qty
    return qty > 0 ? [{ ...it, qty }] : []
  })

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
  // 서버 저장은 한 번에 하나씩 보냅니다. 보내는 중에 또 바뀌면 마지막 상태만 기다렸다가 이어서 보냅니다.
  // (동시에 보내면 서버에 늦게 도착한 옛 장바구니가 최종 저장값이 될 수 있습니다)
  // 대기열은 계정(owner)마다 새로 만듭니다. 계정이 바뀌면 이전 계정의 남은 변경·늦은 응답은 버립니다.
  // (안 그러면 A 계정의 변경이 B 계정 세션으로 저장됩니다)
  const saveQueue = useRef({ owner: null, busy: false, pending: null })
  // 저장에 실패하면 화면 아래에 잠깐 알립니다.
  const [saveError, setSaveError] = useState('')

  useEffect(() => {
    if (!saveError) return
    const timer = setTimeout(() => setSaveError(''), 4000)
    return () => clearTimeout(timer)
  }, [saveError])

  useEffect(() => {
    saveQueue.current = { owner: userId, busy: false, pending: null }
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
      // 기다리는 사이 계정이 바뀌면(로그아웃·다른 계정 로그인) 다음 요청을 보내지 않고 멈춥니다.
      // 요청은 그때의 로그인 쿠키로 가므로, 안 그러면 A의 장바구니·찜을 B 계정에 저장합니다.
      // 비로그인 때 담은 장바구니는 서버 장바구니 뒤에 붙입니다(같은 상품·단위는 수량을 합칩니다).
      let cart
      try {
        cart = (await api('/api/cart')).items
        if (!active) return
        // 합치기 직전에 다시 읽습니다. 멈춘 이전 작업이 비우지 않은 장바구니를 이 계정이 이어받습니다.
        const local = read(CART_KEY, [])
        if (local.length) {
          cart = (await api('/api/cart', { method: 'PUT', body: JSON.stringify({ items: [...cart, ...local] }) })).items
          // 보낸 때의 계정에 이미 저장됐으니 계정이 바뀌었어도 옮긴 줄은 뺍니다. (다음 계정에 또 합치지 않게)
          // 응답을 기다리는 사이 로그아웃하고 새로 담은 상품은 남깁니다.
          const rest = withoutLines(read(CART_KEY, []), local)
          write(CART_KEY, rest)
          if (!active) {
            // 지금 비회원이면 화면도 남은 장바구니로 맞춥니다. (안 그러면 다음 저장 때 옮긴 줄이 되살아납니다)
            if (saveQueue.current.owner === null) setItems(rest)
            return
          }
        }
      } catch {
        if (!active) return
        cart = read(CART_KEY, [])
      }

      let ids = []
      try {
        const oldWish = read(WISH_KEY, [])
        for (const productId of oldWish.slice().reverse()) {
          await api('/api/wishlist', { method: 'POST', body: JSON.stringify({ productId, on: true }) }).catch(() => null)
          if (!active) return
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
    const queue = saveQueue.current
    // 계정이 바뀌는 중이면(이전 화면에서 누른 것) 저장하지 않습니다.
    if (queue.owner !== userId) return
    queue.pending = next
    flushSaves(queue)
  }

  const flushSaves = async (queue) => {
    if (queue.busy) return
    queue.busy = true
    // 기다리는 사이 계정이 바뀌면 대기열이 새것으로 바뀝니다. 그때부터는 아무것도 보내거나 반영하지 않습니다.
    const stale = () => saveQueue.current !== queue
    while (queue.pending && !stale()) {
      const body = queue.pending
      queue.pending = null
      try {
        const data = await api('/api/cart', { method: 'PUT', body: JSON.stringify({ items: body }) })
        if (stale()) break
        // 기다리는 변경이 있으면 그걸 보낸 결과로 맞춥니다. (화면이 잠깐 옛 값으로 돌아가지 않게)
        if (!queue.pending) setItems(data.items)
      } catch (error) {
        if (stale()) break
        if (queue.pending) continue
        setSaveError(`장바구니를 저장하지 못했어요. ${error.message}`)
        // 실제로 저장된 장바구니로 되돌립니다. 그것도 못 읽으면 화면 값을 그대로 둡니다.
        const saved = await api('/api/cart').catch(() => null)
        if (saved && !queue.pending && !stale()) setItems(saved.items)
      }
    }
    queue.busy = false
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
    // 응답이 오기 전에 계정이 바뀌면 이전 계정의 찜 목록으로 덮어쓰지 않습니다.
    const queue = saveQueue.current
    api('/api/wishlist', { method: 'POST', body: JSON.stringify({ productId, on }) })
      .then((data) => saveQueue.current === queue && setWish(data.ids))
      .catch(() => saveQueue.current === queue && setWish(before))
    return true
  }

  const add = ({ productId, option, qty }) => {
    const found = items.find((it) => sameLine(it, { productId, option }))
    save(
      found
        ? items.map((it) => (it === found ? { ...it, qty: it.qty + qty } : it))
        : [...items, { productId, option, qty, lineId: newLineId() }],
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
      {saveError && (
        <div className="toast" role="alert">
          {saveError}
        </div>
      )}
    </CartContext.Provider>
  )
}
