-- 상품 당도 성적서 (농업기술센터 등에 맡겨 잰 당도 결과지)
-- 판매자가 결과지 사진을 올리면 AI가 당도·측정일·기관을 읽고, 판매자가 확인한 값만 저장합니다. (src/lib/catalog/brix.js)
-- 상품 상세에 "당도 13.2 Brix · 2026-11-20 ○○농업기술센터 측정 · 이 날 잰 이 시료 기준"으로 보입니다.
--
-- 상품마다 하나(가장 최근에 저장한 것)만 둡니다. 결과지 사진은 비공개 버킷 seller-documents의
-- <판매자 id>/brix/<상품 id>/... 에 두고 화면에는 내보내지 않습니다(증빙 보관용).
-- 쓰기는 서버(secret key)가 상품 주인인지 확인한 뒤에만 합니다 — 브라우저에서 직접 쓰는 정책은 두지 않습니다.
-- 새 표만 만들고 기존 표는 건드리지 않습니다.

create table if not exists public.product_brix_certificates (
  product_id    uuid primary key references public.products (id) on delete cascade,
  seller_id     uuid not null references auth.users (id) on delete cascade,
  brix          numeric(4, 1) not null check (brix >= 0 and brix <= 40),
  measured_on   date not null,
  agency        text not null check (char_length(agency) between 1 and 60),
  sample_note   text check (char_length(sample_note) <= 120),
  document_path text check (char_length(document_path) <= 300),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

comment on table public.product_brix_certificates is '상품 당도 성적서. 판매자가 확인한 값만 저장 (상품당 1개, 최근 것)';
comment on column public.product_brix_certificates.brix is '당도(Brix, °Bx). 0~40';
comment on column public.product_brix_certificates.measured_on is '측정(의뢰) 날짜 — 이 날 잰 이 시료 기준';
comment on column public.product_brix_certificates.agency is '측정 기관 (예: ○○군농업기술센터)';
comment on column public.product_brix_certificates.sample_note is '시료 설명 (품종·수량 등), 없으면 null';
comment on column public.product_brix_certificates.document_path is '결과지 사진 경로 (seller-documents 비공개 버킷)';

create index if not exists product_brix_certificates_seller_id_idx on public.product_brix_certificates (seller_id);

alter table public.product_brix_certificates enable row level security;

-- 손님: 게시 중(판매 중·품절)이고 판매자가 운영 중인 상품의 성적서만 (products의 '게시 상품 공개'와 같은 조건)
drop policy if exists "당도 성적서 공개 조회" on public.product_brix_certificates;
create policy "당도 성적서 공개 조회" on public.product_brix_certificates
  for select
  using (
    exists (
      select 1 from public.products p
      where p.id = product_brix_certificates.product_id
        and p.status = any (array['active'::public.product_status, 'soldout'::public.product_status])
        and public.seller_is_active(p.seller_id)
    )
  );

drop policy if exists "판매자 자기 성적서 조회" on public.product_brix_certificates;
create policy "판매자 자기 성적서 조회" on public.product_brix_certificates
  for select
  using (seller_id = (select auth.uid()));

drop policy if exists "관리자 성적서 전체" on public.product_brix_certificates;
create policy "관리자 성적서 전체" on public.product_brix_certificates
  for select
  using (public.is_admin());

-- 쓰기는 서버만. 정책이 없어 어차피 막히지만 권한도 걷어 둡니다.
revoke insert, update, delete, truncate on public.product_brix_certificates from anon, authenticated;
grant select on public.product_brix_certificates to anon, authenticated;
grant all on public.product_brix_certificates to service_role;
