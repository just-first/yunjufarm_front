-- 상추봇 RAG 검색 — 벡터(의미) 검색 + 키워드 검색을 합친 하이브리드 검색
--
-- 흐름
--   1) 상품·레시피·FAQ·정책을 저장할 때 섹션별로 쪼개 임베딩해 knowledge_chunks에 넣는다(서버).
--      content_hash가 같으면 다시 임베딩하지 않는다. 상품이 숨김·삭제되면 is_active를 끈다.
--   2) 질문이 오면 서버가 질문을 임베딩해 search_knowledge()를 부르고, 상위 몇 개만 프롬프트에 넣는다.
--
-- 한국어는 Postgres 기본 전문 검색이 형태소를 지원하지 않아 키워드 쪽은 pg_trgm(3글자 조각)을 쓴다.
-- 상품명·용량처럼 정확한 단어는 키워드가, "부모님 선물로 뭐가 좋아요?" 같은 질문은 벡터가 잘 찾는다.
--
-- 임베딩 차원은 0006에서 768로 정했다. 모델을 고를 때 768차원(또는 dimensions=768 지정 가능한) 다국어 모델을 쓴다.
-- 모델을 바꾸면 전체를 다시 임베딩해야 한다.

alter table public.knowledge_chunks
  add column section      text,                              -- 기본정보 · 보관법 · 레시피 · FAQ · 정책 …
  add column chunk_index  int not null default 0,            -- 긴 섹션을 여러 조각으로 나눴을 때 순서
  add column content_hash text,                              -- 바뀐 섹션만 다시 임베딩하기 위한 해시
  add column is_active    boolean not null default true;     -- 비공개·품절·삭제된 상품은 검색에서 뺀다

comment on column public.knowledge_chunks.source_type is 'product · recipe · faq · policy · cache';

-- 같은 원본·섹션·순서의 조각은 하나만 둔다(저장할 때 upsert 기준).
alter table public.knowledge_chunks
  add constraint knowledge_chunks_source_key
  unique nulls not distinct (source_type, source_id, section, chunk_index);

create index knowledge_chunks_content_trgm_idx
  on public.knowledge_chunks using gin (content extensions.gin_trgm_ops);

/**
 * 하이브리드 검색. 의미 검색 순위와 키워드 검색 순위를 RRF(Reciprocal Rank Fusion)로 합친다.
 * query_embedding을 null로 넘기면 키워드 검색만 한다(임베딩 모델을 정하기 전에도 쓸 수 있다).
 * 서버(service_role)에서만 부른다.
 */
create or replace function public.search_knowledge(
  query_text      text,
  query_embedding extensions.vector(768) default null,
  match_count     int default 8,
  rrf_k           int default 50
)
returns table (
  id          uuid,
  source_type text,
  source_id   uuid,
  section     text,
  content     text,
  score       double precision
)
language sql stable set search_path = ''
as $$
  with semantic as (
    select k.id,
           row_number() over (order by k.embedding operator(extensions.<=>) query_embedding) as rank
      from public.knowledge_chunks k
     where query_embedding is not null and k.is_active
     order by k.embedding operator(extensions.<=>) query_embedding
     limit least(match_count, 50) * 2
  ),
  keyword as (
    select k.id,
           row_number() over (order by extensions.word_similarity(query_text, k.content) desc) as rank
      from public.knowledge_chunks k
     where k.is_active and query_text operator(extensions.<%) k.content
     order by extensions.word_similarity(query_text, k.content) desc
     limit least(match_count, 50) * 2
  )
  select k.id, k.source_type, k.source_id, k.section, k.content,
         coalesce(1.0 / (rrf_k + s.rank), 0) + coalesce(1.0 / (rrf_k + w.rank), 0) as score
    from semantic s
    full outer join keyword w on w.id = s.id
    join public.knowledge_chunks k on k.id = coalesce(s.id, w.id)
   order by score desc
   limit least(match_count, 50);
$$;

revoke execute on function public.search_knowledge(text, extensions.vector, int, int) from public, anon, authenticated;
grant  execute on function public.search_knowledge(text, extensions.vector, int, int) to service_role;
