-- 스키마 점검 후 수정 — 기획서 1차 범위 전체 점검 (외부 농가 입점 · 토스페이먼츠 · 회원 주문만)
--
--  0. 권한 헬퍼: 역할 검사를 JWT가 아닌 user_roles 테이블로 (대시보드 훅 설정·재로그인 없이 바로 반영)
--  1. 계정·판매자: 칸 잠금, 판매자별 배송 정책·발송 일정, 입점 검증·서류, 승인 시 역할·농가 자동 생성, 공개 정보 함수
--  2. 상품: 승인된 판매자만 쓰기, 정지된 판매자 상품 숨김, 재고는 옵션 기준, 원물·검색·1회 최대 수량
--  3. 주문·결제: 결제 대기, 토스 주문번호 형식, 주문 상품 옵션, 결제 원문, 판매자 배송지 조회, 상태 순서
--  4. 클레임·정산: 취소·반품·교환 구분, PG 수수료·지급액
--  5. 리뷰·설문: 산 사람만, 판매자 답글, 칸 잠금
--  6. 문의: 상품 Q&A·주문 문의·비밀글, 당사자만 답글, 답변 상태 자동
--  7. 새 테이블: 알림, 레시피, 시세(KAMIS), 가공품 가격 비교
--  8. 사진·서류 저장소
--  9. 운영 설정·정리 (기준값, updated_at, 중복 인덱스, 트리거 함수 실행 권한)
--
-- 0011(enum 값 추가)이 먼저 적용돼 있어야 한다.

-- ══════════════════════════════════════════════════════════
-- 0. 권한 헬퍼
-- ══════════════════════════════════════════════════════════

-- 역할을 JWT 대신 user_roles에서 바로 읽는다.
-- 0002는 custom_access_token_hook으로 JWT에 역할을 심었는데, 이 훅은 대시보드(Auth → Hooks)에서 켜야 하고
-- 역할이 바뀐 뒤 다시 로그인해야 반영된다. 판매자 승인 직후 바로 상품을 올려야 하므로 테이블을 본다.
-- (훅은 남겨 둔다. 켜면 화면이 JWT에서 역할을 읽어 메뉴를 그리는 데 쓸 수 있다)
create or replace function public.has_role(role_name text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles
     where user_id = (select auth.uid()) and role::text = role_name
  );
$$;

-- 서버(service_role)·SQL Editor(postgres)·관리자는 아래 칸 잠금을 통과한다.
-- security definer 트리거 안에서 바뀌는 행도 소유자(postgres)로 실행되므로 통과한다.
create or replace function public.is_privileged()
returns boolean language sql stable set search_path = ''
as $$
  select current_user in ('postgres', 'service_role', 'supabase_admin') or public.is_admin();
$$;

-- 판매자가 승인(active) 상태인지. RLS 안에서 seller_profiles RLS를 다시 타지 않도록 security definer.
create or replace function public.seller_is_active(p_seller_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.seller_profiles where user_id = p_seller_id and status = 'active');
$$;

-- 로그인한 사람이 승인된 판매자인지. 승인 전·반려·정지된 판매자는 상품·농가를 쓰지 못한다.
create or replace function public.is_active_seller()
returns boolean language sql stable set search_path = ''
as $$
  select public.seller_is_active((select auth.uid()));
$$;

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ══════════════════════════════════════════════════════════
-- 1. 계정 · 판매자
-- ══════════════════════════════════════════════════════════

-- 소셜 로그인은 이름 키가 제각각이다(카카오 nickname, 네이버 name 등). 있는 값을 쓴다.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, name)
    values (new.id, coalesce(new.raw_user_meta_data ->> 'name',
                             new.raw_user_meta_data ->> 'full_name',
                             new.raw_user_meta_data ->> 'nickname',
                             new.raw_user_meta_data ->> 'user_name'));
  insert into public.buyer_profiles (user_id) values (new.id);
  insert into public.user_roles (user_id, role) values (new.id, 'buyer');
  return new;
end;
$$;

-- 회원 상태(정상·휴면·탈퇴)는 본인이 바꾸지 않는다. 탈퇴는 서버에서 처리한다.
create or replace function public.profiles_before_update()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if not public.is_privileged() and (new.id, new.status, new.created_at)
     is distinct from (old.id, old.status, old.created_at) then
    raise exception '회원 상태는 직접 바꿀 수 없습니다.';
  end if;
  return new;
end;
$$;

create trigger profiles_guard
  before update on public.profiles
  for each row execute function public.profiles_before_update();

