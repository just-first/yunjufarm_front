import { requireUser } from '@/lib/auth/serverSession.js'
import PaymentConfirm from './PaymentConfirm.jsx'
import '../../market.css'

export const metadata = { title: '결제 확인', robots: { index: false } }

// 토스 결제창이 성공하면 이 주소로 돌아옵니다: ?paymentKey&orderId&amount&paymentType (+ from=cart)
// 여기서 서버에 승인을 요청해야 결제가 끝납니다. (승인 전에는 돈이 나가지 않습니다)
export default async function PaymentSuccessPage({ searchParams }) {
  const { paymentKey = '', orderId = '', amount = '', from } = await searchParams
  await requireUser(`/order/success?${new URLSearchParams({ paymentKey, orderId, amount, ...(from && { from }) })}`)
  return <PaymentConfirm paymentKey={paymentKey} orderId={orderId} amount={Number(amount)} fromCart={from === 'cart'} />
}
