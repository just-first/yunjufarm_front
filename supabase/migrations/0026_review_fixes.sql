-- 코드 리뷰에서 나온 버그 수정
--
-- 1) site_settings: 알림 수신자 연락처(alert_recipients)와 운영 기준값은 손님에게 보이지 않게
-- 2) products: 관리자가 숨긴 상품(hidden_reason)을 생산자가 직접 요청으로 다시 팔지 못하게
-- 3) 상품 고치기를 한 트랜잭션으로 (edit_seller_product). 중간에 실패해도 반쪽 저장이 남지 않게
-- 4) recipes.seller_id: 생산자가 다른 생산자의 AI 레시피를 덮어쓰지 못하게
-- 5) AI 호출 통계(ai_usage_daily): 호출 한도 칸(api_quota)은 2일 뒤 지워지므로 통계를 따로 남김

-- ─────────────────────────────────────────────
-- 1) 사이트 설정: 공개 칸만 읽기 허용
-- ─────────────────────────────────────────────
-- 정책("설정 공개 조회")은 행 단위라 칸을 가리지 못합니다. 칸 단위 권한으로 공개할 칸만 엽니다.
-- 앱은 서버 키(service_role)로 읽으므로 영향이 없습니다. 새 공개 칸을 만들면 여기처럼 grant를 더해야 합니다.
revoke select on public.site_settings from anon, authenticated;
grant select (
  id, shipping_fee, free_shipping_over, ship_cutoff_hour, ship_weekdays, auto_confirm_days,
  company_name, company_ceo, company_address, company_phone, company_email, company_biz_number,
  company_mail_order_no, updated_at
) on public.site_settings to anon, authenticated;

-- ─────────────────────────────────────────────
-- 2) 관리자 숨김 잠금
-- ─────────────────────────────────────────────
-- '판매자 자기 상품 수정' 정책은 칸을 가리지 않으므로, 숨김 사유와 숨긴 상품의 판매 재개를 트리거로 막습니다.
-- security definer로 만들면 current_user가 소유자가 되어 is_privileged()가 늘 참이 되므로 invoker로 둡니다.
create or replace function public.guard_product_moderation()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if public.is_privileged() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.hidden_reason is not null then
      raise exception '숨김 사유는 관리자만 정할 수 있습니다.' using errcode = '42501';
    end if;
    return new;
  end if;
  if new.hidden_reason is distinct from old.hidden_reason then
    raise exception '관리자가 정한 숨김 사유는 바꿀 수 없습니다.' using errcode = '42501';
  end if;
  if old.hidden_reason is not null and new.status in ('active', 'soldout') then
    raise exception '관리자가 숨긴 상품은 판매로 바꿀 수 없습니다. 관리자에게 문의해 주세요.' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists products_guard_moderation on public.products;
create trigger products_guard_moderation
  before insert or update on public.products
  for each row execute function public.guard_product_moderation();

-- ─────────────────────────────────────────────
-- 3) 상품 고치기 트랜잭션
-- ─────────────────────────────────────────────
-- 앱(sellerProducts.editSellerProduct)이 검사를 끝낸 행을 JSON으로 넘기면 한 번에 저장합니다.
-- 행의 키가 곧 칸 이름입니다. 없는 칸이면 오류가 나고 전부 되돌립니다.

-- 내부용: JSON 한 줄 넣기 (넘긴 칸만 넣고 나머지는 기본값)
create or replace function public._json_insert(p_table regclass, p_row jsonb)
returns void language plpgsql set search_path = ''
as $$
declare cols text;
begin
  select string_agg(format('%I', k), ', ') into cols from jsonb_object_keys(p_row) k;
  execute format('insert into %s (%s) select %s from jsonb_populate_record(null::%s, $1)', p_table, cols, cols, p_table)
    using p_row;
end;
$$;

-- 내부용: JSON에 있는 칸만 고치기
create or replace function public._json_update(p_table regclass, p_key text, p_id uuid, p_patch jsonb)
returns void language plpgsql set search_path = ''
as $$
declare sets text;
begin
  select string_agg(format('%I = x.%I', k, k), ', ') into sets from jsonb_object_keys(p_patch) k where k <> p_key;
  if sets is null then
    return;
  end if;
  execute format('update %s t set %s from jsonb_populate_record(null::%s, $1) x where t.%I = $2', p_table, sets, p_table, p_key)
    using p_patch, p_id;
end;
$$;

