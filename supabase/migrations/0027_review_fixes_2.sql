-- 0026 재검토에서 나온 버그 수정
--
-- 1) edit_seller_product: 상품 행을 잠근 뒤 관리자 숨김을 다시 확인합니다.
--    앱이 처음 읽은 상품으로만 검사하면, 그사이 관리자가 숨긴 상품을 저장이 다시 판매로 덮어씁니다.
--    (서버 키는 숨김 잠금 트리거 products_guard_moderation를 통과하므로 함수 안에서 막아야 합니다)
-- 2) 레시피 교체(지우고 넣기)를 한 트랜잭션으로. 넣기가 실패하면 지운 레시피도 되돌립니다.
--    상품 고치기는 상품과 레시피를 같은 트랜잭션에서 바꿉니다.

-- ─────────────────────────────────────────────
-- 레시피 교체
-- ─────────────────────────────────────────────
/*
 * 이 생산자가 저장한 같은 원물·요리의 AI 레시피를 지우고 새로 넣습니다. 다른 생산자·관리자 레시피는 건드리지 않습니다.
 *   p_recipes: {titles: [지울 요리 이름], rows: [{title, summary, ...}]}
 *   produce_item·seller_id·source는 인자로 정하므로 rows에 있어도 무시합니다.
 */
create or replace function public.save_seller_recipes(p_seller uuid, p_key text, p_recipes jsonb)
returns void language plpgsql set search_path = ''
as $$
declare v_row jsonb;
begin
  if p_seller is null or coalesce(p_key, '') = '' then
    raise exception '레시피를 저장할 생산자·원물이 없습니다.';
  end if;
  delete from public.recipes
   where produce_item = p_key and source = 'ai' and seller_id = p_seller
     and title in (select jsonb_array_elements_text(coalesce(p_recipes->'titles', '[]')));
  for v_row in select * from jsonb_array_elements(coalesce(p_recipes->'rows', '[]')) loop
    perform public._json_insert('public.recipes',
      (v_row - 'id' - 'produce_item' - 'seller_id' - 'source')
        || jsonb_build_object('produce_item', p_key, 'seller_id', p_seller, 'source', 'ai'));
  end loop;
end;
$$;

revoke execute on function public.save_seller_recipes(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.save_seller_recipes(uuid, text, jsonb) to service_role;

-- ─────────────────────────────────────────────
-- 상품 고치기 (0026에서 인자 p_recipes 추가)
-- ─────────────────────────────────────────────
drop function if exists public.edit_seller_product(uuid, jsonb, jsonb, jsonb, jsonb, jsonb);

/*
 * 판매 단위·facts·사진·문구·상품 행·레시피를 한 트랜잭션으로 바꿉니다. 판매중단으로 남긴 단위 수를 돌려줍니다.
 *   p_product: 바꿀 상품 칸 (id·seller_id·farmer_id·slug·hidden_reason·created_at은 무시)
 *   p_options: [{id?, label, price, ...}] 있던 단위는 id로 고치고, 없으면 새로 넣습니다.
 *              빠진 단위는 진행 중 주문이 있으면 판매중단(이름 비켜 두기), 없으면 지웁니다.
 *   p_facts·p_images·p_copy: 통째로 바꿉니다. p_copy가 null이면 문구를 지웁니다.
 *   p_recipes: null이면 레시피를 건드리지 않습니다. 아니면 save_seller_recipes의 p_recipes
 *              (생산자·원물은 저장된 상품 행에서 정합니다)
 */
create or replace function public.edit_seller_product(
  p_id uuid, p_product jsonb, p_options jsonb, p_facts jsonb, p_images jsonb, p_copy jsonb, p_recipes jsonb default null
) returns int language plpgsql set search_path = ''
as $$
declare
  v_hidden text;
  v_seller uuid;
  v_key text;
  v_keep uuid[];
  v_removed uuid[];
  v_busy uuid[];
  v_row jsonb;
begin
  select hidden_reason, seller_id into v_hidden, v_seller from public.products where id = p_id for update;
  if not found then
    raise exception '상품을 찾을 수 없습니다.' using errcode = 'P0002';
  end if;
  -- 잠근 뒤의 값으로 다시 봅니다. 앱이 읽은 뒤 관리자가 숨겼을 수 있습니다.
  if v_hidden is not null and p_product->>'status' in ('active', 'soldout') then
    raise exception '관리자가 숨긴 상품은 판매로 바꿀 수 없습니다. 관리자에게 문의해 주세요.' using errcode = '42501';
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
    -- id는 요청에서 온 글자라 uuid로 바꾸기 전에 이 상품 단위인지(v_keep) 글자로 먼저 봅니다.
    if v_row->>'id' = any (v_keep::text[]) then
      perform public._json_update('public.product_options', 'id', (v_row->>'id')::uuid, v_row - 'id' - 'product_id');
    else
      perform public._json_insert('public.product_options', (v_row - 'id') || jsonb_build_object('product_id', p_id));
    end if;
  end loop;

  -- 상품 행. 판매 시작 검사 트리거(products_publishable)가 새 facts로 돕니다.
  perform public._json_update('public.products', 'id', p_id,
    p_product - 'id' - 'seller_id' - 'farmer_id' - 'slug' - 'hidden_reason' - 'created_at');

  -- 레시피는 고친 상품의 원물(없으면 이름)에 붙습니다. (앱 recipeKeyOf와 같은 기준)
  if jsonb_typeof(p_recipes) = 'object' then
    select coalesce(nullif(produce_item, ''), name) into v_key from public.products where id = p_id;
    perform public.save_seller_recipes(v_seller, v_key, p_recipes);
  end if;

  return coalesce(array_length(v_busy, 1), 0);
end;
$$;

revoke execute on function public.edit_seller_product(uuid, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.edit_seller_product(uuid, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb) to service_role;
