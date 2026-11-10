-- 농가와 상품. 사실(product_facts)과 글(product_copy)을 갈라 둔 것이 이 설계의 핵심이다.

create table public.farmers (
  id             uuid primary key default gen_random_uuid(),
  seller_id      uuid not null references public.seller_profiles(user_id) on delete cascade,
  name           text not null,
  region         text,
  years          int,
  image_url      text,
  quote          text,
  interview_note text,
  story          text[],
  created_at     timestamptz not null default now()
);
comment on column public.farmers.quote is '농부가 실제로 한 말. AI가 지어내면 안 된다.';
comment on column public.farmers.interview_note is '인터뷰 메모 원문. AI가 story를 쓸 때의 입력.';
comment on column public.farmers.story is 'AI가 interview_note로 작성한 소개글. 사람이 검수한다.';

create table public.products (
  id                uuid primary key default gen_random_uuid(),
  slug              text not null unique,
  seller_id         uuid not null references public.seller_profiles(user_id) on delete cascade,
  farmer_id         uuid references public.farmers(id) on delete set null,
  category          public.product_category not null,
  name              text not null,
  price             int not null check (price >= 0),
  unit              text,
  price_updated_at  timestamptz not null default now(),
  stock             int not null default 0 check (stock >= 0),
  status            public.product_status not null default 'draft',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- 지금 코드는 options 배열(products.js)과 optionPrices 객체(productDetails.js)가
-- 다른 파일에 흩어져 있어 서로 어긋날 수 있다. 한 테이블로 합친다.
create table public.product_options (
  id         uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  label      text not null,
  price      int not null check (price >= 0),
  stock      int not null default 0 check (stock >= 0),
  sort_order int not null default 0,
  unique (product_id, label)
);

-- 판매자가 넣는 사실. AI는 이 테이블을 절대 쓰지 않는다.
--
-- 컬럼 구성은 「전자상거래 등에서의 상품 등의 정보제공에 관한 고시」의
-- (20) 농축수산물 / (21) 가공식품 항목과 「식품 등의 표시·광고에 관한 법률」을 따른다.
-- 온라인 판매는 이 항목들을 상품 페이지에 표시할 의무가 있으므로, 화면용 문구가 아니라
-- 법정 항목이 테이블의 뼈대가 된다.
create table public.product_facts (
  product_id      uuid primary key references public.products(id) on delete cascade,

  -- ── 모든 카테고리 공통 (고시 공통 항목) ──
  origin            text,   -- 원산지
  producer          text,   -- 생산자 / 제조원 명칭
  producer_address  text,   -- 소재지
  net_weight        text,   -- 포장단위별 내용물의 용량(중량)
  quantity          text,   -- 수량 / 개수 / 크기
  safety_notice     text,   -- 소비자 안전을 위한 주의사항 (알레르기 유발물질 포함)
  consumer_phone    text,   -- 소비자상담 관련 전화번호 (비우면 판매자 연락처를 쓴다)
  is_imported       boolean not null default false,  -- 수입 여부
  import_declared   boolean,                          -- 수입신고를 필함 (수입품인 경우)

  -- ── 가공식품 (category = 'base') ──
  food_type       text,   -- 식품의 유형 (예: 과·채가공품, 기타가공품)
  item_report_no  text,   -- 품목보고번호
  manufactured_on date,   -- 제조연월일
  -- 2023-01-01 시행 개정으로 '유통기한'이 '소비기한'으로 바뀌었다.
  consume_by_rule text,   -- 소비기한 또는 품질유지기한 (예: 제조일로부터 12개월)
  ingredients     text,   -- 원재료명 및 함량
  nutrition       jsonb,  -- 영양성분 (표시대상 식품에 한함)
  gmo             text,   -- 유전자변형식품 해당 여부

  -- ── 농축수산물 (category = 'produce' | 'set') ──
  production_year int,    -- 생산연도
  grade           text,   -- 등급
  season          text,   -- 제철
  harvest_note    text,   -- 수확·선별 방식
  cultivation     text,   -- 재배 방식
  composition     text,   -- 상품 구성 (세트 구성품)

  -- ── 보관·포장 (고시의 '보관방법 또는 취급방법') ──
  storage_type    public.storage_type,
  storage_temp    text,
  shelf_life_days int,
  certification   text,
  packaging       text,

  -- ── AI 입력 ──
  seller_note     text,

  -- 카테고리별로만 쓰는 나머지 항목. 컬럼으로 펼치면 절반이 늘 NULL이다.
  extra           jsonb not null default '{}'::jsonb,
  updated_at      timestamptz not null default now()
);
comment on table public.product_facts is '상품정보제공고시 법정 항목. 화면 문구가 아니라 표시 의무 항목이 뼈대다.';
comment on column public.product_facts.seller_note is 'AI 글 생성의 유일한 입력. 비어 있으면 AI는 지어낼 수밖에 없다.';
comment on column public.product_facts.consume_by_rule is '2023-01-01부터 유통기한이 아니라 소비기한으로 표시한다.';

-- 표시 의무 항목 검사.
--
-- 작성 중(draft)에는 검사하지 않는다. 판매자가 상품을 한 번에 다 못 채우기 때문이다.
-- 대신 판매를 시작(status = active)하는 순간 막는다. 게시된 상품에 법정 항목이
-- 비어 있는 상태를 DB가 허용하지 않는다.
create or replace function public.missing_required_facts(p_product_id uuid)
returns text[] language plpgsql stable set search_path = '' as $$
declare
  cat     public.product_category;
  f       public.product_facts%rowtype;
  p       public.products%rowtype;
  s       public.seller_profiles%rowtype;
  fa      public.farmers%rowtype;
  missing text[] := '{}';
begin
  select * into p from public.products where id = p_product_id;
  cat := p.category;
  select * into f from public.product_facts where product_id = p_product_id;

  if not found then
    return array['상품 정보 전체'];
  end if;

  -- 상품마다 바뀌지 않는 항목은 판매자 설정과 농가 정보에서 가져온다.
  -- 상품에 적어 두면 그 값이 우선하고, 비어 있으면 아래 값으로 표시된다.
  select * into s  from public.seller_profiles where user_id = p.seller_id;
  select * into fa from public.farmers         where id = p.farmer_id;

  -- 모든 카테고리 공통 (상품정보제공고시)
  if coalesce(f.origin,     fa.region)     is null then missing := missing || '원산지'; end if;
  if coalesce(f.producer,   fa.name, s.shop_name) is null then missing := missing || '생산자/제조원'; end if;
  if f.net_weight is null then missing := missing || '내용량'; end if;

  if cat = 'base' then
    -- 가공식품: 식품 등의 표시·광고에 관한 법률 + 고시 (21)
    if f.food_type       is null then missing := missing || '식품의 유형'; end if;
    if f.item_report_no  is null then missing := missing || '품목보고번호'; end if;
    if f.ingredients     is null then missing := missing || '원재료명 및 함량'; end if;
    if f.consume_by_rule is null then missing := missing || '소비기한'; end if;
    if coalesce(f.producer_address, s.address) is null then
      missing := missing || '제조원 소재지';
    end if;
  else
    -- 농축수산물: 고시 (20)
    if f.storage_type is null then missing := missing || '보관방법'; end if;
  end if;

  if f.is_imported and f.import_declared is not true then
    missing := missing || '수입신고 필함 여부';
  end if;

  return missing;
end;
$$;

create or replace function public.check_product_publishable()
returns trigger language plpgsql set search_path = '' as $$
declare missing text[];
begin
  if new.status in ('active', 'soldout')
     and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    missing := public.missing_required_facts(new.id);
    if array_length(missing, 1) > 0 then
      raise exception '판매를 시작하려면 표시 의무 항목을 채워야 합니다: %',
        array_to_string(missing, ', ');
    end if;
  end if;
  return new;
end;
$$;

create trigger products_publishable
  before insert or update on public.products
  for each row execute function public.check_product_publishable();

-- AI가 쓰는 글. draft(작업 중)와 published(게시 중) 두 행까지만 존재한다.
create table public.product_copy (
  id              uuid primary key default gen_random_uuid(),
  product_id      uuid not null references public.products(id) on delete cascade,
  status          public.copy_status not null,
  summary         text,
  description     text[],
  taste           text,
  storage_tip     text,
  dishes          text[],
  tags            text[],
  seo_description text,
  source_hash     text,
  model           text,
  prompt_version  text,
  warnings        jsonb not null default '[]'::jsonb,
  generated_at    timestamptz,
  approved_by     uuid references auth.users(id) on delete set null,
  approved_at     timestamptz,
  unique (product_id, status)
);
comment on column public.product_copy.source_hash is 'facts+seller_note 해시. 사실이 안 바뀌었으면 재생성을 건너뛴다.';

create table public.product_images (
  id         uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  url        text not null,
  slot       public.image_slot not null,
  alt        text,
  sort_order int not null default 0
);
comment on table public.product_images is '상품 실물 사진은 AI로 생성하지 않는다. alt만 AI가 쓴다.';
