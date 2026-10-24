# AI 모듈 사용법 (OpenRouter)

이 프로젝트에서 AI를 쓰고 싶으면 **직접 OpenRouter를 부르지 말고** 아래 두 모듈 중
자기 코드가 도는 곳에 맞는 쪽을 import 하세요.

| 쓰는 곳 | import | 왜 |
|---|---|---|
| 클라이언트 컴포넌트 (`'use client'`) | `@/lib/ai/client.js` | 키가 브라우저로 내려가면 안 되므로 `/api/ai`를 경유 |
| 서버 (Server Component, Server Action, Route Handler) | `@/lib/ai/openrouter.js` | 네트워크 한 번 덜 타고 바로 호출 |

## 준비

`.env.local`에 키를 넣고 **개발 서버를 다시 시작**하세요. (환경변수는 재시작해야 반영됩니다)

```
OPENROUTER_API_KEY=sk-or-v1-...
```

모델을 바꾸고 싶으면 `OPENROUTER_MODEL`도 함께 넣으면 됩니다. 비워두면
`google/gemini-2.0-flash-exp:free`를 씁니다.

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
| `model` | 이 호출에만 다른 모델 사용 |
| `temperature` | 0에 가까울수록 일관된 답변 |
| `maxTokens` | 최대 응답 길이 |
| `signal` | `AbortSignal`로 취소 |
| `onToken` | **클라이언트 전용.** 넘기면 스트리밍 |

## /api/ai 엔드포인트

모듈을 안 쓰고 직접 부를 수도 있습니다.

```
POST /api/ai
{ "input": "질문" | [{role, content}], "system": "...", "model": "...", "stream": false }
```

- `stream: false` (기본) → `{ "text": "답변" }`
- `stream: true` → 평문 조각이 그대로 흘러나옴 (`text/plain`)

공개 엔드포인트라 **메시지 30개 / 전체 8000자** 제한이 걸려 있습니다.
모자라면 [src/app/api/ai/route.js](../src/app/api/ai/route.js)의 상수를 조정하세요.

## 주의

- `OPENROUTER_API_KEY`는 `.env.local`에만 두세요. `.gitignore`에 포함돼 있습니다.
- 변수 이름에 `NEXT_PUBLIC_`을 **붙이면 안 됩니다.** 붙이는 순간 브라우저 번들에
  키가 그대로 들어갑니다.
- 무료 모델은 분당 요청 수 제한이 있습니다. 429가 뜨면 잠시 기다리거나 유료 모델로 바꾸세요.
