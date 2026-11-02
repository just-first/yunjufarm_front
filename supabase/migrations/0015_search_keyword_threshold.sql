-- search_knowledge()의 키워드 검색 기준을 한국어 질문에 맞게 낮춘다.
--
-- pg_trgm의 <% 연산자는 기본 기준(word_similarity 0.6)을 써서, 질문 전체가 문서에 거의 그대로 있어야 걸린다.
-- "배송비 얼마예요"처럼 문서에 없는 말("얼마예요")이 섞이면 0.3 안팎이라 아무것도 못 찾았다.
-- 실제 질문으로 재 보니 맞는 문서는 0.20~0.33, 엉뚱한 문서는 최대 0.125여서 0.15로 둔다.
--
-- 기준값은 함수 설정(SET pg_trgm.word_similarity_threshold)으로 바꿀 수 없어서(Supabase 권한) 조건에 직접 쓴다.
-- 그래서 키워드 쪽은 trigram 인덱스 대신 전체를 훑는데, 조각이 수천 개 수준까지는 문제없다.
-- 더 커지면 ilike '%단어%'(trigram 인덱스를 탄다)로 먼저 거른 뒤 점수를 매긴다.
-- (인자는 0014와 같아서 실행 권한은 그대로 유지된다)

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
     where k.is_active and extensions.word_similarity(query_text, k.content) >= 0.15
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
