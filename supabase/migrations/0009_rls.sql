-- 행 수준 보안(RLS).
--
-- Supabase는 브라우저가 anon 키로 테이블을 직접 호출한다. 그래서 "앱 코드에서
-- where seller_id = ? 를 빠뜨리지 않기"에 기대면 안 되고, DB가 막아야 한다.
--
-- 모든 테이블에 RLS를 켠다. 정책을 만들지 않은 동작은 기본이 '거부'이고,
-- service_role 키(서버 전용)는 RLS를 우회한다.

alter table public.profiles              enable row level security;
alter table public.user_roles            enable row level security;
alter table public.buyer_profiles        enable row level security;
alter table public.addresses             enable row level security;
alter table public.consents              enable row level security;
alter table public.seller_profiles       enable row level security;
alter table public.admin_profiles        enable row level security;
alter table public.farmers               enable row level security;
alter table public.products              enable row level security;
alter table public.product_options       enable row level security;
alter table public.product_facts         enable row level security;
alter table public.product_copy          enable row level security;
alter table public.product_images        enable row level security;
alter table public.cart_items            enable row level security;
alter table public.order_groups          enable row level security;
alter table public.orders                enable row level security;
alter table public.order_items           enable row level security;
alter table public.payments              enable row level security;
alter table public.shipments             enable row level security;
alter table public.disputes              enable row level security;
alter table public.refunds               enable row level security;
alter table public.settlements           enable row level security;
alter table public.settlement_items      enable row level security;
alter table public.reviews               enable row level security;
alter table public.reports               enable row level security;
alter table public.inquiries             enable row level security;
alter table public.inquiry_messages      enable row level security;
alter table public.chat_messages         enable row level security;
alter table public.chatbot_knowledge     enable row level security;
alter table public.chatbot_cache         enable row level security;
alter table public.chatbot_quick_buttons enable row level security;
alter table public.knowledge_chunks      enable row level security;
alter table public.banned_words          enable row level security;
alter table public.banners               enable row level security;
alter table public.home_sections         enable row level security;
alter table public.notices               enable row level security;
alter table public.faqs                  enable row level security;
alter table public.policies              enable row level security;
alter table public.surveys               enable row level security;
alter table public.survey_options        enable row level security;
alter table public.survey_responses      enable row level security;
alter table public.site_settings         enable row level security;
alter table public.admin_audit_logs      enable row level security;
alter table public.point_transactions    enable row level security;
alter table public.ai_generations        enable row level security;

-- ── 계정 ───────────────────────────────────────────────
create policy "본인 프로필 조회" on public.profiles
  for select using (id = (select auth.uid()) or public.is_admin());
create policy "본인 프로필 수정" on public.profiles
  for update using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- user_roles에는 쓰기 정책을 만들지 않는다. 역할 부여는 service_role로만 한다.
-- 정책을 안 만드는 것 자체가 권한 상승을 막는 장치다.
create policy "본인 역할 조회" on public.user_roles
  for select using (user_id = (select auth.uid()) or public.is_admin());

create policy "본인 구매자정보" on public.buyer_profiles
  for all using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "관리자 구매자정보 조회" on public.buyer_profiles
  for select using (public.is_admin());

create policy "본인 배송지" on public.addresses
  for all using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "본인 동의이력 조회" on public.consents
  for select using (user_id = (select auth.uid()) or public.is_admin());
create policy "본인 동의 기록" on public.consents
  for insert with check (user_id = (select auth.uid()));

-- 판매자 정보는 상호 등 공개 항목이 있지만, 정산 계좌가 같은 행에 있다.
-- 공개용 조회는 뷰나 서버 경유로 하고 테이블 자체는 본인·관리자만 연다.
create policy "본인 판매자정보" on public.seller_profiles
  for select using (user_id = (select auth.uid()) or public.is_admin());
create policy "본인 판매자정보 수정" on public.seller_profiles
  for update using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "관리자 판매자 관리" on public.seller_profiles
  for all using (public.is_admin()) with check (public.is_admin());

create policy "관리자 프로필 조회" on public.admin_profiles
  for select using (user_id = (select auth.uid()) or public.is_admin());

-- ── 상품 ───────────────────────────────────────────────
create policy "농가 공개 조회" on public.farmers for select using (true);
create policy "판매자 자기 농가" on public.farmers
  for all using (seller_id = (select auth.uid())) with check (seller_id = (select auth.uid()));
create policy "관리자 농가 전체" on public.farmers
  for all using (public.is_admin()) with check (public.is_admin());

create policy "게시 상품 공개" on public.products
  for select using (status in ('active', 'soldout'));
create policy "판매자 자기 상품" on public.products
  for all using (seller_id = (select auth.uid())) with check (seller_id = (select auth.uid()));
create policy "관리자 상품 전체" on public.products
  for all using (public.is_admin()) with check (public.is_admin());

-- 상품에 딸린 테이블은 부모 상품의 공개 여부를 따라간다.
create policy "옵션 공개 조회" on public.product_options for select
  using (exists (select 1 from public.products p
                  where p.id = product_id and p.status in ('active','soldout')));
