# yunjufarm

윤주(주)농업회사법인 농산물 직거래 쇼핑몰 (Next.js 16 App Router · React 19 · Supabase · 토스페이먼츠)

외부 농가(생산자)가 상품을 올리고, 회원이 사서 결제하고, 관리자가 주문·결제·정산을 관리합니다.

현재 구현 기능·진행 상태·남은 작업은 [프로젝트 진행 현황 (2026-11-04)](docs/progress-2026-11-04.md)을 참고하세요. 아래 설명 중 초기 구현 상태와 달라진 내용도 이 문서에 정리했습니다.

## 실행

```bash
npm install
cp .env.example .env.local   # 처음 한 번, 값을 채워 주세요 (커밋 금지)
npm run dev                  # 개발 서버 (http://localhost:3000)
npm run build                # 배포용 빌드
npm run start                # 빌드 결과 실행
npm run lint                 # oxlint
npm run ai:check             # OpenRouter 설정 확인 (-- --list: 모델 목록)
npm run api:check            # 사업자 확인·시세 API 키 확인
```

`.env.local`에 필요한 값 (자세한 설명은 `.env.example`):

- **Supabase**: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` (팀 DB)
- **AI**: `OPENROUTER_API_KEY` 외 예산 설정
- **결제**: `NEXT_PUBLIC_TOSS_CLIENT_KEY`, `TOSS_SECRET_KEY` (같은 종류의 키끼리)
- **외부 API**: `DATA_GO_KR_SERVICE_KEY`, `KAMIS_CERT_KEY`, `KAMIS_CERT_ID`
- **기타**: `ADMIN_API_TOKEN`, `CRON_SECRET`

배포는 Cloudflare Workers(OpenNext)이고, 같은 이름으로 환경 변수를 넣습니다. 설정·크론·되돌리는 법은 [docs/deploy-cloudflare.md](docs/deploy-cloudflare.md)에 있습니다. Vercel로 옮길 때를 위해 `vercel.json`(시세 크론, 매일 07:00 UTC)도 남겨 두었습니다.

## 페이지

| 구분 | 경로 |
|---|---|
| 쇼핑 | `/` 메인, `/products`, `/products/[id]`, `/cart` |
| 소개 | `/about`, `/people`, `/people/[id]` 농가, `/credits` 사진 출처 |
| 고객 | `/support` 고객센터, `/policy/[kind]` 약관·정책 |
| 주문·결제 | `/order` → `/order/success`·`/order/fail` → `/order/complete` |
| 회원 | `/mypage` (주문·배송·취소/반품), `/mypage/account`, `/auth/reset-password` |
| 판매자 | `/seller-apply` 입점 신청, `/seller` 상품 올리기, `/seller/orders` 주문 확인·발송, `/seller/settlements` 정산 내역, `/seller/inbox` 문의·구매 후기함, `/seller/settings` |
| 관리자 | `/admin/login`, `/admin` 대시보드, `orders`, `payments`, `settlements`, `products`, `sellers`, `members`, `inquiries`, `content`, `chatbot`, `banned-words`, `settings`, `usage` |

- 로그인·회원가입은 상단바 사람 아이콘을 누르면 뜨는 창에서 합니다 (이메일, Google).
- 챗봇 상담은 따로 된 페이지가 아니고, 화면 오른쪽 아래 떠 있는 버튼(`ChatPanel`)에서 엽니다.
- 예전 `/orders` 주소는 `/mypage#orders`로 보냅니다.

## 구조

```
src/
  app/            라우트. 폴더 = 주소, page.jsx = 화면
    api/          서버 API (orders, payments, cart, seller, admin, ai, chatbot …)
    globals.css   공통 스타일 / market.css 쇼핑몰 화면 스타일
  components/     여러 화면이 함께 쓰는 조각 (Header, AuthContext, CartContext, ChatPanel …)
  data/           고정 데이터 (회사 정보, 정책 문구, 사진 출처 등)
  lib/
    db/           Supabase 클라이언트 (서버용 db()는 service role)
    shop/         장바구니·주문·구매 후기·문의 (구매자)
    catalog/      상품·판매자 상품·입점 신청
    seller/       판매자 센터 주문·정산
    admin/        관리자 기능
    payments/     토스페이먼츠 API
    ai/           OpenRouter AI 모듈
    auth/ account/ api/ biz/ prices/ content/ settings/ external/
supabase/
  migrations/     DB 마이그레이션 (0001~)
  seed.sql
scripts/          ai-check, api-check, create-admin(관리자 계정 발급), seed-yunju-products
docs/             문서 (아래)
```

