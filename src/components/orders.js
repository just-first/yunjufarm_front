// 주문·결제를 받을지. 토스페이먼츠 클라이언트 키(NEXT_PUBLIC_TOSS_CLIENT_KEY)가 있을 때만 엽니다.
// 꺼져 있으면 장바구니 담기만 되고, [바로 구매]·[주문하기]·주문서 제출은 '결제 준비 중'으로 막힙니다.
// 키를 넣거나 뺀 뒤에는 개발 서버·배포를 다시 시작해야 반영됩니다. (빌드할 때 들어가는 값)
export const TOSS_CLIENT_KEY = process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY ?? ''
export const ORDERING_OPEN = Boolean(TOSS_CLIENT_KEY)
// 결제위젯 연동 키(…_gck_…)면 결제위젯, API 개별 연동 키(…_ck_…)면 결제창 방식 (src/app/order/PaymentWidget.jsx)
export const TOSS_WIDGET = TOSS_CLIENT_KEY.includes('_gck_')

// 주문 상태별로 고객이 할 수 있는 일 (상태 이름은 src/lib/shop/orderView.js)
// - 입금 대기·결제 완료: 아직 보내기 전이라 바로 취소됩니다. (토스 결제 취소)
// - 배송 중·배송 완료: 받은 뒤라 반품 신청을 하고, 관리자가 확인 후 환불합니다.
export const CANCELABLE = ['입금 대기', '결제 완료']
export const RETURNABLE = ['배송 중', '배송 완료']
// - 배송 완료: 구매 확정을 누를 수 있습니다. 안 누르면 설정의 자동 구매확정 일수 뒤에 확정됩니다.
export const CONFIRMABLE = '배송 완료'
export const CLAIM_STATUSES = ['취소 완료', '반품 신청']

// 주문 API 호출. 실패하면 서버가 보낸 이유로 throw 합니다.
export async function orderApi(url, init) {
  const res = await fetch(url, init && { ...init, headers: { 'Content-Type': 'application/json' } })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(data.error ?? '요청을 처리하지 못했어요.'), { code: data.code, status: res.status })
  return data
}
