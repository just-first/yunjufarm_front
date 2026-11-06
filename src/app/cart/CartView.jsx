'use client'

import Link from 'next/link'
import { useCart } from '@/components/cart.js'
import { ORDERING_OPEN } from '@/components/orders.js'
import { useCartSummary } from '@/components/useCartSummary.js'
import { formatPrice } from '@/data/products.js'
import OrderSummary from '../order/OrderSummary.jsx'

export default function CartView() {
  const { items, ready: cartReady, setQty, remove } = useCart()
  const { summary, ready: infoReady, failed } = useCartSummary(items)
  const ready = cartReady && infoReady
  const overStock = summary.buyable.some((l) => l.qty > l.stock)

  return (
    <div className="mk">
      <div className="mk-wrap mk-shop">
        <h1 className="mk-shop__title">장바구니</h1>

        {!ready ? (
          <p className="mk-empty">장바구니를 불러오고 있어요…</p>
        ) : failed ? (
          <p className="mk-empty">상품 정보를 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.</p>
        ) : summary.lines.length === 0 ? (
          <div className="mk-empty">
            <p>장바구니가 비어 있어요.</p>
            <Link href="/#season" className="mk-btn mk-btn--green" style={{ marginTop: 16 }}>
              이달의 제철상품 보기
            </Link>
          </div>
        ) : (
          <div className="mk-shop__layout">
            <div className="mk-shop__main">
              <p className="mk-shop__hint">
                생산자마다 따로 보내드려요. 배송비와 무료배송 기준은 생산자마다 달라요.
              </p>
              {summary.groups.map((g) => (
                <section key={g.id} className="mk-panel mk-group" aria-label={`${g.name} 상품`}>
                  <header className="mk-group__head">
                    <strong>{g.name}</strong>
                    <span>
                      배송비 {g.shipping === 0 ? '무료' : formatPrice(g.shipping)}
                      {g.shipping > 0 && g.freeOver != null && ` · ${formatPrice(g.freeOver - g.subtotal)} 더 담으면 무료`}
                    </span>
                  </header>
                  <ul className="mk-lines">
                    {g.lines.map((l) => (
                      <li key={l.key} className={l.soldOut ? 'is-soldout' : ''}>
                        <Link href={`/products/${l.product.id}`} className="mk-lines__img" tabIndex={-1} aria-hidden="true">
                          {l.product.image && <img src={l.product.image} alt="" />}
                        </Link>
                        <div className="mk-lines__info">
                          <Link href={`/products/${l.product.id}`}>
                            <strong>{l.product.name}</strong>
                          </Link>
                          <span>
                            {l.option} · {l.unitPrice ? formatPrice(l.unitPrice) : '가격 미정'}
                          </span>
                          {l.unavailable ? (
                            <span className="mk-field__error">지금은 판매하지 않아 주문에서 빠져요.</span>
                          ) : (
                            l.soldOut && <span className="mk-field__error">품절되어 주문에서 빠져요.</span>
                          )}
                          {!l.soldOut && l.qty > l.stock && <span className="mk-field__error">최대 {l.stock}개까지 주문할 수 있어요.</span>}
                        </div>
                        <div className="mk-stepper mk-stepper--sm" role="group" aria-label={`${l.product.name} 수량`}>
                          <button type="button" aria-label="수량 줄이기" disabled={l.qty <= 1} onClick={() => setQty(l, l.qty - 1)}>
                            −
                          </button>
                          <output aria-live="polite">{l.qty}</output>
                          <button type="button" aria-label="수량 늘리기" disabled={l.unavailable || l.qty >= l.stock} onClick={() => setQty(l, l.qty + 1)}>
                            +
                          </button>
                        </div>
                        <strong className="mk-lines__total">{l.unavailable ? '판매 중지' : l.soldOut ? '품절' : formatPrice(l.total)}</strong>
                        <button type="button" className="mk-lines__remove" aria-label={`${l.product.name} ${l.option} 삭제`} onClick={() => remove(l)}>
                          ×
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>

            <OrderSummary summary={summary}>
              {!ORDERING_OPEN ? (
                <>
                  <button type="button" className="mk-btn mk-btn--green mk-submit" disabled>
                    결제 준비 중이에요
                  </button>
                  <p className="mk-form__hint">담아 둔 상품은 저장돼요. 결제 기능이 연결되면 바로 주문할 수 있어요.</p>
                </>
              ) : overStock ? (
                <button type="button" className="mk-btn mk-btn--green mk-submit" disabled>
                  수량을 확인해 주세요
                </button>
              ) : summary.buyable.length > 0 ? (
                <Link href="/order" className="mk-btn mk-btn--green mk-submit">
                  {formatPrice(summary.total)} 주문하기
                </Link>
              ) : (
                <button type="button" className="mk-btn mk-btn--green mk-submit" disabled>
                  주문할 수 있는 상품이 없어요
                </button>
              )}
            </OrderSummary>
          </div>
        )}
      </div>
    </div>
  )
}
