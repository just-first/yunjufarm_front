import PaymentConfirm from './PaymentConfirm.jsx'
import '../../market.css'

export const metadata = { title: '결제 확인', robots: { index: false } }

// 토스 결제창이 성공하면 이 주소로 돌아옵니다: ?paymentKey&orderId&amount&paymentType (+ from=cart)
// 여기서 서버에 승인을 요청해야 결제가 끝납니다. (승인 전에는 돈이 나가지 않습니다)
// 본인 주문인지는 승인 API가 확인합니다. (회원은 로그인 세션, 비회원은 주문 쿠키)
export default async function PaymentSuccessPage({ searchParams }) {
  const { paymentKey = '', orderId = '', amount = '', from } = await searchParams
  return <PaymentConfirm paymentKey={paymentKey} orderId={orderId} amount={Number(amount)} fromCart={from === 'cart'} />
}
