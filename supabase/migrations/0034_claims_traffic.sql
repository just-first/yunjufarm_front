-- 반품·교환 처리 단계와 유입 경로 분석에 필요한 칸.
-- 코드는 이 마이그레이션이 적용되기 전에도 깨지지 않게 되어 있습니다(새 기능만 '적용 필요'로 막힘).
-- 모두 add column if not exists라 여러 번 실행해도 안전합니다.

-- 1) 반품·교환: 판매자 의견, 회수 송장
alter table public.refunds
  add column if not exists seller_decision text,
  add column if not exists seller_note text,
  add column if not exists seller_decided_at timestamptz,
  add column if not exists return_carrier text,
  add column if not exists return_tracking_no text;

do $$ begin
  alter table public.refunds add constraint refunds_seller_decision_check check (seller_decision in ('agree', 'reject'));
exception when duplicate_object then null; end $$;

comment on column public.refunds.seller_decision is '판매자 의견: agree(동의) / reject(거절). 최종 환불·거절은 관리자가 합니다.';
comment on column public.refunds.return_tracking_no is '반품 회수 송장번호 (판매자 또는 관리자가 입력)';

-- 2) 유입 경로: 광고·공유 링크의 utm_source, 주문이 어느 방문에서 왔는지
alter table public.site_visits add column if not exists utm_source text;
comment on column public.site_visits.utm_source is '처음 들어온 주소의 ?utm_source= 값 (소문자, 40자까지)';

alter table public.order_groups add column if not exists visit_key text;
comment on column public.order_groups.visit_key is '주문한 사람의 그날 방문 키 (site_visits.day + visitor). 유입 경로별 주문 수를 셀 때만 씁니다.';
create index if not exists order_groups_visit_key_idx on public.order_groups (visit_key);
