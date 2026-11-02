-- 관리자 상품 관리(숨김·신고 처리)에 필요한 칸을 더한다.
--
-- products.hidden_reason: 관리자가 숨긴 이유. 값이 있으면 생산자가 직접 판매로 되돌릴 수 없고,
--   관리자가 숨김을 풀 때 비운다. 생산자가 스스로 숨긴 상품은 비어 있다.
-- report_status 'dismissed': 신고를 살펴봤지만 문제가 없어 그대로 둔 것(기각). resolved는 조치한 것.
alter table public.products add column if not exists hidden_reason text;
alter type public.report_status add value if not exists 'dismissed';
