-- 부가세 신고 자료 · 토스 지급대행 · 판매자 알림에 쓸 칸을 더합니다.
-- 기존 칸은 바꾸거나 지우지 않고 추가만 합니다. 새 칸은 모두 비어 있거나 기본값이 있어, 지금 코드는 그대로 돌아갑니다.
-- 지난 주문·결제의 빈 칸은 나중에 채웁니다. (주문 상품은 상품의 구분, 현금영수증은 payments.raw의 토스 응답에서)
-- 적용: Supabase 대시보드 → SQL Editor에 이 파일 전체를 붙여 넣고 Run. 여러 번 실행해도 안전합니다.

-- ── 과세 · 면세 ─────────────────────────────────────────────
-- 손질하지 않은 농산물은 면세, 주스·농축액 같은 가공품은 과세입니다.
-- 잘못된 기본값은 신고 자료를 조용히 틀리게 하므로 기본값을 두지 않습니다. 비어 있으면 '미지정'입니다.
alter table public.products
  add column if not exists tax_type text check (tax_type in ('taxable', 'tax_free'));
comment on column public.products.tax_type is '부가세 구분: taxable 과세 · tax_free 면세. null이면 미지정(관리자 상품 관리에서 모아 봄).';

-- 주문할 때 상품의 구분을 복사합니다. 상품명·가격처럼 주문 시점 값으로 고정해, 나중에 상품을 고쳐도 지난 신고 자료는 그대로입니다.
alter table public.order_items
  add column if not exists tax_type text check (tax_type in ('taxable', 'tax_free'));
comment on column public.order_items.tax_type is '주문 시점의 products.tax_type 복사본. null이면 미지정.';

-- ── 현금영수증 ──────────────────────────────────────────────
-- 결제 승인 때 토스 응답의 cashReceipt에서 채웁니다. 카드·휴대폰 결제처럼 현금영수증이 없으면 비어 있습니다.
alter table public.payments
  add column if not exists cash_receipt_type   text check (cash_receipt_type in ('소득공제', '지출증빙')),
  add column if not exists cash_receipt_amount int  check (cash_receipt_amount >= 0);
comment on column public.payments.cash_receipt_type   is '현금영수증 종류(토스 cashReceipt.type). 발급하지 않았으면 null.';
comment on column public.payments.cash_receipt_amount is '현금영수증 발급 금액(토스 cashReceipt.amount).';

-- ── 토스 지급대행 ───────────────────────────────────────────
-- 지급대행 계약 전에는 비어 있습니다. 판매자를 토스에 셀러로 등록하면 토스가 준 id와 상태를 둡니다.
alter table public.seller_profiles
  add column if not exists toss_seller_id      text unique,
  add column if not exists payout_status       text check (payout_status in ('APPROVAL_REQUIRED', 'PARTIALLY_APPROVED', 'KYC_REQUIRED', 'APPROVED')),
  add column if not exists payout_registered_at timestamptz;
comment on column public.seller_profiles.toss_seller_id is '토스 지급대행 셀러 id. 등록 전이면 null.';
comment on column public.seller_profiles.payout_status  is '토스 셀러 상태. PARTIALLY_APPROVED는 주 1천만 원 미만, APPROVED는 제한 없이 송금 가능.';

alter table public.settlements
  add column if not exists payout_id           text unique,
  add column if not exists payout_status       text check (payout_status in ('REQUESTED', 'IN_PROGRESS', 'COMPLETED', 'FAILED', 'CANCELED')),
  add column if not exists payout_requested_at timestamptz,
  add column if not exists payout_error        text;
comment on column public.settlements.payout_id     is '토스 지급대행 송금 요청 id. 직접 송금한 정산은 null.';
comment on column public.settlements.payout_status is '토스 송금 상태. 최종 결과는 payout.changed 웹훅으로 바뀝니다.';

-- ── 판매자 알림 ─────────────────────────────────────────────
alter table public.seller_profiles
  add column if not exists notify_orders boolean not null default true;
comment on column public.seller_profiles.notify_orders is '새 주문·발송 기한·새 문의를 메일로 받을지. 사이트 알림은 항상 남깁니다.';
