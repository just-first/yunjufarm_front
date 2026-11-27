-- 관리자 → 설정 → 알림톡: 종류별로 끈 알림 (src/lib/notify/alimtalk.js TEMPLATES의 key)
-- 비어 있으면 템플릿 ID가 있는 알림은 모두 보냅니다.
alter table public.site_settings add column if not exists alimtalk_off text[] not null default '{}';
comment on column public.site_settings.alimtalk_off is '끈 알림톡 종류 (orderPaid, shipped, delivered, sellerNewOrder, sellerShipLate, adminDigest)';