-- 외부 농가가 각자 발송하므로 배송 정책·발송 일정을 판매자마다 둔다.
-- 발송 요일·마감 시각이 비어 있으면 site_settings 값을 쓴다.
alter table public.seller_profiles
  add column shipping_fee        int  not null default 3500 check (shipping_fee >= 0),
  add column free_shipping_over  int  check (free_shipping_over >= 0),
  add column remote_area_fee     int  check (remote_area_fee >= 0),
  add column courier             text,
  add column ship_weekdays       int[] check (ship_weekdays <@ array[0,1,2,3,4,5,6]),
  add column ship_cutoff_hour    int  check (ship_cutoff_hour between 0 and 23),
  add column ship_from_address   text,
  add column return_address      text,
  -- 입점 검증. 국세청 진위확인은 사업자번호·대표자명·개업일자를 함께 넣어야 한다.
  add column biz_open_date       date,
  add column biz_status          text,
  add column biz_verified_at     timestamptz,
  add column rejected_reason     text,
  -- 입점 서류 (seller-documents 비공개 버킷의 경로)
  add column biz_license_path    text,
  add column bankbook_path       text;

comment on column public.seller_profiles.free_shipping_over is '이 금액 이상이면 배송비 무료. null이면 무료배송 없음.';
comment on column public.seller_profiles.remote_area_fee    is '제주·도서산간 추가 배송비. null이면 추가 없음.';
comment on column public.seller_profiles.ship_weekdays      is '발송 요일(0=일). null이면 site_settings.ship_weekdays';
comment on column public.seller_profiles.biz_status         is '국세청 상태조회 결과 (계속사업자·휴업자·폐업자)';

-- 판매자는 승인 상태·수수료율·사업자 검증 결과를 바꾸지 못한다.
-- (0009의 "본인 판매자정보 수정"은 행만 막아서, 스스로 승인하거나 수수료를 0으로 만들 수 있었다)
-- 사업자번호·개업일자는 검증을 통과한 값이라 바꾸려면 다시 신청한다(서버 경유).
create or replace function public.seller_profiles_before_update()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if not public.is_privileged() and (
       new.user_id, new.status, new.commission_rate, new.approved_by, new.approved_at,
       new.biz_number, new.biz_open_date, new.biz_status, new.biz_verified_at, new.rejected_reason, new.created_at
     ) is distinct from (
       old.user_id, old.status, old.commission_rate, old.approved_by, old.approved_at,
       old.biz_number, old.biz_open_date, old.biz_status, old.biz_verified_at, old.rejected_reason, old.created_at
     ) then
    raise exception '입점 상태·수수료·사업자 정보는 직접 바꿀 수 없습니다. 관리자에게 요청해 주세요.';
  end if;

  if new.status = 'active' and old.status is distinct from 'active' then
    new.approved_at := coalesce(new.approved_at, now());
    new.approved_by := coalesce(new.approved_by, (select auth.uid()));
    new.rejected_reason := null;
  end if;
  return new;
end;
$$;

create trigger seller_profiles_guard
  before update on public.seller_profiles
  for each row execute function public.seller_profiles_before_update();

-- 승인되면 판매자 역할을 주고, 농가 소개가 없으면 하나 만든다(개인 농가는 판매자 = 농가).
create or replace function public.seller_profiles_after_approve()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'active' and old.status is distinct from 'active' then
    insert into public.user_roles (user_id, role, granted_by)
      values (new.user_id, 'seller', (select auth.uid()))
      on conflict (user_id, role) do nothing;

    if not exists (select 1 from public.farmers where seller_id = new.user_id) then
      insert into public.farmers (seller_id, name) values (new.user_id, new.shop_name);
    end if;
  end if;
  return null;
end;
$$;

create trigger seller_profiles_approved
  after update of status on public.seller_profiles
  for each row execute function public.seller_profiles_after_approve();

-- 상품 페이지·장바구니·주문서에 보여줄 판매자 공개 정보 (통신판매중개자 고지, 판매자별 배송비).
-- seller_profiles에는 정산 계좌가 같이 있어 테이블을 공개할 수 없으므로 필요한 칸만 돌려준다.
create or replace function public.seller_public_info(p_seller_ids uuid[])
returns table (
  seller_id          uuid,
  shop_name          text,
  ceo                text,
  biz_number         text,
  mail_order_number  text,
  address            text,
  contact_phone      text,
  contact_email      text,
  shipping_fee       int,
  free_shipping_over int,
  remote_area_fee    int,
  courier            text,
  ship_weekdays      int[],
  ship_cutoff_hour   int,
  return_address     text
)
language sql stable security definer set search_path = ''
as $$
  select s.user_id, s.shop_name, s.ceo, s.biz_number, s.mail_order_number, s.address,
         s.contact_phone, s.contact_email, s.shipping_fee, s.free_shipping_over, s.remote_area_fee,
         s.courier, s.ship_weekdays, s.ship_cutoff_hour, s.return_address
    from public.seller_profiles s
   where s.user_id = any (p_seller_ids)
     and s.status = 'active';
