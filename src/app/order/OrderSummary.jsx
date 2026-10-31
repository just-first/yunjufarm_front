import { formatPrice } from '@/data/products.js'

// 장바구니·주문서 오른쪽의 결제 금액 상자입니다. 버튼은 children으로 받습니다.
export default function OrderSummary({ summary, children }) {
  return (
    <aside className="mk-panel mk-summary" aria-label="결제 금액">
      <h2>결제 금액</h2>
      <dl>
        <div>
          <dt>상품 금액</dt>
          <dd>{formatPrice(summary.subtotal)}</dd>
        </div>
        <div>
          <dt>배송비 ({summary.groups.filter((g) => g.subtotal > 0).length}곳 발송)</dt>
          <dd>{summary.shipping === 0 ? '무료' : formatPrice(summary.shipping)}</dd>
        </div>
        <div className="mk-summary__total">
          <dt>총 결제 금액</dt>
          <dd>{formatPrice(summary.total)}</dd>
        </div>
      </dl>
      {children}
    </aside>
  )
}
