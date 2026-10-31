-- 확장과 공용 타입. 다른 마이그레이션이 모두 이 파일에 의존한다.

create extension if not exists vector with schema extensions;

-- 계정
create type public.app_role        as enum ('buyer', 'seller', 'admin');
create type public.admin_level     as enum ('super', 'staff');
create type public.user_status     as enum ('active', 'dormant', 'withdrawn');
create type public.seller_status   as enum ('pending', 'active', 'suspended');
create type public.consent_kind    as enum ('terms', 'privacy', 'marketing', 'age14');

-- 상품
create type public.product_category as enum ('base', 'set', 'produce');
create type public.product_status   as enum ('draft', 'active', 'hidden', 'soldout');
create type public.storage_type     as enum ('실온', '냉장', '냉동');
create type public.copy_status      as enum ('draft', 'published');
create type public.image_slot       as enum ('hero', 'texture', 'contents', 'farm', 'usage');

-- 주문
create type public.order_status as enum (
  'paid', 'preparing', 'shipping', 'delivered', 'confirmed',
  'refund_requested', 'disputed', 'cancelled'
);
create type public.payment_method as enum ('card', 'transfer', 'vbank', 'easy');
create type public.payment_status as enum ('ready', 'paid', 'cancelled', 'partial_cancelled', 'failed');
create type public.dispute_status as enum ('open', 'seller_replied', 'admin_review', 'resolved');
create type public.refund_status  as enum ('requested', 'approved', 'rejected', 'done');

-- 정산·리뷰·신고
create type public.settlement_status as enum ('scheduled', 'held', 'paid');
create type public.review_status     as enum ('visible', 'hidden');
create type public.report_target     as enum ('product', 'review');
create type public.report_status     as enum ('pending', 'resolved');

-- 문의·챗봇
create type public.inquiry_scope  as enum ('site', 'seller');
create type public.inquiry_status as enum ('waiting', 'answered');
create type public.chat_result    as enum ('ok', 'unhelpful', 'failed');
create type public.chat_source    as enum ('cache', 'knowledge', 'ai');

-- 콘텐츠
create type public.policy_kind as enum ('terms', 'privacy', 'noemail');
create type public.survey_type as enum ('single', 'multiple');

-- AI
create type public.ai_target as enum ('product_copy', 'farmer_story', 'image_alt');
