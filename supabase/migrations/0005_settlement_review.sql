-- 정산·리뷰·신고

create table public.settlements (
  id              uuid primary key default gen_random_uuid(),
  seller_id       uuid not null references public.seller_profiles(user_id) on delete cascade,
  period_start    date not null,
  period_end      date not null,
  sales           int not null default 0,
  refunds         int not null default 0,
  commission_rate numeric(4,2) not null,
  status          public.settlement_status not null default 'scheduled',
  hold_reason     text,
  payout_date     date,
  paid_at         timestamptz,
  created_at      timestamptz not null default now()
);
comment on column public.settlements.commission_rate is '그 시점 수수료율을 복사한다. 판매자 설정이 바뀌어도 과거 정산은 고정이다.';

-- 합계만 있으면 "이 금액이 왜 이거냐"에 답할 수 없다. 근거가 되는 주문을 남긴다.
create table public.settlement_items (
  id            uuid primary key default gen_random_uuid(),
  settlement_id uuid not null references public.settlements(id) on delete cascade,
  order_id      uuid not null references public.orders(id) on delete restrict,
  amount        int not null,
  commission    int not null,
  unique (settlement_id, order_id)
);

create table public.reviews (
  id            uuid primary key default gen_random_uuid(),
  product_id    uuid not null references public.products(id) on delete cascade,
  buyer_id      uuid not null references auth.users(id) on delete cascade,
  order_item_id uuid not null unique references public.order_items(id) on delete cascade,
  rating        int not null check (rating between 1 and 5),
  body          text,
  images        text[],
  status        public.review_status not null default 'visible',
  created_at    timestamptz not null default now()
);
comment on column public.reviews.order_item_id is '산 사람만 리뷰를 쓴다는 규칙을 코드가 아니라 스키마로 강제한다.';

create table public.reports (
  id          uuid primary key default gen_random_uuid(),
  target_type public.report_target not null,
  target_id   uuid not null,
  reason      text not null,
  detail      text,
  reporter_id uuid references auth.users(id) on delete set null,
  status      public.report_status not null default 'pending',
  resolution  text,
  resolved_by uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now()
);
