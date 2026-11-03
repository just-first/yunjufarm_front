-- 관리자 권한을 "관리자 로그인 세션"에만 주고, 판매 정지된 판매자의 판매 활동을 DB에서 막는다.
--
-- 1. 관리자 세션 분리
--   관리자 계정은 구매자·윤주 판매자 역할도 함께 가져서(0022) 같은 계정으로 쇼핑몰에도 로그인한다.
--   지금까지 is_admin()은 "계정에 admin 역할이 있는지"만 봐서, 쇼핑몰 로그인 세션(브라우저 JS가 읽을 수
--   있는 쿠키)으로도 RLS상 관리자 권한(배너·주문·판매자 상태 등 쓰기)이 열려 있었다. 쇼핑몰 화면에
--   XSS가 하나라도 생기면 그 토큰으로 관리자 일을 할 수 있다는 뜻이다.
--
--   이제 /api/auth/admin/login이 만든 세션만 public.admin_sessions에 기록하고, is_admin()은
--   JWT의 session_id가 거기 있을 때만 true다. 같은 계정의 쇼핑몰 세션은 DB에서 구매자·판매자일 뿐이다.
--   (관리자 화면 자체는 서버에서 HttpOnly·서명 쿠키를 확인한 뒤 service_role로 DB를 쓰므로 영향 없음)
--
--   세션이 로그아웃·만료로 auth.sessions에서 지워지면 기록도 함께 지워진다(on delete cascade).
--
-- 2. 판매 정지된 판매자
--   생산자 센터는 앱에서 이미 막지만(getSellerUser), DB 규칙에도 is_active_seller()를 넣어
--   주문 처리·송장 입력·리뷰 답글·문의 답변을 정지 중에는 못 하게 한다. 조회는 그대로 둔다.

-- ══════════════════════════════════════════════════════════
-- 1. 관리자 세션
-- ══════════════════════════════════════════════════════════

create table if not exists public.admin_sessions (
  session_id uuid primary key references auth.sessions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

comment on table public.admin_sessions is
  '관리자 로그인(/api/auth/admin/login)으로 만든 Supabase 세션. is_admin()은 이 세션의 JWT에만 true. service_role만 읽고 쓴다.';

-- 정책 없음 = 브라우저(anon·authenticated)는 읽지도 쓰지도 못한다. 서버(service_role)만 쓴다.
alter table public.admin_sessions enable row level security;
revoke all on public.admin_sessions from anon, authenticated;

-- admin_sessions를 읽어야 해서 security definer로 바꾼다(has_role과 같은 방식).
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.admin_sessions s
      join public.user_roles r on r.user_id = s.user_id and r.role = 'admin'
     where s.user_id = (select auth.uid())
       and s.session_id = nullif((select auth.jwt()) ->> 'session_id', '')::uuid
  );
$$;

-- ══════════════════════════════════════════════════════════
-- 2. 판매 정지된 판매자는 판매 활동 금지
-- ══════════════════════════════════════════════════════════

alter policy "판매자 주문 처리" on public.orders
  using ((seller_id = (select auth.uid())) and public.is_active_seller())
  with check ((seller_id = (select auth.uid())) and public.is_active_seller());

-- 조회는 "배송 조회" 정책이 따로 있으므로, 이 정책(쓰기 포함 ALL)만 막는다.
alter policy "판매자 송장 입력" on public.shipments
  using (
    exists (select 1 from public.orders o where o.id = shipments.order_id and o.seller_id = (select auth.uid()))
    and public.is_active_seller()
  )
  with check (
    exists (select 1 from public.orders o where o.id = shipments.order_id and o.seller_id = (select auth.uid()))
    and public.is_active_seller()
  );

alter policy "판매자 리뷰 답글" on public.reviews
  using (
    exists (select 1 from public.products p where p.id = reviews.product_id and p.seller_id = (select auth.uid()))
    and public.is_active_seller()
  )
  with check (
    exists (select 1 from public.products p where p.id = reviews.product_id and p.seller_id = (select auth.uid()))
    and public.is_active_seller()
  );

alter policy "문의 메시지 작성" on public.inquiry_messages
  with check (
    author_id = (select auth.uid())
    and exists (
      select 1 from public.inquiries q
       where q.id = inquiry_messages.inquiry_id
         and (
           (inquiry_messages.author_role = 'buyer'::public.app_role and q.buyer_id = (select auth.uid()))
           or (inquiry_messages.author_role = 'seller'::public.app_role and q.seller_id = (select auth.uid()) and public.is_active_seller())
           or (inquiry_messages.author_role = 'admin'::public.app_role and public.is_admin())
         )
    )
  );

-- ══════════════════════════════════════════════════════════
-- 되돌리기(필요할 때만)
-- ══════════════════════════════════════════════════════════
--   create or replace function public.is_admin() returns boolean language sql stable set search_path = ''
--     as $$ select public.has_role('admin'); $$;
--   drop table if exists public.admin_sessions;
--   위 네 정책은 0009의 원래 식(is_active_seller() 없이)으로 alter policy.
