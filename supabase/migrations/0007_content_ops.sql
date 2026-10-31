-- 콘텐츠 관리와 운영

create table public.banners (
  id         uuid primary key default gen_random_uuid(),
  image_url  text not null,
  link       text,
  sort_order int not null default 0,
  active     boolean not null default true,
  starts_at  timestamptz,
  ends_at    timestamptz
);

create table public.home_sections (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null,
  title      text,
  config     jsonb not null default '{}'::jsonb,
  sort_order int not null default 0,
  active     boolean not null default true
);

create table public.notices (
  id           uuid primary key default gen_random_uuid(),
  title        text not null,
  body         text,
  pinned       boolean not null default false,
  published_at timestamptz,
  created_at   timestamptz not null default now()
);

create table public.faqs (
  id         uuid primary key default gen_random_uuid(),
  category   text,
  question   text not null,
  answer     text not null,
  sort_order int not null default 0
);

-- policies.version은 consents.version과 짝이다. 약관이 바뀌면 새 버전을 올린다.
create table public.policies (
  id           uuid primary key default gen_random_uuid(),
  kind         public.policy_kind not null,
  version      text not null,
  body         text not null,
  effective_at timestamptz not null default now(),
  unique (kind, version)
);

create table public.surveys (
  id       uuid primary key default gen_random_uuid(),
  question text not null,
  type     public.survey_type not null default 'single',
  active   boolean not null default true
);

create table public.survey_options (
  id         uuid primary key default gen_random_uuid(),
  survey_id  uuid not null references public.surveys(id) on delete cascade,
  label      text not null,
  sort_order int not null default 0
);

-- 집계값만 들고 있으면 중복 응답을 막을 수 없다.
create table public.survey_responses (
  id         uuid primary key default gen_random_uuid(),
  survey_id  uuid not null references public.surveys(id) on delete cascade,
  option_id  uuid not null references public.survey_options(id) on delete cascade,
  user_id    uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 한 행만 존재하는 설정 테이블. 키-값으로 흩뿌리면 타입이 보장되지 않는다.
create table public.site_settings (
  id                      int primary key default 1 check (id = 1),
  shipping_fee            int not null default 3500,
  free_shipping_over      int not null default 50000,
  ship_cutoff_hour        int not null default 14,
  ship_weekdays           int[] not null default '{1,2,3,4}',
  auto_confirm_days       int not null default 7,
  default_commission_rate numeric(4,2) not null default 10,
  company_name            text,
  company_ceo             text,
  company_address         text,
  company_phone           text,
  company_email           text,
  company_biz_number      text,
  company_mail_order_no   text,
  alert_recipients        text[] not null default '{}',
  updated_at              timestamptz not null default now()
);

insert into public.site_settings (id) values (1);

-- 관리자는 남의 상품을 강제 수정하고 환불을 대리 처리한다.
-- 기록이 없으면 판매자가 "내가 안 했다"고 할 때 증명할 방법이 없다.
create table public.admin_audit_logs (
  id          uuid primary key default gen_random_uuid(),
  admin_id    uuid references auth.users(id) on delete set null,
  action      text not null,
  target_type text,
  target_id   uuid,
  before      jsonb,
  after       jsonb,
  memo        text,
  created_at  timestamptz not null default now()
);

-- 잔액 숫자만 들고 있으면 왜 그 숫자인지 설명할 수 없다. 잔액은 합계로 구한다.
create table public.point_transactions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  amount     int not null,
  reason     text,
  order_id   uuid references public.orders(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.ai_generations (
  id            uuid primary key default gen_random_uuid(),
  target_type   public.ai_target not null,
  target_id     uuid,
  seller_id     uuid references public.seller_profiles(user_id) on delete set null,
  model         text,
  input_tokens  int,
  output_tokens int,
  cost_krw      numeric(10,2),
  ok            boolean not null default true,
  created_at    timestamptz not null default now()
);