- 기본은 **서버 컴포넌트**입니다. 브라우저 기능(`useState` 등)이 필요한 파일만 첫 줄에 `'use client'`를 적습니다.
- 서버 전용 코드는 `import 'server-only'`로 막습니다. 비밀 키는 서버에만 있습니다.
- `@/` 는 `src/` 를 가리킵니다 (`jsconfig.json`).

## 결제

토스페이먼츠 테스트 결제가 붙어 있습니다. 회원만 결제할 수 있고, 카드·간편결제·계좌이체·가상계좌·휴대폰을 받습니다.
테스트 키라 돈은 나가지 않지만, 주문·결제·재고 차감은 팀 DB에 실제로 쌓입니다.
흐름·관리자/생산자 기능·남은 일은 [docs/toss-payment.md](docs/toss-payment.md)에 있습니다.

## AI 기능

AI를 쓰고 싶으면 **직접 OpenRouter를 부르지 말고** 공용 모듈을 import 하세요.
자세한 사용법은 [docs/ai-module.md](docs/ai-module.md)에 있습니다.

```js
// 클라이언트 컴포넌트에서 — 한 번에 받기 (기본)
import { askAI } from '@/lib/ai/client.js'
const text = await askAI('배는 어떻게 보관해요?')

// 한 글자씩 받기 — onToken만 추가하면 됩니다
const text = await askAI('배는 어떻게 보관해요?', {
  onToken: (piece, sofar) => setAnswer(sofar),
})

// 서버(Server Action 등)에서
import { chat } from '@/lib/ai/openrouter.js'
const text = await chat('배는 어떻게 보관해요?')
```

모델은 긴 ID 대신 별칭으로 고릅니다. 목록은 `npm run ai:check -- --list`.

| 별칭 | 모델 | 쓰는 곳 |
|---|---|---|
| `fast` (기본) | Claude Haiku 5.5 | 챗봇 상담처럼 짧게 자주 주고받기 |
| `smart` | Claude Sonnet 5.5 | RAG 답변처럼 근거를 읽고 판단해야 할 때 |
| `free` | Gemma 4 31B | 개발 중 테스트 |

RAG 상담에 쓸 **벡터 검색**도 준비돼 있습니다 (임베딩은 제미나이).

```js
import { embedDocuments, embedQuery } from '@/lib/ai/embeddings.js'  // 서버 전용
import { chunkText, searchVectors } from '@/lib/ai/vector.js'

const chunks = chunkText(안내문)                      // 긴 글을 조각으로
const vectors = await embedDocuments(chunks)          // 미리 만들어 저장
const hit = searchVectors(await embedQuery(질문), 저장된조각들, { topK: 3 })
```

`OPENROUTER_API_KEY`는 서버에만 남고 브라우저로 내려가지 않습니다 ([발급](https://openrouter.ai/keys)).
AI 에이전트(Claude Code 등)용 지침은 [AGENTS.md](AGENTS.md)에 있습니다.

## 문서

- [terminology.md](docs/terminology.md) 화면 용어 기준
- [PRD.md](docs/PRD.md) 서비스 기획 · [architecture.md](docs/architecture.md) 구조도 · [benchmark.md](docs/benchmark.md) 벤치마킹
- [db-schema.md](docs/db-schema.md) DB 설계 · [toss-payment.md](docs/toss-payment.md) 결제·정산
- [ai-module.md](docs/ai-module.md) AI 모듈 · [ai-product-copy.md](docs/ai-product-copy.md) AI 상품 문구 · [recommend.md](docs/recommend.md) 추천
- [external-apis.md](docs/external-apis.md) 사업자 확인·원물 시세 API · [handoff.md](docs/handoff.md) 인수인계
- [deploy-cloudflare.md](docs/deploy-cloudflare.md) Cloudflare 배포

## 참고

- 비로그인 장바구니만 브라우저(`localStorage`)에 두었다가, 로그인하면 서버 장바구니에 합칩니다. 회원·주문·문의는 모두 DB에 있습니다.
- 사진 출처와 라이선스는 `/credits`(`src/data/credits.js`)에 있습니다. CC BY 사진은 출처 표기를 유지해야 합니다.
- 사진·값이 아직 없는 자리는 `src/components/Placeholder.jsx`의 `<Placeholder>`·`<Tbd>`로 표시합니다.
- 협업 규칙(브랜치·커밋·PR)은 [claude.md](claude.md)를 따릅니다.
