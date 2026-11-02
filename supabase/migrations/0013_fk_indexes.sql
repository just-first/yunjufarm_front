-- 외래키 인덱스 (Supabase 성능 점검 0001 unindexed_foreign_keys)
--
-- 외래키에 인덱스가 없으면 부모 행을 지우거나(회원 탈퇴 → on delete set null 등)
-- 그 키로 조회할 때(내 문의 목록, 주문의 결제 내역 등) 테이블 전체를 훑는다.
-- 0008에서 빠진 26개를 채운다.

create index if not exists admin_profiles_created_by_idx       on public.admin_profiles (created_by);
create index if not exists buyer_profiles_default_address_idx  on public.buyer_profiles (default_address_id);
create index if not exists cart_items_option_id_idx            on public.cart_items (option_id);
create index if not exists chat_messages_user_id_idx           on public.chat_messages (user_id);
create index if not exists chatbot_knowledge_updated_by_idx    on public.chatbot_knowledge (updated_by);
create index if not exists disputes_order_id_idx               on public.disputes (order_id);
create index if not exists disputes_resolved_by_idx            on public.disputes (resolved_by);
create index if not exists inquiries_buyer_id_idx              on public.inquiries (buyer_id, created_at desc);
create index if not exists inquiries_order_id_idx              on public.inquiries (order_id);
create index if not exists inquiry_messages_author_id_idx      on public.inquiry_messages (author_id);
create index if not exists payments_group_id_idx               on public.payments (group_id);
create index if not exists point_transactions_order_id_idx     on public.point_transactions (order_id);
create index if not exists product_copy_approved_by_idx        on public.product_copy (approved_by);
create index if not exists products_farmer_id_idx              on public.products (farmer_id);
create index if not exists refunds_payment_id_idx              on public.refunds (payment_id);
create index if not exists refunds_processed_by_idx            on public.refunds (processed_by);
create index if not exists refunds_requested_by_idx            on public.refunds (requested_by);
create index if not exists reports_reporter_id_idx             on public.reports (reporter_id);
create index if not exists reports_resolved_by_idx             on public.reports (resolved_by);
create index if not exists reviews_buyer_id_idx                on public.reviews (buyer_id);
create index if not exists seller_profiles_approved_by_idx     on public.seller_profiles (approved_by);
create index if not exists settlement_items_order_id_idx       on public.settlement_items (order_id);
create index if not exists survey_options_survey_id_idx        on public.survey_options (survey_id);
create index if not exists survey_responses_option_id_idx      on public.survey_responses (option_id);
create index if not exists survey_responses_user_id_idx        on public.survey_responses (user_id);
create index if not exists user_roles_granted_by_idx           on public.user_roles (granted_by);
