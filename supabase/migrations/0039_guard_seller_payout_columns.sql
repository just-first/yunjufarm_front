-- 판매자가 REST로 자기 행을 고칠 때 지급 대행(토스 셀러) 칸까지 바꿀 수 있던 것을 막습니다.
-- 0033에서 toss_seller_id·payout_status·payout_registered_at 을 추가했는데, 0012의 보호 목록에는 빠져 있었습니다.
-- 빠져 있으면: 판매자가 payout_status='APPROVED'로 바꿔 지급 대상이 되거나 toss_seller_id를 다른 값으로 바꿀 수 있습니다.

create or replace function public.seller_profiles_before_update()
returns trigger
language plpgsql
set search_path to ''
as $$
begin
  if not public.is_privileged() and (
       new.user_id, new.status, new.commission_rate, new.approved_by, new.approved_at,
       new.biz_number, new.biz_open_date, new.biz_status, new.biz_verified_at, new.rejected_reason, new.created_at,
       new.toss_seller_id, new.payout_status, new.payout_registered_at
     ) is distinct from (
       old.user_id, old.status, old.commission_rate, old.approved_by, old.approved_at,
       old.biz_number, old.biz_open_date, old.biz_status, old.biz_verified_at, old.rejected_reason, old.created_at,
       old.toss_seller_id, old.payout_status, old.payout_registered_at
     ) then
    raise exception '입점 상태·수수료·사업자·정산 등록 정보는 직접 바꿀 수 없습니다. 관리자에게 요청해 주세요.';
  end if;

  if new.status = 'active' and old.status is distinct from 'active' then
    new.approved_at := coalesce(new.approved_at, now());
    new.approved_by := coalesce(new.approved_by, (select auth.uid()));
    new.rejected_reason := null;
  end if;
  return new;
end;
$$;