$$;

-- ══════════════════════════════════════════════════════════
-- 2. 상품
-- ══════════════════════════════════════════════════════════

-- 원물(배·사과…): 같은 원물 상품끼리 레시피를 같이 쓰고, KAMIS 시세와 잇는다.
-- 1회 최대 주문 수량: 한정 수량 상품에 쓴다.
alter table public.products
  add column produce_item  text,
  add column max_per_order int check (max_per_order > 0);
comment on column public.products.produce_item is '원물 이름(배, 사과). recipes·market_prices와 같은 값을 쓴다.';
comment on column public.products.stock is '옵션 재고 합계. product_options가 원본이고 트리거가 맞춘다.';
create index on public.products (produce_item);

-- 상품명 검색(오타에 강한 유사 검색)
create extension if not exists pg_trgm with schema extensions;
create index products_name_trgm_idx on public.products using gin (name extensions.gin_trgm_ops);

-- 정지된 판매자의 상품은 손님에게 보이지 않게 한다.
-- 옵션·사실·글·사진의 공개 정책은 products를 다시 조회하므로 함께 가려진다.
drop policy "게시 상품 공개" on public.products;
create policy "게시 상품 공개" on public.products for select
  using (status in ('active', 'soldout') and public.seller_is_active(seller_id));

-- 판매자 쓰기 정책을 "승인된 판매자"로 좁힌다. 조회는 그대로 두어, 정지된 판매자도 자기 것은 본다.
drop policy "판매자 자기 농가" on public.farmers;
create policy "판매자 자기 농가 조회" on public.farmers
  for select using (seller_id = (select auth.uid()));
create policy "판매자 자기 농가 쓰기" on public.farmers
  for insert with check (seller_id = (select auth.uid()) and public.is_active_seller());
create policy "판매자 자기 농가 수정" on public.farmers
  for update using (seller_id = (select auth.uid()) and public.is_active_seller())
  with check (seller_id = (select auth.uid()) and public.is_active_seller());
create policy "판매자 자기 농가 삭제" on public.farmers
  for delete using (seller_id = (select auth.uid()) and public.is_active_seller());

drop policy "판매자 자기 상품" on public.products;
create policy "판매자 자기 상품 조회" on public.products
  for select using (seller_id = (select auth.uid()));
create policy "판매자 자기 상품 쓰기" on public.products
  for insert with check (seller_id = (select auth.uid()) and public.is_active_seller());
create policy "판매자 자기 상품 수정" on public.products
  for update using (seller_id = (select auth.uid()) and public.is_active_seller())
  with check (seller_id = (select auth.uid()) and public.is_active_seller());
create policy "판매자 자기 상품 삭제" on public.products
  for delete using (seller_id = (select auth.uid()) and public.is_active_seller());

-- 상품에 딸린 테이블(옵션·사실·글·사진)은 같은 모양이라 한 번에 만든다.
do $$
declare
  t        text;
  old_name text;
  own      text := 'exists (select 1 from public.products p where p.id = product_id and p.seller_id = (select auth.uid()))';
begin
  foreach t in array array['product_options', 'product_facts', 'product_copy', 'product_images'] loop
    old_name := case t
      when 'product_options' then '판매자 자기 옵션'
      when 'product_facts'   then '판매자 자기 사실'
      when 'product_copy'    then '판매자 자기 글'
      when 'product_images'  then '판매자 자기 사진'
    end;
    execute format('drop policy %I on public.%I', old_name, t);
    execute format('create policy %I on public.%I for select using (%s)', old_name || ' 조회', t, own);
    execute format('create policy %I on public.%I for insert with check (%s and public.is_active_seller())', old_name || ' 쓰기', t, own);
    execute format('create policy %I on public.%I for update using (%s and public.is_active_seller()) with check (%s and public.is_active_seller())', old_name || ' 수정', t, own, own);
    execute format('create policy %I on public.%I for delete using (%s and public.is_active_seller())', old_name || ' 삭제', t, own);
  end loop;
end;
$$;