/*
 * 판매 단위·facts·사진·문구·상품 행을 한 트랜잭션으로 바꿉니다. 판매중단으로 남긴 단위 수를 돌려줍니다.
 *   p_product: 바꿀 상품 칸 (id·seller_id·farmer_id·slug·hidden_reason·created_at은 무시)
 *   p_options: [{id?, label, price, ...}] 있던 단위는 id로 고치고, 없으면 새로 넣습니다.
 *              빠진 단위는 진행 중 주문이 있으면 판매중단(이름 비켜 두기), 없으면 지웁니다.
 *   p_facts·p_images·p_copy: 통째로 바꿉니다. p_copy가 null이면 문구를 지웁니다.
 */
create or replace function public.edit_seller_product(
  p_id uuid, p_product jsonb, p_options jsonb, p_facts jsonb, p_images jsonb, p_copy jsonb
) returns int language plpgsql set search_path = ''
as $$
declare
  v_keep uuid[];
  v_removed uuid[];
  v_busy uuid[];
  v_row jsonb;
begin
  perform 1 from public.products where id = p_id for update;
  if not found then
    raise exception '상품을 찾을 수 없습니다.' using errcode = 'P0002';
  end if;
  -- 작성 중으로 저장하면 먼저 내립니다. 단위 재고 트리거(sync_product_stock)가 품절↔판매를 바꾸며
  -- 판매 시작 검사에 걸리지 않게
  if p_product->>'status' = 'draft' then
    update public.products set status = 'draft' where id = p_id;
  end if;

  -- facts·사진·문구 (단위보다 먼저. 재고 트리거의 판매 시작 검사가 새 facts로 돌게)
  if exists (select 1 from public.product_facts where product_id = p_id) then
    perform public._json_update('public.product_facts', 'product_id', p_id, p_facts - 'product_id');
  else
    perform public._json_insert('public.product_facts', p_facts || jsonb_build_object('product_id', p_id));
  end if;
  delete from public.product_images where product_id = p_id;
  for v_row in select * from jsonb_array_elements(coalesce(p_images, '[]')) loop
    perform public._json_insert('public.product_images', (v_row - 'id') || jsonb_build_object('product_id', p_id));
  end loop;
  delete from public.product_copy where product_id = p_id;
  if jsonb_typeof(p_copy) = 'object' then
    perform public._json_insert('public.product_copy', (p_copy - 'id') || jsonb_build_object('product_id', p_id));
  end if;

  -- 판매 단위
  select coalesce(array_agg(po.id), '{}') into v_keep
    from public.product_options po
   where po.product_id = p_id
     and po.id::text in (select o->>'id' from jsonb_array_elements(p_options) o where o->>'id' is not null);
  select coalesce(array_agg(id), '{}') into v_removed
    from public.product_options where product_id = p_id and id <> all (v_keep);
  select coalesce(array_agg(distinct oi.option_id), '{}') into v_busy
    from public.order_items oi join public.orders o on o.id = oi.order_id
   where oi.option_id = any (v_removed) and o.status::text not in ('delivered', 'confirmed', 'cancelled');

  delete from public.product_options where id = any (v_removed) and id <> all (v_busy);
  -- 판매중단 단위는 이름을 비켜 둡니다. 같은 이름(5kg)을 새 단위로 다시 쓸 수 있게
  update public.product_options
     set is_active = false, stock = 0,
         label = case when strpos(label, ' (판매중단 ') > 0 then label else label || ' (판매중단 ' || left(id::text, 4) || ')' end
   where id = any (v_busy);
  -- 남길 단위는 잠시 임시 이름으로. 5kg↔10kg처럼 이름을 맞바꿔도 겹치지 않게
  update public.product_options set label = '__' || id::text where id = any (v_keep);
  for v_row in select * from jsonb_array_elements(p_options) loop
    -- id는 손님 요청에서 온 글자라 uuid로 바꾸기 전에 이 상품 단위인지(v_keep) 글자로 먼저 봅니다.
    if v_row->>'id' = any (v_keep::text[]) then
      perform public._json_update('public.product_options', 'id', (v_row->>'id')::uuid, v_row - 'id' - 'product_id');
    else
      perform public._json_insert('public.product_options', (v_row - 'id') || jsonb_build_object('product_id', p_id));
    end if;
  end loop;

  -- 상품 행은 마지막에. 판매 시작 검사 트리거(products_publishable)가 새 facts로 돕니다.
  perform public._json_update('public.products', 'id', p_id,
    p_product - 'id' - 'seller_id' - 'farmer_id' - 'slug' - 'hidden_reason' - 'created_at');

  return coalesce(array_length(v_busy, 1), 0);
