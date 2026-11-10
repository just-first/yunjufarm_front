-- 정산 중복 방지
--
-- 주문 하나는 정산 하나에만 들어갑니다.
-- 기존 unique(settlement_id, order_id)는 같은 정산 안의 중복만 막아서, [정산 만들기]를 동시에 누르면
-- 같은 주문이 서로 다른 두 정산에 들어갈 수 있었습니다. (앱도 넣은 뒤 겹침을 다시 확인합니다: src/lib/admin/orders.js)
-- 정산을 지우면 settlement_items도 cascade로 지워지므로, 다시 정산하는 데는 문제가 없습니다.

create unique index if not exists settlement_items_order_id_key on public.settlement_items (order_id);