-- 재고는 옵션(product_options.stock)이 원본이다. products.stock은 옵션 합계로 자동 맞춘다.
-- 합계가 0이 되면 판매 중 → 품절, 다시 채우면 품절 → 판매 중. (작성 중·숨김 상품은 상태를 건드리지 않는다)
create or replace function public.sync_product_stock()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  pid   uuid;
  total int;
begin
  if tg_op = 'DELETE' then pid := old.product_id; else pid := new.product_id; end if;
  select coalesce(sum(stock), 0) into total from public.product_options where product_id = pid;

  update public.products p
     set stock  = total,
         status = case
                    when p.status = 'active'  and total = 0 then 'soldout'::public.product_status
                    when p.status = 'soldout' and total > 0 then 'active'::public.product_status
                    else p.status
                  end
   where p.id = pid
     and (p.stock is distinct from total
          or (p.status = 'active' and total = 0)
          or (p.status = 'soldout' and total > 0));
  return null;
end;
$$;

create trigger product_options_sync_stock
  after insert or delete or update of stock on public.product_options
  for each row execute function public.sync_product_stock();

-- 주문·취소 때 재고를 바꾸는 함수. 서버(service_role)에서만 부른다.
-- "남은 재고 >= 수량"일 때만 한 문장으로 빼므로, 동시에 주문이 들어와도 재고보다 많이 팔리지 않는다.
create or replace function public.decrement_stock(p_option_id uuid, p_qty int)
returns int language plpgsql security definer set search_path = ''
as $$
declare left_stock int;
begin
  if p_qty is null or p_qty <= 0 then
    raise exception '수량이 올바르지 않습니다.';
  end if;
  update public.product_options
     set stock = stock - p_qty
   where id = p_option_id and stock >= p_qty
  returning stock into left_stock;
  if not found then
    raise exception '재고가 부족합니다.' using errcode = 'P0001';
  end if;
  return left_stock;
end;
$$;

create or replace function public.restore_stock(p_option_id uuid, p_qty int)
returns int language plpgsql security definer set search_path = ''
as $$
declare left_stock int;
begin
  if p_qty is null or p_qty <= 0 then
    raise exception '수량이 올바르지 않습니다.';
  end if;
  update public.product_options set stock = stock + p_qty where id = p_option_id
  returning stock into left_stock;
  return left_stock;  -- 옵션이 지워졌으면 null
end;
$$;

revoke execute on function public.decrement_stock(uuid, int) from public, anon, authenticated;
revoke execute on function public.restore_stock(uuid, int)   from public, anon, authenticated;
grant  execute on function public.decrement_stock(uuid, int) to service_role;
grant  execute on function public.restore_stock(uuid, int)   to service_role;

-- 상품 소개·태그는 product_copy에 둔다. AI 키가 정해지기 전에는 판매자가 직접 쓴 글도 여기 저장한다.
-- (추천 기능이 tags를 쓰므로 직접 쓴 글에도 태그를 넣는다)
alter table public.product_copy
  add column author text not null default 'ai' check (author in ('ai', 'seller'));
comment on column public.product_copy.author is 'ai: 생성 후 검수 / seller: 판매자가 직접 작성 (model은 비움)';

-- ══════════════════════════════════════════════════════════
-- 3. 주문 · 결제 (토스페이먼츠, 회원 주문만)
-- ══════════════════════════════════════════════════════════

-- 토스 orderId 규칙: 영문·숫자·-·_ 6~64자. order_groups.id를 그대로 orderId로 쓴다.
alter table public.order_groups
  add constraint order_groups_id_toss_format check (id ~ '^[A-Za-z0-9_-]{6,64}$');
comment on column public.order_groups.id is '토스 orderId로 그대로 쓴다 (영문·숫자·-·_ 6~64자)';
comment on column public.order_groups.address_snapshot is '배송지 복사본 {recipient, phone, postcode, address1, address2, memo}. 주소록을 고쳐도 과거 주문은 그대로여야 한다.';

-- 새 주문은 결제 대기로 만든다. 승인 API가 성공하면 서버가 paid로 바꾼다.
alter table public.orders alter column status set default 'pending';

-- 결제·취소 때 재고를 빼고 되돌릴 옵션. 상품명·옵션명은 스냅샷이라 그대로 둔다.
alter table public.order_items
  add column option_id uuid references public.product_options(id) on delete set null;
create index on public.order_items (option_id);

-- 토스 응답 원문(가상계좌 번호·입금기한·카드 정보 등)과 부분 취소 후 남은 금액
alter table public.payments
  add column raw            jsonb not null default '{}'::jsonb,
  add column balance_amount int;
