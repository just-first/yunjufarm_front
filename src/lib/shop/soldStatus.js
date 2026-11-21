// 판매로 세는 주문 상태. 손님 화면 정렬(판매·재구매 순)과 관리자 화면(30일 판매, 상점 매출, 매출 분석)이 같이 씁니다.
// 결제 전(pending)·취소(cancelled)만 빼고, 반품·분쟁 중인 주문은 결과가 나올 때까지 판매로 둡니다.
// (전액 환불되면 주문이 cancelled로 바뀌어 빠집니다.)
export const SOLD_STATUSES = ['paid', 'preparing', 'shipping', 'delivered', 'confirmed', 'refund_requested', 'disputed']

export const isSold = (status) => SOLD_STATUSES.includes(status)
