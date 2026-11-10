-- 판매 단위(product_options)를 여러 개 받고, 주문이 남은 단위는 지우지 않고 판매중단으로 둔다.
--
-- 1) 단위를 숫자 + 단위로 나눠 저장해 kg당·개당 가격을 계산한다. label('5kg')은 화면·주문 기록용으로 그대로 둔다.
-- 2) 생산자가 단위를 지울 때 진행 중인 주문이 있으면 is_active = false, stock = 0으로 판매중단만 한다(앱이 처리).
--    그 주문들이 모두 끝나면(배송완료·구매확정·취소) 아래 트리거가 판매중단 단위를 지운다.
--    지워도 order_items는 option_id만 NULL이 되고 상품명·단위·가격 스냅샷이 남는다(0012).

alter table public.product_options
  add column if not exists amount      numeric(10, 3) check (amount is null or amount > 0),
  add column if not exists amount_unit text,
  add column if not exists note        text,
  add column if not exists is_active   boolean not null default true;

comment on column public.product_options.amount is '양. label이 5kg이면 5';
comment on column public.product_options.amount_unit is '단위. g·kg(무게) / ml·L(용량) / 개·과·봉·팩·단·병·포·박스(개수)';
comment on column public.product_options.note is '구성 메모. 예: 8~10과, 110ml × 30포';
comment on column public.product_options.is_active is 'false면 판매중단. 진행 중 주문이 끝나면 orders_purge_retired_options가 지운다';

-- 주문이 끝난 상태. 이 상태가 아닌 주문이 하나라도 남아 있으면 단위를 지우지 않는다.
create or replace function public.purge_retired_options()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.status in ('delivered', 'confirmed', 'cancelled') and old.status is distinct from new.status then
    delete from public.product_options o
     where o.is_active = false
       and o.id in (select oi.option_id from public.order_items oi where oi.order_id = new.id)
       and not exists (
         select 1
           from public.order_items oi
           join public.orders od on od.id = oi.order_id
          where oi.option_id = o.id
            and od.status not in ('delivered', 'confirmed', 'cancelled')
       );
  end if;
  return null;
end;
$$;

create or replace trigger orders_purge_retired_options
  after update of status on public.orders
  for each row execute function public.purge_retired_options();

revoke execute on function public.purge_retired_options() from public, anon, authenticated;

-- 이미 있는 단위는 label('5kg', '1.9kg', '10개')에서 숫자와 단위를 나눠 채운다.
update public.product_options
   set amount      = (regexp_match(label, '^\s*([0-9]+(?:\.[0-9]+)?)\s*([^0-9\s(]+)'))[1]::numeric,
       amount_unit = (regexp_match(label, '^\s*([0-9]+(?:\.[0-9]+)?)\s*([^0-9\s(]+)'))[2]
 where amount is null
   and label ~ '^\s*[0-9]+(\.[0-9]+)?\s*[^0-9\s(]+';
