<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## AI 기능은 이미 만들어진 모듈을 쓰세요

**AI·LLM·챗봇 관련 작업이면 코드를 새로 짜기 전에 [docs/ai-module.md](docs/ai-module.md)를 먼저 읽으세요.**
OpenRouter 연동은 이미 되어 있습니다. `fetch('https://openrouter.ai/...')`를 새로 쓰거나
`openai`·`@anthropic-ai/sdk` 같은 패키지를 설치하지 마세요.

| 작업 위치 | import 할 것 | 함수 |
|---|---|---|
| 클라이언트 컴포넌트 (`'use client'`) | `@/lib/ai/client.js` | `askAI(input, options)` |
| 서버 (Server Component / Action / Route Handler) | `@/lib/ai/openrouter.js` | `chat()`, `chatStream()` |
| 임베딩·RAG 검색 (서버) | `@/lib/ai/embeddings.js` | `embedQuery()`, `embedDocuments()` |
| 벡터 계산 (어디서나) | `@/lib/ai/vector.js` | `searchVectors()`, `cosineSimilarity()`, `chunkText()` |
| 모델 목록·별칭 (양쪽 공용) | `@/lib/ai/models.js` | `MODELS`, `EMBEDDING_MODELS` |

```js
// 클라이언트: 한 번에 받기가 기본
const text = await askAI('배 보관법 알려줘')

// 한 글자씩 받기 — onToken만 추가하면 됨. 반환값은 둘 다 전체 답변
const text = await askAI('배 보관법 알려줘', { onToken: (piece, sofar) => setAnswer(sofar) })

// 대화 모델 별칭: fast = Claude Haiku 5.5 (기본) · smart = Claude Sonnet 5.5 · free = 테스트용
const text = await askAI('근거를 읽고 판단해줘', { model: 'smart' })

// RAG 검색 (서버에서만)
const vectors = await embedDocuments(chunkText(안내문))   // 미리 만들어 저장
const queryVector = await embedQuery(질문)
const hits = searchVectors(queryVector, 저장된조각들, { topK: 3 })
```

지켜야 할 것:

- **`OPENROUTER_API_KEY`에 `NEXT_PUBLIC_`을 붙이지 마세요.** 붙이는 순간 키가 브라우저 번들에
  그대로 들어갑니다. 브라우저에서 오는 요청은 반드시 `/api/ai` 라우트를 거칩니다.
- **`OPENROUTER_API_KEY`를 `.env.development`에 넣지 마세요.** 그 파일은 git에 올라갑니다.
  외부 서비스 키는 `.env.local`에만 둡니다.
- `src/lib/ai/openrouter.js`와 `embeddings.js`는 `import 'server-only'`가 걸려 있습니다.
  클라이언트 컴포넌트에서 import 하면 빌드가 실패합니다 — 이건 버그가 아니라 의도된
  안전장치입니다. 그 경우 `@/lib/ai/client.js`를 쓰세요.
- 모델 ID를 코드 여기저기 하드코딩하지 말고 `src/lib/ai/models.js`에 별칭으로 추가하세요.
- `/api/ai`는 공개 엔드포인트라 **등록된 별칭만** 받습니다. 임의의 모델 ID는 400으로 거절됩니다.
- **임베딩 모델은 한번 고르면 바꾸지 마세요.** 모델이 다르면 벡터 공간이 달라서, 저장해 둔
  벡터와 비교가 안 됩니다. 바꾸려면 저장된 벡터를 전부 다시 만들어야 합니다.
- 동작 확인은 `npm run ai:check`, 모델 목록은 `npm run ai:check -- --list`.

## 그 외 프로젝트 규칙

- 경로 별칭 `@/` = `src/` (`jsconfig.json`)
- 기본은 서버 컴포넌트. 브라우저 API가 필요한 파일에만 첫 줄에 `'use client'`
- 브랜치·커밋 규칙은 [claude.md](claude.md), 구조 설명은 [README.md](README.md)
- 커밋 메시지는 한글, `[Feat] - 제목` 형식 (`.gitmessage` 참고)
