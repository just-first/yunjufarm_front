-- 장바구니·주문·결제·배송·분쟁.
--
-- 핵심: 결제는 한 번이지만 정산·배송·환불은 판매자별로 돈다.
-- 그래서 order_groups(결제 단위) 아래에 orders(판매자 단위)를 둔다.
-- 한 단계로 만들면 "한 판매자 물건만 환불"이 불가능해진다.

create table public.cart_items (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  option_id  uuid not null references public.product_options(id) on delete cascade,
  qty        int not null check (qty > 0),
  added_at   timestamptz not null default now(),
  unique (user_id, option_id)
);
comment on table public.cart_items is '비로그인 장바구니는 여기 넣지 않는다. localStorage에 두었다가 로그인 시 합친다.';

create table public.order_groups (
  id                 text primary key,
  buyer_id           uuid not null references auth.users(id) on delete restrict,
  total_amount       int not null,
  total_shipping_fee int not null default 0,
  address_snapshot   jsonb not null,
  ordered_at         timestamptz not null default now()
);
comment on column public.order_groups.address_snapshot is '배송지 복사본. 주소록을 고쳐도 과거 주문은 그대로여야 한다.';

create table public.orders (
  id           uuid primary key default gen_random_uuid(),
  group_id     text not null references public.order_groups(id) on delete cascade,
  seller_id    uuid not null references public.seller_profiles(user_id) on delete restrict,
  amount       int not null,
  shipping_fee int not null default 0,
  status       public.order_status not null default 'paid',
  confirmed_at timestamptz,
  created_at   timestamptz not null default now()
);

create table public.order_items (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null references public.orders(id) on delete cascade,
  product_id   uuid references public.products(id) on delete set null,
  product_name text not null,
  option_label text,
  unit_price   int not null,
  qty          int not null check (qty > 0)
);
comment on table public.order_items is '상품명·가격은 주문 시점 값을 복사한다. 가격이 바뀌어도 과거 주문 금액은 고정이다.';

create table public.payments (
  id             uuid primary key default gen_random_uuid(),
  group_id       text not null references public.order_groups(id) on delete restrict,
  provider       text not null,
  provider_tx_id text,
  method         public.payment_method,
  amount         int not null,
  status         public.payment_status not null default 'ready',
  receipt_url    text,
  paid_at        timestamptz,
  cancelled_at   timestamptz,
  created_at     timestamptz not null default now(),
  unique (provider, provider_tx_id)
);

create table public.shipments (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null references public.orders(id) on delete cascade,
  carrier      text,
  tracking_no  text,
  shipped_at   timestamptz,
  delivered_at timestamptz
);

-- 분쟁은 상태가 여러 번 바뀌고 관리자가 개입하므로 주문에 jsonb로 박지 않는다.
create table public.disputes (
  id               uuid primary key default gen_random_uuid(),
  order_id         uuid not null references public.orders(id) on delete cascade,
  reason           text not null,
  buyer_claim      text,
  seller_claim     text,
  requested_amount int,
  status           public.dispute_status not null default 'open',
  resolution       text,
  resolved_by      uuid references auth.users(id) on delete set null,
  opened_at        timestamptz not null default now(),
  resolved_at      timestamptz
);

create table public.refunds (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null references public.orders(id) on delete cascade,
  payment_id   uuid references public.payments(id) on delete set null,
  amount       int not null check (amount > 0),
  reason       text,
  status       public.refund_status not null default 'requested',
  processed_by uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  processed_at timestamptz
);
