# AI 모듈 사용법 (OpenRouter)

이 프로젝트에서 AI를 쓰고 싶으면 **직접 OpenRouter를 부르지 말고** 아래 두 모듈 중
자기 코드가 도는 곳에 맞는 쪽을 import 하세요.

| 쓰는 곳 | import | 왜 |
|---|---|---|
| 클라이언트 컴포넌트 (`'use client'`) | `@/lib/ai/client.js` | 키가 브라우저로 내려가면 안 되므로 `/api/ai`를 경유 |
| 서버 (Server Component, Server Action, Route Handler) | `@/lib/ai/openrouter.js` | 네트워크 한 번 덜 타고 바로 호출 |
| 모델 목록 (양쪽 공용) | `@/lib/ai/models.js` | 모델 이름은 비밀값이 아니라 어디서든 import 가능 |

## 준비

`.env.local`에 키를 넣고 **개발 서버를 다시 시작**하세요. (환경변수는 재시작해야 반영됩니다)

```
OPENROUTER_API_KEY=sk-or-v1-...
```

키는 [openrouter.ai/keys](https://openrouter.ai/keys)에서 발급받습니다.
제대로 들어갔는지는 개발 서버 없이 바로 확인할 수 있습니다.

```bash
npm run ai:check                      # 기본 모델로 두 방식 모두 시험
npm run ai:check -- smart "배 보관법"   # 모델·질문 지정
npm run ai:check -- --list            # 쓸 수 있는 모델 목록
```

## 클라이언트에서 쓰기

### 한 번에 받기 (기본)

```jsx
'use client'
import { useState } from 'react'
import { askAI } from '@/lib/ai/client.js'

export default function Example() {
  const [answer, setAnswer] = useState('')

  async function handleAsk() {
    const text = await askAI('배는 어떻게 보관해요?')
    setAnswer(text)
  }

  return <button onClick={handleAsk}>{answer || '물어보기'}</button>
}
```

### 한 글자씩 받기 (스트리밍)

`onToken`을 넘기기만 하면 스트리밍으로 바뀝니다. 반환값은 두 방식 모두
**완성된 전체 답변**이라 호출하는 쪽 구조는 그대로 둬도 됩니다.

```jsx
const text = await askAI('배는 어떻게 보관해요?', {
  onToken: (piece, sofar) => setAnswer(sofar),
})
```

- `piece` — 이번에 새로 도착한 조각
- `sofar` — 지금까지 이어 붙인 전체 문자열 (보통 이걸 그대로 state에 넣으면 됩니다)

### 대화 이어가기

`/api/ai`는 **상추봇(고객 상담) 전용**입니다. 시스템 프롬프트·모델·답변 길이는 서버가
정하므로 `system`을 보내면 400이 납니다. 클라이언트는 대화만 보내면 됩니다.

```js
const text = await askAI([
  { role: 'user', content: '배 추천해 주세요' },
  { role: 'assistant', content: '성환 배가 지금 제철이에요. /products/pear' },
  { role: 'user', content: '그건 얼마예요?' },
])
```

상추봇이 무엇을 근거로 답하는지는 아래 "상추봇 (고객 상담)" 절을 보세요.
상담이 아닌 다른 AI 기능(상품 문구 생성 등)은 서버 코드에서 `chat()`을 직접 부르세요.

### 모델 고르기

긴 모델 ID 대신 **별칭**을 씁니다. 지정하지 않으면 `fast`입니다.

```js
const text = await askAI('근거를 읽고 판단해줘', { model: 'smart' })
```

| 별칭 | 모델 | 가격 (입력/출력, 100만 토큰당) | 쓰는 곳 |
|---|---|---|---|
| `fast` **(기본)** | Claude Haiku 5.5 | $0.10 / $0.50 | 챗봇 상담처럼 짧게 자주 주고받기 |
| `smart` | Claude Sonnet 5.5 | $2.00 / $10.00 | RAG 답변처럼 근거를 읽고 판단해야 할 때 |
| `free` | Gemma 4 31B | 무료 | 개발 중 테스트 (요청 제한 빡빡함) |

`fast`·`smart` 둘 다 사진을 함께 보낼 수 있어서 따로 이미지용 모델을 두지 않았습니다.

각 별칭에는 **대체 모델**이 2개씩 붙어 있습니다. 첫 모델이 과부하거나 오류면
OpenRouter가 알아서 다음 모델로 넘기므로, 429를 덜 겪습니다.

모델을 바꾸거나 추가하려면 [src/lib/ai/models.js](../src/lib/ai/models.js) 한 파일만
고치면 됩니다. 기본 모델은 `.env.local`의 `OPENROUTER_MODEL`로도 덮을 수 있습니다.

```
OPENROUTER_MODEL=smart             # 별칭도 되고
OPENROUTER_MODEL=openai/gpt-5-mini # 모델 ID를 직접 적어도 됩니다
```

> 서버 코드(`chat()`)에서는 등록되지 않은 모델 ID도 그대로 쓸 수 있습니다.
> 하지만 **`/api/ai`를 거치는 클라이언트 요청은 등록된 별칭만** 받습니다.
> 공개 엔드포인트라서, 모르는 사람이 비싼 모델을 지정해 크레딧을 태우는 걸 막기 위함입니다.

### 취소

컴포넌트가 사라졌는데 응답이 늦게 오면 경고가 뜹니다. `signal`로 끊으세요.

```js
const controller = new AbortController()
askAI('...', { signal: controller.signal })
// 정리할 때
controller.abort()
```

## 서버에서 쓰기

```js
import { chat, chatStream } from '@/lib/ai/openrouter.js'

// 한 번에
const text = await chat('배 보관법 알려줘', { system: '한국어로 짧게 답해.' })

// 조각으로
for await (const piece of chatStream('배 보관법 알려줘')) {
  process.stdout.write(piece)
}
```

이 파일은 `import 'server-only'`가 걸려 있어서 클라이언트 컴포넌트에서 import 하면
**빌드가 실패합니다.** 실수로 키를 노출하는 걸 막기 위한 장치입니다.

## 임베딩(벡터)과 RAG 검색

"뜻이 비슷한 문단 찾기"를 하려면 문장을 숫자 배열(벡터)로 바꿔야 합니다.
PRD의 **RAG 상담**이 이걸 씁니다. 임베딩은 **서버에서만** 할 수 있습니다.

| 모듈 | 하는 일 | 쓰는 곳 |
|---|---|---|
| [src/lib/ai/embeddings.js](../src/lib/ai/embeddings.js) | 문장 → 벡터 (OpenRouter 호출) | 서버 전용 |
| [src/lib/ai/vector.js](../src/lib/ai/vector.js) | 벡터 계산 (네트워크 없음) | 어디서나 |

### 전체 흐름

```js
import { embedDocuments, embedQuery } from '@/lib/ai/embeddings.js'
import { chunkText, searchVectors } from '@/lib/ai/vector.js'
import { chat } from '@/lib/ai/openrouter.js'

// 1) 준비 단계 — 한 번만 해서 저장해 둡니다 (매 질문마다 하면 비용 낭비)
const chunks = chunkText(배송보관안내문)            // 긴 글을 1000자 조각으로
const vectors = await embedDocuments(chunks)        // 조각마다 벡터 생성
const store = chunks.map((text, i) => ({ text, vector: vectors[i] }))
// → store를 파일이나 DB에 저장

// 2) 질문이 올 때마다
const queryVector = await embedQuery('배는 어떻게 보관해요?')
const hits = searchVectors(queryVector, store, { topK: 3, minScore: 0.5 })

// 3) 찾은 조각만 근거로 답변 생성
const answer = await chat(
  `다음 자료만 근거로 답해. 자료에 없으면 "고객센터에 문의해 주세요"라고 해.\n\n${
    hits.map((h) => h.item.text).join('\n\n')
  }\n\n질문: 배는 어떻게 보관해요?`,
  { model: 'smart' },
)
```

### 임베딩 모델

| 별칭 | 모델 | 가격 | 비고 |
|---|---|---|---|
| `gemini` **(기본)** | `google/gemini-embedding-001` | $0.15 / M | 768차원. 한국어 포함 다국어에 강함 |
| `gemini-2` | `google/gemini-embedding-2` | $0.20 / M | 입력 한도가 8192 토큰으로 더 짧음 |
| `free` | `nvidia/nemotron-3.5-embed-1b:free` | 무료 | 개발 중 테스트용 |

> **임베딩 모델은 한번 고르면 바꾸지 마세요.** 모델이 다르면 벡터 공간이 달라서,
> 저장해 둔 벡터와 비교 자체가 안 됩니다. 바꾸려면 저장된 벡터를 **전부 다시** 만들어야 합니다.
> 그래서 임베딩에는 대화 모델과 달리 대체 모델을 두지 않았습니다.

### 알아둘 것

- `embedQuery()`(질문용)와 `embedDocuments()`(문서용)를 구분해 쓰세요. 제미나이는 둘을
  다르게 처리해서, 맞게 쓰면 검색이 더 잘 맞습니다.
- 돌려주는 벡터는 **항상 길이 1로 정규화**돼 있습니다. 차원을 줄여 받은 벡터는 길이가
  1이 아니어서 그냥 쓰면 유사도가 미묘하게 어긋나기 때문입니다.
- 문장 64개씩 나눠 보냅니다. 수백 개를 한 번에 넘겨도 알아서 처리합니다.
- `chunkText()`는 문단(빈 줄) 경계를 지키며 자르고, 앞 조각 끝 100자를 겹쳐 넣습니다.
  문장 중간에서 끊으면 그 조각의 뜻이 흐려져 검색 품질이 떨어지기 때문입니다.

## 옵션 (두 모듈 공통)

| 이름 | 설명 |
|---|---|
| `system` | 시스템 프롬프트 |
| `model` | 모델 별칭 또는 모델 ID (위 표 참고) |
| `temperature` | 0에 가까울수록 일관된 답변 |
| `maxTokens` | 최대 응답 길이 |
| `signal` | `AbortSignal`로 취소 |
| `onToken` | **클라이언트 전용.** 넘기면 스트리밍 |

## /api/ai 엔드포인트 (상추봇)

```
POST /api/ai
{ "input": "질문" | [{role: "user"|"assistant", content}], "stream": false }
```

- `stream: false` (기본) → `{ "text": "답변" }`
- `stream: true` → 평문 조각이 그대로 흘러나옴 (`text/plain`)
- 실패하면 `{ "error": "..." }` — 502일 때 메시지에 고객센터 번호가 들어 있어 그대로 보여주면 됩니다
- 답변에는 `/products/pear` 같은 사이트 경로가 들어갑니다. 화면에서 링크로 바꿔 보여주세요

공개 엔드포인트라 서버가 막는 것들:

| 항목 | 값 | 이유 |
|---|---|---|
| `system`, `system` 역할 메시지 | 거절 (400) | 상추봇 규칙을 덮어써 범용 AI로 쓰는 것 방지 |
| `model`·`temperature`·`maxTokens` | 무시 (서버 고정: `fast`, 0.3, 600) | 비싼 설정으로 크레딧 소모 방지 |
| 질문 길이 | 1000자 | 긴 글 밀어 넣기 방지 |
| 이전 대화 | 최근 20개 · 6000자만 사용 | 넘치면 오래된 것부터 잘라냄 (거절하지 않음) |
| 요청 횟수 | IP당 1분에 15회 (429) | 반복 호출 방지. 메모리 기반이라 서버가 여러 대면 공용 저장소로 옮길 것 |

## 상추봇 (고객 상담)

모델을 따로 학습시키지 않고, **질문과 관련된 사이트 데이터만 검색해(RAG) 시스템 프롬프트에 넣어** 답하게 합니다.
상품 설명은 관련 문서만 넣고, 비교·추천에 필요한 전체 상품의 간단한 목록은 유지합니다.
실제 입력 길이는 DB 상품 수와 검색된 문서 길이에 따라 달라집니다.

```
질문 ─ 임베딩 ─▶ search_knowledge() (벡터+키워드, 0014·0015) ─▶ 관련 문서 8개
                                                              │
프롬프트 = 상담 원칙 + 상품 한 줄 목록 + 고객센터 + 관련 문서(가격·재고·발송일은 요청 시각 기준으로 새로 만듦)
```

- **색인**: 공개된 DB 상품(`active`·`soldout`)·배송/주문/환불/회사 안내·FAQ·관리자 답변이 문서 하나씩 `knowledge_chunks`에 들어갑니다. 예시 상품·예시 생산자는 검색에 쓰지 않습니다.
  검색용 글의 해시가 같으면 다시 임베딩하지 않아서, 상품 하나를 고치면 그 하나만 임베딩 비용이 듭니다.
  가격·재고는 검색용 글에 넣지 않아 바뀌어도 다시 임베딩하지 않습니다.
- **갱신 시점**: 상담 응답 뒤 1분 간격으로, 상품 등록·수정·삭제와 관리자 답변 저장 뒤에는 바로 맞춥니다.
  직접 맞추려면 `POST /api/ai/knowledge`(관리자), 상태는 `GET /api/ai/knowledge`.
- **검색을 못 쓸 때**(검색 오류·결과 없음): 읽을 수 있는 DB 상품과 사이트 정보 전체를 넣어 답합니다. 임베딩만 실패하면 먼저 키워드 검색을 시도합니다. DB 조회가 실패한 상품은 예시 데이터로 대체하지 않습니다.
  서버 로그에 `검색을 못 써서 사이트 정보 전체로 답합니다`가 계속 보이면 색인 상태를 확인하세요.
- **상품 전체를 훑는 질문**("요즘 제철인 거 추천해 주세요")도 답할 수 있게 상품 한 줄 목록(이름·가격·제철·재고)은 항상 넣습니다.

| 파일 | 역할 |
|---|---|
| [src/lib/ai/support/knowledge.js](../src/lib/ai/support/knowledge.js) | DB 상품·재고·제철과 배송·정책을 글로 만듦. 상품 설명은 생산자 입력·확인 정보만 사용 |
| [src/lib/ai/support/documents.js](../src/lib/ai/support/documents.js) | 검색 단위 문서 목록. 문서마다 검색용 글(`search`)과 프롬프트용 글(`render`)이 따로 있음 |
| [src/lib/ai/support/retrieval.js](../src/lib/ai/support/retrieval.js) | 색인 맞추기(`syncKnowledge`)와 질문 검색(`retrieve`) |
| [src/lib/ai/support/faq.js](../src/lib/ai/support/faq.js) | 예상 질문과 답변 방법. **실제 문의가 쌓이면 여기에 추가** |
| [src/lib/ai/support/prompt.js](../src/lib/ai/support/prompt.js) | 상담 원칙(지어내지 않기, 효능 언급 금지, 약속 금지 등)과 말투, 프롬프트 조립 |

## 파일

| 파일 | 역할 |
|---|---|
| [src/lib/ai/models.js](../src/lib/ai/models.js) | 모델 별칭·대체 모델 목록. **모델 교체는 여기만 고치면 됩니다** |
| [src/lib/ai/openrouter.js](../src/lib/ai/openrouter.js) | 서버 전용 코어. `chat()`, `chatStream()` |
| [src/lib/ai/client.js](../src/lib/ai/client.js) | 클라이언트용. `askAI()` |
| [src/lib/ai/embeddings.js](../src/lib/ai/embeddings.js) | 서버 전용. `embed()`, `embedQuery()`, `embedDocuments()` |
| [src/lib/ai/vector.js](../src/lib/ai/vector.js) | 벡터 계산. `searchVectors()`, `cosineSimilarity()`, `chunkText()` |
| [src/app/api/ai/route.js](../src/app/api/ai/route.js) | 상추봇 상담 라우트 (키를 숨기고 입력을 제한) |
| [scripts/ai-check.mjs](../scripts/ai-check.mjs) | `npm run ai:check` 점검 스크립트 |

## 주의

- `OPENROUTER_API_KEY`는 **`.env.local`에만** 두세요. `.gitignore`에 포함돼 있습니다.
  git에 올라가는 파일(`.env.example`, `.env.development` 등)에는 절대 넣지 마세요.
- 변수 이름에 `NEXT_PUBLIC_`을 **붙이면 안 됩니다.** 붙이는 순간 브라우저 번들에
  키가 그대로 들어갑니다.
- 무료 모델은 분당 요청 수 제한이 있습니다. 429가 뜨면 잠시 기다리거나 유료 모델로 바꾸세요.
