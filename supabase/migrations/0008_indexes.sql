-- 인덱스. auth 스키마 쪽은 Supabase가 관리한다.

create index on public.user_roles (user_id);
create index on public.addresses (user_id);
create index on public.consents (user_id, kind);
create index on public.seller_profiles (status);

create index on public.farmers (seller_id);
create index on public.products (seller_id, status);
create index on public.products (category, status);
create index on public.product_options (product_id);
create index on public.product_copy (product_id, status);
create index on public.product_images (product_id, slot);

create index on public.cart_items (user_id);
create index on public.order_groups (buyer_id, ordered_at desc);
create index on public.orders (seller_id, status);
create index on public.orders (group_id);
create index on public.order_items (order_id);
create index on public.order_items (product_id);
create index on public.shipments (order_id);
create index on public.disputes (status);
create index on public.refunds (order_id);

create index on public.settlements (seller_id, period_start);
create index on public.settlement_items (settlement_id);
create index on public.reviews (product_id, status);
create index on public.reports (status, target_type);

create index on public.inquiries (scope, status, created_at desc);
create index on public.inquiry_messages (inquiry_id);
create index on public.chat_messages (result, created_at desc);
create index on public.chat_messages (session_id);
create index on public.knowledge_chunks (source_type, source_id);

create index on public.survey_responses (survey_id);
create index on public.admin_audit_logs (target_type, target_id);
create index on public.admin_audit_logs (admin_id, created_at desc);
create index on public.point_transactions (user_id, created_at desc);
create index on public.ai_generations (seller_id, created_at desc);
