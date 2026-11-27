# yunjufarm

윤주(주)농업회사법인 농산물 직거래 쇼핑몰 (Next.js 16 App Router · React 19 · Supabase · 토스페이먼츠)

외부 농가(생산자)가 상품을 올리고, 회원과 비회원이 주문·결제하며, 관리자가 주문·결제·정산을 관리합니다.

현재 구현 기능·진행 상태·남은 작업은 [프로젝트 진행 현황 (2026-11-04)](docs/progress-2026-11-04.md)을 참고하세요. 아래 설명 중 초기 구현 상태와 달라진 내용도 이 문서에 정리했습니다.

[윤주 로컬마켓 발표 자료](docs/ppt/윤주로컬마켓_발표/README.md)에는 최신 슬라이드와 브라우저에서 여는 방법이 있습니다.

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

## 배포 환경 변수와 허용 설정

**배포 주소:** [윤주 로컬마켓](https://yunjufarmfront-production.up.railway.app/)

로컬은 [.env.example](.env.example)을 복사한 `.env.local`에, 배포는 **Railway → 프로젝트 → 웹 서비스 → Variables**에 넣습니다. `NEXT_PUBLIC_*`는 브라우저에 공개되고 빌드에 포함되므로 값을 바꾼 뒤 다시 빌드·배포하세요. 비밀값은 README, Git, 채팅에 붙여 넣지 않습니다.

```dotenv
NEXT_PUBLIC_SITE_URL=https://yunjufarmfront-production.up.railway.app
SITE_URL=https://yunjufarmfront-production.up.railway.app
```

`NEXT_PUBLIC_SITE_URL`은 네이버 로그인 주소·사이트맵·공유 미리보기에, `SITE_URL`은 메일 링크에 씁니다. 로컬에서 네이버 로그인을 테스트할 때는 두 주소를 `http://localhost:3000`으로 설정하세요.

### 채워야 할 값 한눈에 보기

**필수**는 비면 사이트가 안 돌거나 결제·로그인이 막힙니다. **선택**은 비우면 그 기능만 꺼지고 나머지는 그대로 돕니다. 발급 방법은 아래 각 절과 링크한 문서에 있습니다.

**Railway Variables (= 로컬 `.env.local`)**

| 구분 | 변수 | 비우면 |
|---|---|---|
| 필수 · 사이트 | `NEXT_PUBLIC_SITE_URL`, `SITE_URL` | 링크·사이트맵·네이버 로그인 주소가 틀어짐 |
| 필수 · DB | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` | 사이트가 안 돎 (팀 프로젝트 `hlsanjmdhxmjbgrzpzqe`) |
| 필수 · 결제 | `NEXT_PUBLIC_TOSS_CLIENT_KEY`, `TOSS_SECRET_KEY` | 결제 버튼 꺼짐 |
| 필수 · 예약 작업 | `CRON_SECRET` | 시세 수집·주문 자동 처리·관리자 알림이 안 돎 (Supabase Vault와 같은 값) |
| 선택 · AI | `OPENROUTER_API_KEY` (+ `OPENROUTER_MODEL`, `AI_MONTHLY_BUDGET_KRW`, `AI_USD_KRW`, `AI_BUDGET_WARN_AT`) | 챗봇·AI 상품 등록 꺼짐 |
| 선택 · 사업자 확인 | `DATA_GO_KR_SERVICE_KEY` | 입점 신청 때 사업자 자동 확인 안 함 |
| 선택 · 시세 | `KAMIS_CERT_KEY`, `KAMIS_CERT_ID` | 원물 시세 안 보임 |
| 선택 · 메일 | `RESEND_API_KEY`, `MAIL_FROM` | 메일 대신 사이트 안 알림만 |
| 선택 · 택배 조회 | `TRACKER_DELIVERY_CLIENT_ID`, `TRACKER_DELIVERY_CLIENT_SECRET` (+ `TRACKER_FALLBACK_DAYS`) | 발송 = 배송 완료, 택배사 링크만 ([docs/delivery-tracking.md](docs/delivery-tracking.md)) |
| 선택 · 알림톡 | `SOLAPI_API_KEY`, `SOLAPI_API_SECRET`, `SOLAPI_SENDER`, `KAKAO_PFID`, `KAKAO_TPL_*` 6개 (+ `ALIMTALK_SMS_FALLBACK`) | 알림톡 안 보냄 ([docs/alimtalk.md](docs/alimtalk.md)) |
| 선택 · 네이버 로그인 | `NEXT_PUBLIC_NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET` | 네이버 버튼 숨김 |
| 선택 · 판매자 정산 송금 | `TOSS_PAYOUT_ENABLED`, `TOSS_PAYOUT_SECURITY_KEY` (+ `TOSS_PAYOUT_SECRET_KEY`) | 토스 지급대행 버튼 숨김 (계약 후에만) |
| 선택 · 검색 등록 | `GOOGLE_SITE_VERIFICATION`, `NAVER_SITE_VERIFICATION` | 소유 확인 태그 없음 |
| 선택 · 고객센터 | `NEXT_PUBLIC_KAKAO_CHANNEL_URL` | 카카오 채널 버튼 숨김 |
| 선택 · 운영 기준 | `AUTO_CANCEL_LATE_DAYS`, `REVIEW_POINTS_PHOTO`, `REVIEW_POINTS_TEXT` | 자동 취소 꺼짐, 후기 적립 500·100원 (관리자 → 설정에서 바꾸면 그 값이 먼저) |
| 선택 · 직접 만드는 값 | `GUEST_ORDER_SECRET`, `VISIT_SALT` | `SUPABASE_SECRET_KEY`로 대신 (아래 주의) |

**로컬 시연용 — Railway에 넣지 마세요:** `TRACKER_TEST_CARRIER=true`(테스트택배), `ALIMTALK_DRY_RUN=true`(알림톡을 로그로만). 관리자 계정 발급 스크립트의 `ADMIN_PROVISION_ALLOW_PROD`도 쓸 때만 잠깐 넣습니다.

**Railway 밖에 넣는 값**

| 어디 | 무엇 |
|---|---|
| Supabase → Authentication | Site URL·Redirect URLs, 이메일 SMTP, Google 공급자 Client ID·Secret |
| Supabase → SQL (Vault) | `cron_site_url`(배포 주소), `cron_secret`(= `CRON_SECRET`) — [docs/notifications.md](docs/notifications.md) |
| 토스 상점 관리자 | API 접근 허용(IP·국가), 가상계좌 웹훅 주소 |
| 네이버 개발자센터 | 서비스 URL·Callback URL |
| Google Cloud | OAuth 클라이언트 (리디렉션은 Supabase 콜백 주소) |
| 카카오·솔라피 | 비즈니스 채널, 발신번호, 템플릿 검수 |

값을 바꾼 뒤에는 Railway에서 다시 배포해야 반영됩니다. 특히 `NEXT_PUBLIC_*`는 빌드에 들어갑니다.

### Supabase — DB, 이메일 로그인, Google 로그인

1. [Supabase Dashboard](https://supabase.com/dashboard)에서 **앱이 실제 쓰는 프로젝트**를 선택합니다. Connect 또는 Project Settings에서 Project URL을 찾아 `NEXT_PUBLIC_SUPABASE_URL`에, Settings → API Keys에서 Publishable key를 `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`에, Secret key를 `SUPABASE_SECRET_KEY`에 넣습니다. 세 값은 같은 프로젝트 것이어야 합니다. Secret key는 접근 정책을 우회할 수 있으므로 서버에만 둡니다.
2. **Authentication → URL Configuration**: Site URL에 `https://yunjufarmfront-production.up.railway.app`을 넣습니다. Redirect URLs에는 허용할 앱 주소를 등록합니다. `/auth/reset-password`는 비밀번호 재설정에, 로그인·가입을 시작한 페이지 주소는 로그인·확인 메일에 필요합니다. 여러 페이지에서 로그인 창을 열 수 있으므로 사이트 루트와 **이 도메인으로 제한한** `https://yunjufarmfront-production.up.railway.app/**`를 등록할 수 있습니다. 운영 프로젝트에는 필요하지 않은 로컬·이전 배포 주소를 남겨 두지 마세요.
3. **이메일**: Authentication에서 Email 공급자와 이메일 확인을 설정합니다. 외부 사용자가 가입·비밀번호 재설정 메일을 받아야 하면 Authentication → SMTP Settings에 발송 업체의 SMTP 정보를 등록하고 인증된 발신 주소로 시험합니다. 아래 Resend 앱 알림 키만 넣는다고 인증 메일이 설정되지는 않습니다.
4. **Google**: [Google Cloud Console](https://console.cloud.google.com/)의 Google Auth Platform에서 동의 화면을 구성하고 Clients → **Web application** OAuth 클라이언트를 만듭니다. 승인된 JavaScript 원본에 앱의 배포 주소(경로 없이)를 등록하고, **승인된 리디렉션 URI에는 앱 주소가 아니라 Supabase Google 공급자 화면에 표시된 `https://<프로젝트-ref>.supabase.co/auth/v1/callback`**을 넣습니다. 발급받은 Client ID와 Secret은 **Supabase → Authentication → Sign In / Providers → Google**에 저장합니다(Railway 변수가 아님). Testing 상태면 테스트 사용자를 추가하고, 일반 공개 전에는 Google에서 앱 공개 상태와 검수 요구 사항을 확인합니다.

### 네이버 로그인

[네이버 개발자센터](https://developers.naver.com/) → Application → 애플리케이션 등록에서 **네이버 로그인 / PC 웹**을 선택합니다. 제공 정보에 이메일(필수)·이름을 설정하고, 서비스 URL은 `https://yunjufarmfront-production.up.railway.app`, Callback URL은 `https://yunjufarmfront-production.up.railway.app/api/auth/naver/callback`을 등록합니다. 로컬 테스트용 앱을 쓰거나 로컬이 필요한 앱에만 `http://localhost:3000/api/auth/naver/callback`을 추가합니다. `NEXT_PUBLIC_NAVER_CLIENT_ID`와 `NAVER_CLIENT_SECRET`을 Railway에 넣고 다시 배포하세요. 검수 전에는 네이버에 등록한 테스트 계정으로 확인하고, 일반 사용자의 로그인은 공개 검수 후 확인합니다.

### 토스페이먼츠 — 결제 키와 서버 IP 허용

1. [토스페이먼츠 개발자센터](https://developers.tosspayments.com/) → **API 키**에서 같은 상점·같은 환경·같은 방식의 한 쌍을 골라 `NEXT_PUBLIC_TOSS_CLIENT_KEY`와 `TOSS_SECRET_KEY`에 넣습니다. 테스트 결제위젯 키는 `test_gck_`/`test_gsk_`, 테스트 개별 연동 키는 `test_ck_`/`test_sk_`입니다. 테스트와 라이브 키를 섞지 않습니다. 성공·실패 주소는 앱이 같은 도메인의 `/order/success`와 `/order/fail`로 넘깁니다.
2. **`API_KEY_ACCESS_DENIED`가 나면:** 토스 상점 관리자에서 해당 키나 상점의 API 접근 제한을 확인합니다. 등록 기준은 손님 국가나 앱 도메인이 아니라 **결제 승인 요청을 보내는 Railway 서버의 외부 송신 IP**입니다. IP 등록이 가능하면 Railway 서비스의 실제 고정 송신 IP만 허용합니다. 국가만 선택할 수 있다면 Railway 서비스 설정에서 현재 지역과 실제 송신 국가를 확인한 뒤, **미국에서 나가는 게 확인되면 미국을 추가**합니다. 한국에서 승인 API를 호출하는 환경도 실제로 사용한다면 한국은 유지합니다. 지역이나 송신 IP가 바뀌면 허용 설정도 다시 확인하세요. 제한을 통째로 끄는 것은 권장하지 않습니다.
3. 가상계좌를 운영한다면 개발자센터 **웹훅**에서 해당 환경의 입금 상태 변경 알림을 `https://yunjufarmfront-production.up.railway.app/api/payments/webhook`으로 등록하고 수신까지 확인합니다. 공개·실결제 전에는 [결제 문서](docs/toss-payment.md)를 확인하고, 테스트 키로 회원·비회원 결제 승인과 취소를 끝까지 확인합니다.

### AI·사업자 조회·시세·알림·택배·알림톡

| 서비스 | 발급·승인 방법 | 변수 |
|---|---|---|
| OpenRouter | [API Keys](https://openrouter.ai/keys) → Create Key. 사용하는 유료 모델에 필요한 잔액과 키 지출 한도를 확인합니다. `npm run ai:check`로 확인합니다. | `OPENROUTER_API_KEY` |
| 공공데이터포털 | [국세청 진위확인·상태조회](https://www.data.go.kr/data/15081808/openapi.do)와 [공정위 통신판매사업자 조회](https://www.data.go.kr/data/15126315/openapi.do)를 **각각 활용신청**하고, 마이페이지에서 일반 인증키(Decoding)를 받습니다. | `DATA_GO_KR_SERVICE_KEY` |
| KAMIS | [Open-API 이용신청](https://www.kamis.or.kr/customer/reference/openapi_write.do) 승인 후 인증키와 신청할 때 쓴 아이디를 함께 넣습니다. 공공데이터포털과 KAMIS는 `npm run api:check`로 확인합니다. | `KAMIS_CERT_KEY`, `KAMIS_CERT_ID` |
| Resend (앱 알림 메일) | [Domains](https://resend.com/domains)에서 발신 도메인을 추가하고 안내된 DNS 레코드를 등록해 인증합니다. [API Keys](https://resend.com/api-keys)에서 발송용 키를 만들고 `MAIL_FROM`에 인증 도메인의 발신 주소를 넣습니다. 관리자 → 설정에서 이메일 수신자와 알림 항목을 선택합니다. | `RESEND_API_KEY`, `MAIL_FROM` |
| 택배 조회 (선택) | [tracker.delivery 콘솔](https://console.tracker.delivery)에서 앱을 만들고 Client ID·Secret을 받습니다. | `TRACKER_DELIVERY_CLIENT_ID`, `TRACKER_DELIVERY_CLIENT_SECRET` |
| 카카오 알림톡 (선택) | 카카오 비즈니스 채널 → [솔라피](https://console.solapi.com) 가입·발신번호·채널 연동 → 템플릿 검수. 순서와 문구는 [docs/alimtalk.md](docs/alimtalk.md). 관리자 → 설정 → 알림톡에 비어 있는 값이 보입니다. | `SOLAPI_*`, `KAKAO_PFID`, `KAKAO_TPL_*` |
| 검색 등록 (선택) | [Google Search Console](https://search.google.com/search-console)·[네이버 서치어드바이저](https://searchadvisor.naver.com)에서 사이트 추가 → HTML 태그의 `content` 값 등록 → 재배포 → 소유 확인 → `/sitemap.xml` 제출. 로그인 키와는 별개입니다. | `GOOGLE_SITE_VERIFICATION`, `NAVER_SITE_VERIFICATION` |

OpenRouter의 모델·예산·환율·경고 설정은 선택이며 [.env.example](.env.example)을 따릅니다. 사업자 확인과 시세 키의 자세한 신청 방법은 [외부 API 문서](docs/external-apis.md)에 있습니다.

### 직접 만들어 쓰는 서버 비밀값과 예약 작업

- `CRON_SECRET`: 암호학적으로 안전한 난수(예: 32바이트)를 생성해 웹 서비스와 예약 작업 실행기에만 같은 값으로 저장합니다. 예약 작업은 `Authorization: Bearer <CRON_SECRET>` 헤더로 아래 경로에 GET 요청을 보내야 합니다. 헤더나 비밀값을 URL·로그에 남기지 않습니다.
- **예약 작업은 Supabase pg_cron이 부릅니다** ([docs/notifications.md](docs/notifications.md)). Vault에 `cron_site_url`·`cron_secret`을 넣어야 돕니다. 시간은 `/api/cron/alerts` 09:00, `/api/cron/orders` 09:30, `/api/cron/market-prices` 16:00(한국시간)입니다. 주문 경로는 결제 대기 만료·자동 구매 확정 등을 실제로 처리하므로 운영에서 임의 호출하지 않습니다.
- `GUEST_ORDER_SECRET`, `VISIT_SALT`: 직접 만드는 선택 변수입니다. 비우면 `SUPABASE_SECRET_KEY`를 사용하므로 **이미 운영 중이라면** 새로 설정하거나 키를 교체하기 전에 기존 비회원 주문 쿠키와 방문 집계에 미치는 영향을 확인하세요. `ADMIN_API_TOKEN`은 현재 관리자 로그인 설정에 쓰지 않습니다. 관리자 권한은 Supabase 계정과 앱 관리자 권한 설정으로 관리합니다.

## 페이지

| 구분 | 경로 |
|---|---|
| 쇼핑 | `/` 메인, `/products`, `/products/[id]`, `/cart` |
| 소개 | `/about`, `/people`, `/people/[id]` 농가, `/credits` 사진 출처 |
| 고객 | `/support` 고객센터, `/policy/[kind]` 약관·정책 |
| 주문·결제 | `/order` → `/order/success`·`/order/fail` → `/order/complete`, `/orders` 비회원 주문조회 |
| 회원 | `/mypage` (주문·배송·취소/반품), `/mypage/account`, `/auth/reset-password` |
| 판매자 | `/seller-apply` 입점 신청, `/seller` 상품 올리기, `/seller/orders` 주문 확인·발송, `/seller/settlements` 정산 내역, `/seller/inbox` 문의·구매 후기함, `/seller/settings` |
| 관리자 | `/admin/login`, `/admin` 대시보드, `orders`, `payments`, `settlements`, `products`, `sellers`, `members`, `inquiries`, `content`, `chatbot`, `banned-words`, `settings`, `usage` |

- 로그인·회원가입은 상단바 사람 아이콘을 누르면 뜨는 창에서 합니다 (이메일, Google, 네이버 — 네이버 버튼은 키를 넣어야 보임).
- 챗봇 상담은 따로 된 페이지가 아니고, 화면 오른쪽 아래 떠 있는 버튼(`ChatPanel`)에서 엽니다.
- `/orders`는 로그인한 회원이면 `/mypage#orders`로 보내고, 아니면 주문번호+비밀번호로 비회원 주문을 조회합니다.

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

토스페이먼츠 테스트 결제가 붙어 있습니다. 회원과 비회원(주문자 정보+조회 비밀번호) 모두 결제할 수 있고, 카드·간편결제·계좌이체·가상계좌·휴대폰을 받습니다.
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

## 공개 전 체크리스트

아래 항목은 설정만으로 완료 처리하지 말고 Railway 배포 주소에서 직접 확인합니다.

- [ ] **결제 우선**: 토스의 서버 IP/국가 허용 설정을 확인한 뒤 테스트 키로 회원·비회원 결제 승인 → 주문 조회 → 취소가 되는지 확인합니다. 실결제 전환은 테스트 통과와 상점 심사·계약 확인 후 따로 진행합니다.
- [ ] **로그인·메일**: 외부 사용자 기준으로 이메일 가입·재설정과 Google·네이버 로그인 복귀를 확인합니다.
- [ ] **예약 작업·알림**: 새 예약 작업 실행 이력, 시세 기준일, 관리자 알림 실제 수신을 확인합니다. 기존 Vercel과 중복 실행되지 않는지 확인합니다.
- [ ] **정책 문서**: 관리자 → 콘텐츠에서 이용약관·개인정보처리방침·교환/환불 정책을 정식 문서로 올립니다.
- [ ] **Supabase 보안**: Authentication에서 유출 비밀번호 차단(Leaked Password Protection)의 요금제 지원 여부와 설정을 확인하고, Database → Backups에서 백업·복구 범위를 확인합니다.

## 문서

- [terminology.md](docs/terminology.md) 화면 용어 기준
- [PRD.md](docs/PRD.md) 서비스 기획 · [architecture.md](docs/architecture.md) 구조도 · [benchmark.md](docs/benchmark.md) 벤치마킹
- [db-schema.md](docs/db-schema.md) DB 설계 · [toss-payment.md](docs/toss-payment.md) 결제·정산
- [ai-module.md](docs/ai-module.md) AI 모듈 · [ai-product-copy.md](docs/ai-product-copy.md) AI 상품 문구 · [recommend.md](docs/recommend.md) 추천
- [external-apis.md](docs/external-apis.md) 사업자 확인·원물 시세 API · [handoff.md](docs/handoff.md) 인수인계
- [notifications.md](docs/notifications.md) 알림·예약 작업 · [delivery-tracking.md](docs/delivery-tracking.md) 택배 조회 · [alimtalk.md](docs/alimtalk.md) 카카오 알림톡
- [deploy-vercel.md](docs/deploy-vercel.md) Vercel 배포 (예전 기록, 지금은 Railway)

## 참고

- 비로그인 장바구니만 브라우저(`localStorage`)에 두었다가, 로그인하면 서버 장바구니에 합칩니다. 회원·주문·문의는 모두 DB에 있습니다.
- 사진 출처와 라이선스는 `/credits`(`src/data/credits.js`)에 있습니다. CC BY 사진은 출처 표기를 유지해야 합니다.
- 사진·값이 아직 없는 자리는 `src/components/Placeholder.jsx`의 `<Placeholder>`·`<Tbd>`로 표시합니다.
- 협업 규칙(브랜치·커밋·PR)은 [claude.md](claude.md)를 따릅니다.
