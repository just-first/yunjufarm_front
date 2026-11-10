-- 관리자 답변(chatbot_cache)이 어느 상담(chat_messages)에서 나왔는지 잇는다.
--
-- docs/db-schema.md에는 있었지만 0006에서 빠졌던 컬럼이다.
-- 상추봇이 답하지 못한 상담에 관리자가 답을 달면 그 상담의 id가 여기 남고,
-- "아직 답이 안 달린 실패 상담" = 자기 id를 가리키는 cache 행이 없는 failed·unhelpful 상담이다.
-- 상담 기록이 지워져도 답변은 남겨야 하므로 set null로 둔다.
--
-- 팀 DB에는 마이그레이션 기록 없이 수동으로 먼저 적용됐었다. 다시 실행해도 안전하게 if not exists로 둔다.
-- (chat_messages (result, created_at desc) 인덱스는 0008에 이미 있어 여기서 만들지 않는다. 중복분은 0012가 지운다)

alter table public.chatbot_cache
  add column if not exists source_message_id uuid references public.chat_messages(id) on delete set null;

-- 상담 하나에는 답변 하나만 단다.
create unique index if not exists chatbot_cache_source_message_id_key
  on public.chatbot_cache (source_message_id)
  where source_message_id is not null;