create policy "판매자 자기 옵션" on public.product_options for all
  using (exists (select 1 from public.products p where p.id = product_id and p.seller_id = (select auth.uid())))
  with check (exists (select 1 from public.products p where p.id = product_id and p.seller_id = (select auth.uid())));
create policy "관리자 옵션 전체" on public.product_options
  for all using (public.is_admin()) with check (public.is_admin());

create policy "사실 공개 조회" on public.product_facts for select
  using (exists (select 1 from public.products p
                  where p.id = product_id and p.status in ('active','soldout')));
create policy "판매자 자기 사실" on public.product_facts for all
  using (exists (select 1 from public.products p where p.id = product_id and p.seller_id = (select auth.uid())))
  with check (exists (select 1 from public.products p where p.id = product_id and p.seller_id = (select auth.uid())));
create policy "관리자 사실 전체" on public.product_facts
  for all using (public.is_admin()) with check (public.is_admin());

-- 게시된 글만 공개한다. 검수 중인 draft가 새어 나가면 안 된다.
create policy "게시글만 공개" on public.product_copy for select
  using (status = 'published'
         and exists (select 1 from public.products p
                      where p.id = product_id and p.status in ('active','soldout')));
create policy "판매자 자기 글" on public.product_copy for all
  using (exists (select 1 from public.products p where p.id = product_id and p.seller_id = (select auth.uid())))
  with check (exists (select 1 from public.products p where p.id = product_id and p.seller_id = (select auth.uid())));
create policy "관리자 글 전체" on public.product_copy
  for all using (public.is_admin()) with check (public.is_admin());

create policy "사진 공개 조회" on public.product_images for select
  using (exists (select 1 from public.products p
                  where p.id = product_id and p.status in ('active','soldout')));
create policy "판매자 자기 사진" on public.product_images for all
  using (exists (select 1 from public.products p where p.id = product_id and p.seller_id = (select auth.uid())))
  with check (exists (select 1 from public.products p where p.id = product_id and p.seller_id = (select auth.uid())));
create policy "관리자 사진 전체" on public.product_images
  for all using (public.is_admin()) with check (public.is_admin());

-- ── 주문 ───────────────────────────────────────────────
create policy "본인 장바구니" on public.cart_items
  for all using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "본인 주문묶음" on public.order_groups
  for select using (buyer_id = (select auth.uid()) or public.is_admin());

create policy "주문 조회" on public.orders for select using (
  public.is_admin()
  or seller_id = (select auth.uid())
  or exists (select 1 from public.order_groups g where g.id = group_id and g.buyer_id = (select auth.uid()))
);
create policy "판매자 주문 처리" on public.orders
  for update using (seller_id = (select auth.uid())) with check (seller_id = (select auth.uid()));
create policy "관리자 주문 전체" on public.orders
  for all using (public.is_admin()) with check (public.is_admin());

create policy "주문상품 조회" on public.order_items for select using (
  exists (select 1 from public.orders o where o.id = order_id)
);

create policy "결제 조회" on public.payments for select using (
  public.is_admin()
  or exists (select 1 from public.order_groups g where g.id = group_id and g.buyer_id = (select auth.uid()))
);

create policy "배송 조회" on public.shipments for select using (
  exists (select 1 from public.orders o where o.id = order_id)
);
create policy "판매자 송장 입력" on public.shipments for all
  using (exists (select 1 from public.orders o where o.id = order_id and o.seller_id = (select auth.uid())))
  with check (exists (select 1 from public.orders o where o.id = order_id and o.seller_id = (select auth.uid())));

create policy "분쟁 조회" on public.disputes for select using (
  public.is_admin()
  or exists (select 1 from public.orders o join public.order_groups g on g.id = o.group_id
              where o.id = order_id and (o.seller_id = (select auth.uid()) or g.buyer_id = (select auth.uid())))
);
create policy "관리자 분쟁 처리" on public.disputes
  for all using (public.is_admin()) with check (public.is_admin());

create policy "환불 조회" on public.refunds for select using (
  public.is_admin()
  or exists (select 1 from public.orders o join public.order_groups g on g.id = o.group_id
              where o.id = order_id and (o.seller_id = (select auth.uid()) or g.buyer_id = (select auth.uid())))
);
create policy "관리자 환불 처리" on public.refunds
  for all using (public.is_admin()) with check (public.is_admin());

-- ── 정산·리뷰·신고 ─────────────────────────────────────
create policy "본인 정산 조회" on public.settlements
  for select using (seller_id = (select auth.uid()) or public.is_admin());
create policy "관리자 정산 처리" on public.settlements
  for all using (public.is_admin()) with check (public.is_admin());

create policy "정산내역 조회" on public.settlement_items for select using (
  public.is_admin()
  or exists (select 1 from public.settlements s where s.id = settlement_id and s.seller_id = (select auth.uid()))
);

create policy "리뷰 공개 조회" on public.reviews for select
  using (status = 'visible' or buyer_id = (select auth.uid()) or public.is_admin());