comment on column public.payments.provider_tx_id is '토스 paymentKey';
comment on column public.payments.raw is '결제 승인·조회 API 응답 원문. 가상계좌 입금 안내 등에 쓴다.';

-- 판매자는 결제가 끝난 주문만 본다. 구매자는 결제 대기 주문도 본다(다시 결제하기).
drop policy "주문 조회" on public.orders;
create policy "주문 조회" on public.orders for select using (
  public.is_admin()
  or (seller_id = (select auth.uid()) and status <> 'pending')
  or exists (select 1 from public.order_groups g where g.id = group_id and g.buyer_id = (select auth.uid()))
);

-- 판매자가 발송하려면 배송지(order_groups.address_snapshot)를 봐야 한다.
-- orders 정책이 order_groups를 참조하므로, 반대 방향은 함수로 끊어 정책 순환을 피한다.
create or replace function public.seller_in_order_group(p_group_id text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.orders
     where group_id = p_group_id and seller_id = (select auth.uid()) and status <> 'pending'
  );
$$;

create policy "판매자 주문묶음 조회" on public.order_groups for select
  using (public.seller_in_order_group(id));

-- 판매자는 자기 주문의 금액·구매확정·소속을 바꾸지 못하고, 상태는 정해진 순서로만 바꾼다.
--   결제완료 → 상품준비 → 배송중
-- 배송완료(배송조회 API)·구매확정·취소·환불은 서버가 처리한다.
create or replace function public.orders_before_update()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if public.is_privileged() then
    return new;
  end if;

  if (new.group_id, new.seller_id, new.amount, new.shipping_fee, new.confirmed_at, new.created_at)
     is distinct from
     (old.group_id, old.seller_id, old.amount, old.shipping_fee, old.confirmed_at, old.created_at) then
    raise exception '주문 금액·구매확정은 직접 바꿀 수 없습니다.';
  end if;

  if new.status is distinct from old.status and not (
       (old.status = 'paid'      and new.status = 'preparing')
    or (old.status = 'preparing' and new.status = 'shipping')
  ) then
    raise exception '주문 상태를 %에서 %(으)로 바꿀 수 없습니다.', old.status, new.status;
  end if;
  return new;
end;
$$;

create trigger orders_guard
  before update on public.orders
  for each row execute function public.orders_before_update();

-- ══════════════════════════════════════════════════════════
-- 4. 클레임 · 정산
-- ══════════════════════════════════════════════════════════

-- 취소(발송 전)·반품 환불·교환을 한 테이블에서 구분한다. 교환은 금액 없이 다시 보낸다.
alter table public.refunds
  add column kind         text not null default 'refund' check (kind in ('cancel', 'refund', 'exchange')),
  add column reason_code  text,
  add column images       text[],
  add column requested_by uuid references auth.users(id) on delete set null,
  add column reject_reason text;
alter table public.refunds drop constraint refunds_amount_check;
alter table public.refunds add constraint refunds_amount_check
  check (amount >= 0 and (kind = 'exchange' or amount > 0));
comment on table public.refunds is '취소·반품·교환 신청. 판매자가 승인하면 서버가 토스 취소 API를 부른다(교환 제외).';

-- 정산 = 판매액 - 환불 - 판매 수수료 - PG 수수료. 금액마다 근거를 남긴다.
alter table public.settlements
  add column commission    int not null default 0,
  add column pg_fee        int not null default 0,
  add column payout_amount int not null default 0;
alter table public.settlement_items
  add column pg_fee int not null default 0;

-- ══════════════════════════════════════════════════════════
-- 5. 리뷰 · 설문
-- ══════════════════════════════════════════════════════════

alter table public.reviews
  add column seller_reply      text,
  add column seller_replied_at timestamptz;

-- 산 사람만, 배송완료·구매확정된 주문에만, 그 주문의 상품에만 쓴다.
-- (0009는 order_item_id가 존재하기만 하면 통과해서 남의 주문으로도 쓸 수 있었다)
drop policy "구매자 리뷰 작성" on public.reviews;
create policy "구매자 리뷰 작성" on public.reviews for insert with check (
  buyer_id = (select auth.uid())
  and status = 'visible'
  and seller_reply is null
  and exists (
    select 1
      from public.order_items oi
      join public.orders o       on o.id = oi.order_id
      join public.order_groups g on g.id = o.group_id
     where oi.id = reviews.order_item_id
       and oi.product_id = reviews.product_id
       and g.buyer_id = (select auth.uid())
       and o.status in ('delivered', 'confirmed')
  )
);

