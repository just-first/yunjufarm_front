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

### 대화 이어가기 · 시스템 프롬프트

```js
const text = await askAI(
  [
    { role: 'user', content: '배 추천해 주세요' },
    { role: 'assistant', content: '나주 신고배가 좋아요.' },
    { role: 'user', content: '그건 얼마예요?' },
  ],
  { system: '너는 윤주농업법인의 친절한 상담원이야. 모르면 지어내지 말고 고객센터를 안내해.' },
)
```

### 모델 고르기

긴 모델 ID 대신 **별칭**을 씁니다. 지정하지 않으면 `fast`입니다.

```js
const text = await askAI('이 문의를 배송/교환/기타로 분류해줘', { model: 'cheap' })
```

| 별칭 | 모델 | 가격 (입력/출력, 100만 토큰당) | 쓰는 곳 |
|---|---|---|---|
| `fast` **(기본)** | `anthropic/claude-haiku-5.5` | $0.10 / $0.50 | 챗봇 상담처럼 짧게 자주 주고받기 |
| `balanced` | `google/gemini-3-flash-preview` | $0.50 / $3.00 | 상품 설명 생성 등 품질이 필요한 작업 |
| `smart` | `anthropic/claude-opus-4.6` | $5.00 / $25.00 | 복잡한 추론. 반복 호출 주의 |
| `cheap` | `qwen/qwen3-235b-a22b-2507` | $0.09 / $0.55 | 분류·요약을 대량으로 |
| `free` | `google/gemma-4-31b-it:free` | 무료 | 개발 중 테스트 (요청 제한 빡빡함) |
| `vision` | `google/gemini-3.1-flash-lite` | $0.25 / $1.50 | 사진을 함께 보낼 때 |

각 별칭에는 **대체 모델**이 2개씩 붙어 있습니다. 첫 모델이 과부하거나 오류면
OpenRouter가 알아서 다음 모델로 넘기므로, 무료 모델의 잦은 429를 덜 겪습니다.

모델을 바꾸거나 추가하려면 [src/lib/ai/models.js](../src/lib/ai/models.js) 한 파일만
고치면 됩니다. 기본 모델은 `.env.local`의 `OPENROUTER_MODEL`로도 덮을 수 있습니다.

```
OPENROUTER_MODEL=balanced          # 별칭도 되고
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

## 옵션 (두 모듈 공통)

| 이름 | 설명 |
|---|---|
| `system` | 시스템 프롬프트 |
| `model` | 모델 별칭 또는 모델 ID (위 표 참고) |
| `temperature` | 0에 가까울수록 일관된 답변 |
| `maxTokens` | 최대 응답 길이 |
| `signal` | `AbortSignal`로 취소 |
| `onToken` | **클라이언트 전용.** 넘기면 스트리밍 |

## /api/ai 엔드포인트

모듈을 안 쓰고 직접 부를 수도 있습니다.

```
POST /api/ai
{ "input": "질문" | [{role, content}], "system": "...", "model": "fast", "stream": false }
```

- `stream: false` (기본) → `{ "text": "답변" }`
- `stream: true` → 평문 조각이 그대로 흘러나옴 (`text/plain`)
- `model`은 **별칭만** 허용 (모델 ID를 넣으면 400)

공개 엔드포인트라 **메시지 30개 / 전체 8000자** 제한이 걸려 있습니다.
모자라면 라우트 파일의 상수를 조정하세요.

## 파일

| 파일 | 역할 |
|---|---|
| [src/lib/ai/models.js](../src/lib/ai/models.js) | 모델 별칭·대체 모델 목록. **모델 교체는 여기만 고치면 됩니다** |
| [src/lib/ai/openrouter.js](../src/lib/ai/openrouter.js) | 서버 전용 코어. `chat()`, `chatStream()` |
| [src/lib/ai/client.js](../src/lib/ai/client.js) | 클라이언트용. `askAI()` |
| [src/app/api/ai/route.js](../src/app/api/ai/route.js) | 키를 숨기는 중계 라우트 |
| [scripts/ai-check.mjs](../scripts/ai-check.mjs) | `npm run ai:check` 점검 스크립트 |

## 주의

- `OPENROUTER_API_KEY`는 `.env.local`에만 두세요. `.gitignore`에 포함돼 있습니다.
- 변수 이름에 `NEXT_PUBLIC_`을 **붙이면 안 됩니다.** 붙이는 순간 브라우저 번들에
  키가 그대로 들어갑니다.
- 무료 모델은 분당 요청 수 제한이 있습니다. 429가 뜨면 잠시 기다리거나 유료 모델로 바꾸세요.
