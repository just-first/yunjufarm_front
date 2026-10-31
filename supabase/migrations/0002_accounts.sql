-- 계정과 권한. 인증 자체는 Supabase Auth(auth.users)가 담당한다.

create table public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  name       text,
  phone      text,
  status     public.user_status not null default 'active',
  created_at timestamptz not null default now()
);
comment on table public.profiles is 'auth.users 1:1 확장. 이메일·비밀번호는 auth.users가 원본이라 여기 두지 않는다.';

-- 역할을 profiles가 아닌 별도 테이블에 두는 이유:
-- profiles는 본인이 수정할 수 있어야 하는데(이름·연락처), 같은 테이블에 역할이 있으면
-- 브라우저에서 update 한 번으로 스스로 관리자가 될 수 있다.
create table public.user_roles (
  user_id    uuid not null references auth.users(id) on delete cascade,
  role       public.app_role not null,
  granted_at timestamptz not null default now(),
  granted_by uuid references auth.users(id) on delete set null,
  primary key (user_id, role)
);

create table public.buyer_profiles (
  user_id            uuid primary key references auth.users(id) on delete cascade,
  default_address_id uuid,
  marketing_opt_in   boolean not null default false
);

create table public.addresses (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  label      text,
  recipient  text not null,
  phone      text not null,
  postcode   text not null,
  address1   text not null,
  address2   text,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.buyer_profiles
  add constraint buyer_profiles_default_address_fkey
  foreign key (default_address_id) references public.addresses(id) on delete set null;

-- 전자상거래법상 '언제 어느 버전에 동의했는지'가 남아야 한다. 현재값만으로는 증명이 안 된다.
create table public.consents (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references auth.users(id) on delete cascade,
  kind      public.consent_kind not null,
  version   text not null,
  agreed    boolean not null,
  agreed_at timestamptz not null default now()
);

create table public.seller_profiles (
  user_id            uuid primary key references auth.users(id) on delete cascade,
  shop_name          text not null,
  biz_number         text not null,
  mail_order_number  text,
  ceo                text,
  -- 사업장 소재지. 가공식품의 '제조원 소재지' 표시에 쓰이므로 상품마다 받지 않고 여기서 가져온다.
  address            text,
  contact_phone      text,
  contact_email      text,
  status             public.seller_status not null default 'pending',
  commission_rate    numeric(4,2) not null default 10,
  settlement_bank    text,
  settlement_account text,
  settlement_holder  text,
  approved_by        uuid references auth.users(id) on delete set null,
  approved_at        timestamptz,
  created_at         timestamptz not null default now()
);
comment on column public.seller_profiles.settlement_account is '민감정보. 목록 조회에서 select *로 끌어오지 말 것.';

create table public.admin_profiles (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  level      public.admin_level not null default 'staff',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 가입하면 프로필과 buyer 역할을 자동으로 만든다.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, name)
    values (new.id, new.raw_user_meta_data ->> 'name');
  insert into public.buyer_profiles (user_id) values (new.id);
  insert into public.user_roles (user_id, role) values (new.id, 'buyer');
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 로그인 시 발급되는 JWT에 역할을 심는다. RLS가 매번 user_roles를 조회하지 않아도 된다.
-- Supabase 공식 예제는 역할을 하나만 담지만, 겸업(구매자+판매자)이 있어 배열로 담는다.
create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  claims jsonb;
  roles  text[];
begin
  select array_agg(role::text) into roles
    from public.user_roles
   where user_id = (event ->> 'user_id')::uuid;

  claims := event -> 'claims';
  claims := jsonb_set(claims, '{user_roles}', to_jsonb(coalesce(roles, array[]::text[])));
  return jsonb_set(event, '{claims}', claims);
end;
$$;

grant usage on schema public to supabase_auth_admin;
grant execute on function public.custom_access_token_hook to supabase_auth_admin;
revoke execute on function public.custom_access_token_hook from authenticated, anon, public;
grant select on table public.user_roles to supabase_auth_admin;

-- 정책에서 쓰는 역할 검사 헬퍼. jsonb_exists를 쓰는 이유는 ? 연산자가
-- 클라이언트 라이브러리의 파라미터 자리표시자와 충돌할 수 있기 때문이다.
create or replace function public.has_role(role_name text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(pg_catalog.jsonb_exists(auth.jwt() -> 'user_roles', role_name), false);
$$;

create or replace function public.is_admin()
returns boolean language sql stable set search_path = ''
as $$ select public.has_role('admin'); $$;