create policy "판매자 리뷰 답글" on public.reviews for update
  using (exists (select 1 from public.products p where p.id = product_id and p.seller_id = (select auth.uid())))
  with check (exists (select 1 from public.products p where p.id = product_id and p.seller_id = (select auth.uid())));

-- 작성자는 별점·본문·사진만, 판매자는 답글만 고친다. 관리자가 숨긴 리뷰를 다시 공개하지 못한다.
create or replace function public.reviews_before_update()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if public.is_privileged() then
    return new;
  end if;

  if (new.product_id, new.buyer_id, new.order_item_id, new.status, new.created_at)
     is distinct from
     (old.product_id, old.buyer_id, old.order_item_id, old.status, old.created_at) then
    raise exception '리뷰의 상품·작성자·공개 상태는 바꿀 수 없습니다.';
  end if;

  if old.buyer_id = (select auth.uid()) then
    if (new.seller_reply, new.seller_replied_at) is distinct from (old.seller_reply, old.seller_replied_at) then
      raise exception '답글은 판매자만 쓸 수 있습니다.';
    end if;
  else
    if (new.rating, new.body, new.images) is distinct from (old.rating, old.body, old.images) then
      raise exception '판매자는 답글만 쓸 수 있습니다.';
    end if;
    if new.seller_reply is distinct from old.seller_reply then
      new.seller_replied_at := now();
    end if;
  end if;
  return new;
end;
$$;

create trigger reviews_guard
  before update on public.reviews
  for each row execute function public.reviews_before_update();

-- 남의 이름으로 설문에 답하지 못하게 한다.
drop policy "설문 응답" on public.survey_responses;
create policy "설문 응답" on public.survey_responses for insert
  with check (user_id is null or user_id = (select auth.uid()));

-- ══════════════════════════════════════════════════════════
-- 6. 문의
-- ══════════════════════════════════════════════════════════

-- 상품 문의(상세 페이지 Q&A)·주문 문의(환불·교환)를 이어 둘 칸과 비밀글. 회원만 쓴다.
alter table public.inquiries
  add column product_id uuid references public.products(id) on delete set null,
  add column order_id   uuid references public.orders(id) on delete set null,
  add column is_secret  boolean not null default false;
create index on public.inquiries (product_id, created_at desc);
create index on public.inquiries (seller_id, status);

-- 본인 이름으로, 대기 상태로만 만든다. 상품 문의는 그 상품의 판매자에게, 주문 문의는 본인 주문에만 단다.
drop policy "문의 작성" on public.inquiries;
create policy "문의 작성" on public.inquiries for insert with check (
  buyer_id = (select auth.uid())
  and status = 'waiting'
  and (product_id is null or exists (
        select 1 from public.products p where p.id = product_id and p.seller_id = inquiries.seller_id))
  and (order_id is null or exists (
        select 1 from public.orders o where o.id = order_id))  -- orders RLS가 본인 주문만 보여준다
);

-- 상품 상세의 Q&A는 비밀글이 아니면 누구나 본다. (답글은 inquiry_messages 정책이 따라 연다)
create policy "상품 문의 공개" on public.inquiries for select
  using (product_id is not null and not is_secret);

-- 판매자가 문의 본문까지 고칠 수 있던 정책을 없앤다. 답변 상태는 아래 트리거가 바꾼다.
drop policy "판매자 문의 처리" on public.inquiries;

-- 문의 메시지는 그 문의의 당사자만, 자기 역할로만 쓴다.
-- (0009는 아무 문의에나, 역할을 'admin'으로 적어 쓸 수 있었다)
drop policy "문의 메시지 작성" on public.inquiry_messages;
create policy "문의 메시지 작성" on public.inquiry_messages for insert with check (
  author_id = (select auth.uid())
  and exists (
    select 1 from public.inquiries q
     where q.id = inquiry_id
       and (   (author_role = 'buyer'  and q.buyer_id  = (select auth.uid()))
            or (author_role = 'seller' and q.seller_id = (select auth.uid()))
            or (author_role = 'admin'  and public.is_admin()))
  )
);

-- 판매자·관리자가 답하면 답변 완료, 구매자가 다시 물으면 대기로 돌린다.
create or replace function public.inquiry_messages_after_insert()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.inquiries
     set status = case when new.author_role = 'buyer'
                       then 'waiting'::public.inquiry_status
                       else 'answered'::public.inquiry_status end
   where id = new.inquiry_id;
  return null;
end;
$$;

create trigger inquiry_messages_set_status
  after insert on public.inquiry_messages
  for each row execute function public.inquiry_messages_after_insert();

