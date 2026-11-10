-- 0012에서 쓸 enum 값을 먼저 추가한다.
--
-- ALTER TYPE ... ADD VALUE로 넣은 값은 같은 트랜잭션 안에서 쓸 수 없다.
-- 그래서 값을 쓰는 0012와 파일을 나눈다. SQL Editor로 적용할 때도 이 파일을 먼저 따로 실행한다.

-- 결제 대기. 토스페이먼츠는 결제를 요청하기 전에 주문번호(orderId)가 있어야 하므로
-- 주문을 먼저 만들고, 결제 승인이 끝나면 paid로 바꾼다.
alter type public.order_status add value if not exists 'pending' before 'paid';

-- 입점 반려. 반려 사유는 seller_profiles.rejected_reason에 남긴다.
alter type public.seller_status add value if not exists 'rejected';

-- 토스 결제위젯의 휴대폰 결제
alter type public.payment_method add value if not exists 'mobile';