create policy "구매자 리뷰 작성" on public.reviews for insert
  with check (buyer_id = (select auth.uid()));
create policy "본인 리뷰 수정" on public.reviews for update
  using (buyer_id = (select auth.uid())) with check (buyer_id = (select auth.uid()));
create policy "관리자 리뷰 전체" on public.reviews
  for all using (public.is_admin()) with check (public.is_admin());

create policy "본인 신고 조회" on public.reports
  for select using (reporter_id = (select auth.uid()) or public.is_admin());
create policy "신고 접수" on public.reports for insert
  with check (reporter_id = (select auth.uid()));
create policy "관리자 신고 처리" on public.reports
  for all using (public.is_admin()) with check (public.is_admin());

-- ── 문의·챗봇 ──────────────────────────────────────────
create policy "문의 조회" on public.inquiries for select using (
  public.is_admin() or buyer_id = (select auth.uid()) or seller_id = (select auth.uid())
);
create policy "문의 작성" on public.inquiries for insert
  with check (buyer_id = (select auth.uid()));
create policy "판매자 문의 처리" on public.inquiries for update
  using (seller_id = (select auth.uid())) with check (seller_id = (select auth.uid()));
create policy "관리자 문의 전체" on public.inquiries
  for all using (public.is_admin()) with check (public.is_admin());

create policy "문의 메시지 조회" on public.inquiry_messages for select using (
  exists (select 1 from public.inquiries q where q.id = inquiry_id)
);
create policy "문의 메시지 작성" on public.inquiry_messages for insert
  with check (author_id = (select auth.uid()));

-- 챗봇 로그는 본인 것만 본다. 관리자는 전체(실패 분석).
create policy "본인 대화 조회" on public.chat_messages
  for select using (user_id = (select auth.uid()) or public.is_admin());
create policy "관리자 대화 전체" on public.chat_messages
  for all using (public.is_admin()) with check (public.is_admin());

create policy "지식 공개 조회" on public.chatbot_knowledge for select using (active);
create policy "관리자 지식 관리" on public.chatbot_knowledge
  for all using (public.is_admin()) with check (public.is_admin());

create policy "관리자 캐시 관리" on public.chatbot_cache
  for all using (public.is_admin()) with check (public.is_admin());

create policy "빠른버튼 공개" on public.chatbot_quick_buttons for select using (active);
create policy "관리자 빠른버튼" on public.chatbot_quick_buttons
  for all using (public.is_admin()) with check (public.is_admin());

-- 벡터 조각은 브라우저에 직접 열지 않는다. 검색은 서버(service_role)를 거친다.
create policy "관리자 지식조각" on public.knowledge_chunks
  for all using (public.is_admin()) with check (public.is_admin());

create policy "관리자 금지어" on public.banned_words
  for all using (public.is_admin()) with check (public.is_admin());

-- ── 콘텐츠 ─────────────────────────────────────────────
create policy "배너 공개" on public.banners for select using (active);
create policy "관리자 배너" on public.banners for all using (public.is_admin()) with check (public.is_admin());

create policy "홈섹션 공개" on public.home_sections for select using (active);
create policy "관리자 홈섹션" on public.home_sections for all using (public.is_admin()) with check (public.is_admin());

create policy "공지 공개" on public.notices for select using (published_at is not null);
create policy "관리자 공지" on public.notices for all using (public.is_admin()) with check (public.is_admin());

create policy "FAQ 공개" on public.faqs for select using (true);
create policy "관리자 FAQ" on public.faqs for all using (public.is_admin()) with check (public.is_admin());

create policy "약관 공개" on public.policies for select using (true);
create policy "관리자 약관" on public.policies for all using (public.is_admin()) with check (public.is_admin());

create policy "설문 공개" on public.surveys for select using (active);
create policy "관리자 설문" on public.surveys for all using (public.is_admin()) with check (public.is_admin());

create policy "설문항목 공개" on public.survey_options for select using (true);
create policy "관리자 설문항목" on public.survey_options for all using (public.is_admin()) with check (public.is_admin());

create policy "본인 설문응답" on public.survey_responses for select
  using (user_id = (select auth.uid()) or public.is_admin());
create policy "설문 응답" on public.survey_responses for insert with check (true);

-- ── 운영 ───────────────────────────────────────────────
-- 배송비·사업자 정보는 화면에 쓰이므로 읽기는 공개, 쓰기는 관리자만.
create policy "설정 공개 조회" on public.site_settings for select using (true);
create policy "관리자 설정 수정" on public.site_settings
  for update using (public.is_admin()) with check (public.is_admin());

-- 감사 로그는 관리자만 보고, 쓰기는 service_role로만 한다(정책 없음).
create policy "관리자 감사로그 조회" on public.admin_audit_logs
  for select using (public.is_admin());

create policy "본인 적립금 조회" on public.point_transactions
  for select using (user_id = (select auth.uid()) or public.is_admin());

create policy "판매자 AI사용량 조회" on public.ai_generations
  for select using (seller_id = (select auth.uid()) or public.is_admin());
