import Link from 'next/link'
import '../../market.css'

export const metadata = { title: '결제 실패', robots: { index: false } }

// 토스 결제창이 실패하거나 구매자가 취소하면 이 주소로 돌아옵니다: ?code&message&orderId
// 돈은 나가지 않았고, 만들어 둔 주문은 결제 대기로 남아 목록에 보이지 않습니다.
export default async function PaymentFailPage({ searchParams }) {
  const { code, message } = await searchParams
  const canceled = code === 'PAY_PROCESS_CANCELED' || code === 'USER_CANCEL'

  return (
    <div className="mk">
      <div className="mk-wrap mk-empty" role="alert">
        <p>{canceled ? '결제를 취소했어요.' : '결제를 완료하지 못했어요.'}</p>
        {!canceled && message && <p className="mk-form__hint">{String(message).slice(0, 200)}</p>}
        <p className="mk-form__hint">결제된 금액은 없어요. 장바구니에서 다시 주문할 수 있어요.</p>
        <Link href="/cart" className="mk-btn mk-btn--green" style={{ marginTop: 16 }}>
          장바구니로 가기
        </Link>
      </div>
    </div>
  )
}