end;
$$;

revoke execute on function public._json_insert(regclass, jsonb) from public, anon, authenticated;
revoke execute on function public._json_update(regclass, text, uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.edit_seller_product(uuid, jsonb, jsonb, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public._json_insert(regclass, jsonb) to service_role;
grant execute on function public._json_update(regclass, text, uuid, jsonb) to service_role;
grant execute on function public.edit_seller_product(uuid, jsonb, jsonb, jsonb, jsonb, jsonb) to service_role;

-- ─────────────────────────────────────────────
-- 4) 레시피 작성자
-- ─────────────────────────────────────────────
-- 레시피는 원물(produce_item) 기준으로 여러 상품이 같이 보지만, 생산자가 고치거나 지울 수 있는 건 자기가 저장한 것뿐입니다.
alter table public.recipes add column if not exists seller_id uuid references auth.users (id) on delete set null;
comment on column public.recipes.seller_id is 'AI 레시피를 저장한 생산자. 관리자·공공 레시피와 예전 레시피는 null';
create index if not exists recipes_seller_idx on public.recipes (seller_id) where seller_id is not null;

-- 예전 AI 레시피: 그 원물 상품을 올린 생산자가 한 명뿐이면 그 생산자 것으로 봅니다.
update public.recipes r
   set seller_id = s.seller_id
  from (
    select coalesce(produce_item, name) as k, min(seller_id::text)::uuid as seller_id
      from public.products
     where seller_id is not null
     group by 1
    having count(distinct seller_id) = 1
  ) s
 where r.source = 'ai' and r.seller_id is null and r.produce_item = s.k;

-- ─────────────────────────────────────────────
-- 5) AI 호출 통계
-- ─────────────────────────────────────────────
create table if not exists public.ai_usage_daily (
  day     date not null,      -- 한국 날짜
  feature text not null,      -- copy · label · recipe · upload · chat
  calls   int  not null default 0,
  primary key (day, feature)
);
comment on table public.ai_usage_daily is '기능별 하루 호출 수(한도 안에서 허용된 호출). 관리자 사용량 화면이 씀. service_role만';
alter table public.ai_usage_daily enable row level security;

-- 지금 남아 있는 하루 칸을 옮겨 둡니다. hits는 한도를 넘어 막힌 요청도 세므로 그날 상한(lib/api/quota.js)으로 자릅니다.
insert into public.ai_usage_daily (day, feature, calls)
select (window_start at time zone 'Asia/Seoul')::date, split_part(key, ':', 1),
       sum(least(hits, case split_part(key, ':', 1)
         when 'copy' then 400 when 'label' then 200 when 'recipe' then 200 when 'chat' then 5000 when 'upload' then 3000
         else hits end))::int
  from public.api_quota
 where key like '%:all'
 group by 1, 2
on conflict (day, feature) do nothing;

-- 사이트 전체 하루 칸('기능:all')에서 허용된 호출을 통계에도 더합니다. 한도 칸은 전처럼 2일 뒤 지웁니다.
create or replace function public.take_api_quota(p_key text, p_limit int, p_window_seconds int)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  kst_offset constant int := 9 * 3600;
  w timestamptz := to_timestamp(
    floor((extract(epoch from now()) + kst_offset) / p_window_seconds) * p_window_seconds - kst_offset
  );
  n int;
begin
  insert into public.api_quota as q (key, window_start, hits) values (p_key, w, 1)
  on conflict (key, window_start) do update set hits = q.hits + 1
  returning q.hits into n;

  if n <= p_limit and p_key like '%:all' then
    insert into public.ai_usage_daily as u (day, feature, calls)
    values ((now() at time zone 'Asia/Seoul')::date, split_part(p_key, ':', 1), 1)
    on conflict (day, feature) do update set calls = u.calls + 1;
  end if;

  -- 지난 창은 가끔 정리한다 (100번에 한 번꼴)
  if random() < 0.01 then
    delete from public.api_quota where window_start < now() - interval '2 days';
  end if;

  return n <= p_limit;
end;
$$;

revoke execute on function public.take_api_quota(text, int, int) from public, anon, authenticated;
grant execute on function public.take_api_quota(text, int, int) to service_role;
