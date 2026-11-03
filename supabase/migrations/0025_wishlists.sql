-- 찜(관심 상품). 로그인한 회원만 쓰고, 본인 것만 보고 바꾼다.
-- 장바구니(cart_items)와 달리 단위(옵션)가 아니라 상품 단위로 담는다.

create table public.wishlists (
  user_id    uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);
comment on table public.wishlists is '찜한 상품. 비로그인 찜은 받지 않는다(로그인 창을 띄운다).';

create index wishlists_product_id_idx on public.wishlists (product_id);
create index wishlists_user_created_idx on public.wishlists (user_id, created_at desc);

alter table public.wishlists enable row level security;

create policy "본인 찜" on public.wishlists
  for all using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
