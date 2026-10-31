-- 관리자 답변(chatbot_cache)이 어느 상담(chat_messages)에서 나왔는지 잇는다.
--
-- docs/db-schema.md에는 있었지만 0006에서 빠졌던 컬럼이다.
-- 상추봇이 답하지 못한 상담에 관리자가 답을 달면 그 상담의 id가 여기 남고,
-- "아직 답이 안 달린 실패 상담" = 자기 id를 가리키는 cache 행이 없는 failed·unhelpful 상담이다.
-- 상담 기록이 지워져도 답변은 남겨야 하므로 set null로 둔다.

alter table public.chatbot_cache
  add column source_message_id uuid references public.chat_messages(id) on delete set null;

-- 상담 하나에는 답변 하나만 단다.
create unique index chatbot_cache_source_message_id_key
  on public.chatbot_cache (source_message_id)
  where source_message_id is not null;

create index on public.chat_messages (result, created_at desc);