-- ══════════════════════════════════════════════════════════
-- 7. 새 테이블
-- ══════════════════════════════════════════════════════════

-- 알림. 화면 알림함(판매자 "오늘 할 일", 관리자 예외 알림, 구매자 배송 소식)과 이메일 발송 기록을 겸한다.
create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  kind       text not null,                 -- 예: order_paid, invoice_overdue, inquiry_received, seller_approved
  title      text not null,
  body       text,
  link       text,                          -- 눌렀을 때 갈 화면 경로
  read_at    timestamptz,
  emailed_at timestamptz,                   -- 이메일로 보냈으면 그 시각
  created_at timestamptz not null default now()
);
create index on public.notifications (user_id, read_at, created_at desc);
alter table public.notifications enable row level security;
create policy "본인 알림 조회" on public.notifications
  for select using (user_id = (select auth.uid()) or public.is_admin());
create policy "본인 알림 읽음" on public.notifications
  for update using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- 만들기는 서버(service_role)만 한다(정책 없음).

-- 레시피. 상품이 아니라 원물(produce_item) 기준으로 저장해, 같은 원물 상품이 늘면 자동으로 함께 보인다.
create table public.recipes (
  id            uuid primary key default gen_random_uuid(),
  produce_item  text not null,
  title         text not null,
  summary       text,
  cook_minutes  int check (cook_minutes > 0),
  difficulty    text check (difficulty in ('쉬움', '보통', '어려움')),
  ingredients   jsonb not null default '[]'::jsonb,   -- [{name, amount}]
  steps         text[] not null default '{}',
  image_url     text,
  source        text not null default 'admin' check (source in ('ai', 'admin', 'public')),
  source_note   text,                                 -- 공공 레시피 출처 표기(공공누리) 등
  published     boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
comment on table public.recipes is 'AI 생성분은 화면에 "참고 레시피"로 표기한다(source = ai).';
create index on public.recipes (produce_item) where published;
alter table public.recipes enable row level security;
create policy "레시피 공개" on public.recipes for select using (published);
create policy "관리자 레시피" on public.recipes
  for all using (public.is_admin()) with check (public.is_admin());

-- 원물 시세 (KAMIS, 하루 1회 수집). 화면에는 기준일·출처·단위를 반드시 함께 표시한다.
create table public.market_prices (
  id           uuid primary key default gen_random_uuid(),
  produce_item text not null,
  item_code    text,
  kind         text not null check (kind in ('wholesale', 'retail')),
  grade        text,
  unit         text not null,
  price        int  not null check (price >= 0),
  price_date   date not null,
  source       text not null default 'KAMIS',
  fetched_at   timestamptz not null default now(),
  unique nulls not distinct (produce_item, kind, grade, unit, price_date)  -- 등급이 비어도 하루 한 줄
);
create index on public.market_prices (produce_item, price_date desc);
alter table public.market_prices enable row level security;
create policy "시세 공개" on public.market_prices for select using (true);
-- 쓰기는 수집 작업(service_role)만 한다.

-- 가공품 가격 비교. 판매자가 비교 대상 3~5개를 고르고, 100ml당 가격처럼 단위를 맞춰 보여준다.
create table public.product_price_comparisons (
  id             uuid primary key default gen_random_uuid(),
  product_id     uuid not null references public.products(id) on delete cascade,
  label          text not null,                 -- 비교 상품 이름
  shop           text,                          -- 판매처
  price          int  not null check (price >= 0),
  unit_amount    numeric check (unit_amount > 0), -- 용량(ml·g) — 단위 가격 계산용
  unit           text,                          -- 'ml' · 'g'
  source         text not null default 'naver',
  source_url     text,
  fetched_at     timestamptz not null default now(),
  sort_order     int not null default 0
);
create index on public.product_price_comparisons (product_id, sort_order);
alter table public.product_price_comparisons enable row level security;
create policy "가격비교 공개" on public.product_price_comparisons for select
  using (exists (select 1 from public.products p where p.id = product_id));  -- products RLS를 따른다
create policy "판매자 자기 가격비교" on public.product_price_comparisons for all
  using (exists (select 1 from public.products p where p.id = product_id and p.seller_id = (select auth.uid()))
         and public.is_active_seller())
  with check (exists (select 1 from public.products p where p.id = product_id and p.seller_id = (select auth.uid()))
              and public.is_active_seller());
create policy "관리자 가격비교" on public.product_price_comparisons
  for all using (public.is_admin()) with check (public.is_admin());

-- ══════════════════════════════════════════════════════════
-- 8. 사진 · 서류 저장소 (Supabase Storage)
-- ══════════════════════════════════════════════════════════

-- 경로 첫 폴더를 올린 사람의 uid로 강제한다: {버킷}/{uid}/{파일}
-- 상품·리뷰 사진은 공개 버킷이라 공개 URL로 바로 보인다. 입점 서류는 비공개(본인·관리자만).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('product-images',   'product-images',   true,  5242880,  array['image/jpeg', 'image/png', 'image/webp']),
  ('review-images',    'review-images',    true,  5242880,  array['image/jpeg', 'image/png', 'image/webp']),
  ('seller-documents', 'seller-documents', false, 10485760, array['image/jpeg', 'image/png', 'application/pdf'])
on conflict (id) do nothing;

create policy "판매자 상품 사진 조회" on storage.objects for select to authenticated
  using (bucket_id = 'product-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "판매자 상품 사진 올리기" on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images'
              and (storage.foldername(name))[1] = (select auth.uid())::text
              and public.is_active_seller());
create policy "판매자 상품 사진 수정" on storage.objects for update to authenticated
  using (bucket_id = 'product-images' and (storage.foldername(name))[1] = (select auth.uid())::text
         and public.is_active_seller());
create policy "판매자 상품 사진 삭제" on storage.objects for delete to authenticated
  using (bucket_id = 'product-images' and (storage.foldername(name))[1] = (select auth.uid())::text
         and public.is_active_seller());

create policy "구매자 리뷰 사진 조회" on storage.objects for select to authenticated
  using (bucket_id = 'review-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "구매자 리뷰 사진 올리기" on storage.objects for insert to authenticated
  with check (bucket_id = 'review-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "구매자 리뷰 사진 삭제" on storage.objects for delete to authenticated
  using (bucket_id = 'review-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 입점 신청 중(아직 판매자 아님)에도 올릴 수 있어야 하므로 판매자 여부는 보지 않는다.
create policy "입점 서류 조회" on storage.objects for select to authenticated
  using (bucket_id = 'seller-documents'
         and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_admin()));
create policy "입점 서류 올리기" on storage.objects for insert to authenticated
  with check (bucket_id = 'seller-documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "입점 서류 삭제" on storage.objects for delete to authenticated
  using (bucket_id = 'seller-documents' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ══════════════════════════════════════════════════════════
-- 9. 운영 설정 · 정리
-- ══════════════════════════════════════════════════════════

-- 자동 처리 기준값 (관리자 설정 화면에서 바꾼다)
alter table public.site_settings
  add column unshipped_alert_days      int not null default 3  check (unshipped_alert_days > 0),
  add column unanswered_alert_days     int not null default 2  check (unanswered_alert_days > 0),
  add column review_request_days       int not null default 3  check (review_request_days > 0),
  add column pending_order_expire_min  int not null default 30 check (pending_order_expire_min > 0);
comment on column public.site_settings.pending_order_expire_min is '결제 대기 주문을 이 시간(분) 뒤 취소하고 재고를 되돌린다.';

-- updated_at 자동 갱신. chatbot_cache는 사용 횟수만 올려도 "수정일"이 바뀌면 안 되므로 뺀다.
create trigger products_touch          before update on public.products          for each row execute function public.touch_updated_at();
create trigger product_facts_touch     before update on public.product_facts     for each row execute function public.touch_updated_at();
create trigger chatbot_knowledge_touch before update on public.chatbot_knowledge for each row execute function public.touch_updated_at();
create trigger knowledge_chunks_touch  before update on public.knowledge_chunks  for each row execute function public.touch_updated_at();
create trigger site_settings_touch     before update on public.site_settings     for each row execute function public.touch_updated_at();
create trigger recipes_touch           before update on public.recipes           for each row execute function public.touch_updated_at();

-- 0010이 0008과 같은 인덱스(chat_messages (result, created_at desc))를 한 번 더 만들었다.
drop index if exists public.chat_messages_result_created_at_idx1;

-- 트리거 전용 security definer 함수를 API(/rest/v1/rpc)로 직접 부르지 못하게 한다. (Supabase 보안 점검 0028·0029)
-- 트리거는 실행 권한과 상관없이 동작한다.
revoke execute on function public.handle_new_user()                from public, anon, authenticated;
revoke execute on function public.seller_profiles_after_approve()  from public, anon, authenticated;
revoke execute on function public.sync_product_stock()             from public, anon, authenticated;
revoke execute on function public.inquiry_messages_after_insert()  from public, anon, authenticated;
