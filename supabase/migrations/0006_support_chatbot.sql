-- 문의·챗봇·RAG·금지어

create table public.inquiries (
  id         uuid primary key default gen_random_uuid(),
  scope      public.inquiry_scope not null,
  buyer_id   uuid references auth.users(id) on delete set null,
  seller_id  uuid references public.seller_profiles(user_id) on delete cascade,
  category   text,
  title      text not null,
  body       text,
  status     public.inquiry_status not null default 'waiting',
  created_at timestamptz not null default now(),
  -- scope가 seller면 판매자가 반드시 지정돼야 한다
  constraint inquiries_seller_required check (scope <> 'seller' or seller_id is not null)
);

-- 답변 한 칸으로 두면 되묻기를 담지 못한다. 처음부터 1:N으로 둔다.
create table public.inquiry_messages (
  id          uuid primary key default gen_random_uuid(),
  inquiry_id  uuid not null references public.inquiries(id) on delete cascade,
  author_id   uuid references auth.users(id) on delete set null,
  author_role public.app_role not null,
  body        text not null,
  created_at  timestamptz not null default now()
);

create table public.chat_messages (
  id         uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  user_id    uuid references auth.users(id) on delete set null,
  question   text not null,
  answer     text,
  result     public.chat_result not null default 'ok',
  source     public.chat_source,
  created_at timestamptz not null default now()
);
comment on table public.chat_messages is '관리자 화면은 result가 failed·unhelpful인 것만 걸러 본다.';

create table public.chatbot_knowledge (
  id         uuid primary key default gen_random_uuid(),
  title      text not null,
  body       text not null,
  active     boolean not null default true,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table public.chatbot_cache (
  id         uuid primary key default gen_random_uuid(),
  question   text not null,
  answer     text not null,
  hits       int not null default 0,
  updated_at timestamptz not null default now()
);

create table public.chatbot_quick_buttons (
  id         uuid primary key default gen_random_uuid(),
  label      text not null,
  message    text not null,
  sort_order int not null default 0,
  active     boolean not null default true
);

-- RAG 검색용 벡터 저장소.
-- 768은 src/lib/ai/models.js의 EMBEDDING_MODELS.gemini.dimensions와 같아야 한다.
-- 임베딩 모델을 바꾸면 벡터 공간이 달라지므로 이 테이블을 전부 다시 만들어야 한다.
create table public.knowledge_chunks (
  id          uuid primary key default gen_random_uuid(),
  source_type text not null,
  source_id   uuid,
  content     text not null,
  embedding   extensions.vector(768) not null,
  updated_at  timestamptz not null default now()
);

create index knowledge_chunks_embedding_idx
  on public.knowledge_chunks
  using hnsw (embedding extensions.vector_cosine_ops);

create table public.banned_words (
  id         uuid primary key default gen_random_uuid(),
  word       text not null unique,
  category   text,
  reason     text,
  hits       int not null default 0,
  added_at   timestamptz not null default now()
);
comment on table public.banned_words is '검사는 AI가 아니라 문자열 대조로 한다. AI 생성물과 판매자가 직접 친 글 양쪽에 적용한다.';
