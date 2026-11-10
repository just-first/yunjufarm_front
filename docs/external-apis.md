# 외부 API (사업자 확인 · 원물 시세)

키는 모두 `.env.local`에만 넣습니다(커밋 금지). 배포 환경에도 같은 이름으로 넣습니다(Cloudflare는 [deploy-cloudflare.md](deploy-cloudflare.md) 참고).
넣은 뒤 `npm run api:check`로 확인합니다. 키가 없는 항목은 건너뛰고, 있는 것만 실제로 불러 봅니다.

## 키 발급

| 환경 변수 | 어디서 | 쓰는 곳 |
|---|---|---|
| `DATA_GO_KR_SERVICE_KEY` | 공공데이터포털 | 사업자 확인 (국세청 + 공정위, 키 하나로 둘 다) |
| `KAMIS_CERT_KEY` · `KAMIS_CERT_ID` | KAMIS | 원물 소매 시세 |
| `CRON_SECRET` | 직접 만듦 | 시세 수집 예약 작업 보호 |

가공식품(배즙·농축액) 가격 비교는 1차에서 뺐습니다. KAMIS에는 가공식품이 없고, 쇼핑 검색 결과로 평균가를 내면
광고·묶음·용량 차이로 부정확하며 근거 없는 비교 표시는 표시광고법 문제가 될 수 있어서입니다.
DB의 `product_price_comparisons` 테이블은 2차를 위해 남겨 둡니다.

### 공공데이터포털 — `DATA_GO_KR_SERVICE_KEY`
1. [data.go.kr](https://www.data.go.kr) 회원가입
2. 아래 두 API 페이지에서 각각 **활용신청** (개발계정은 자동승인)
   - [국세청_사업자등록정보 진위확인 및 상태조회 서비스](https://www.data.go.kr/data/15081808/openapi.do)
   - [공정거래위원회_통신판매사업자 등록상세 제공 서비스](https://www.data.go.kr/data/15126315/openapi.do) (개발계정 하루 10,000회)
3. 마이페이지 → 데이터활용 → Open API → 활용신청 현황 → **일반 인증키(Decoding)** 복사
   - Encoding 키를 넣어도 코드가 풀어서 씁니다.
   - 승인 직후에는 "등록되지 않은 서비스키"가 나올 수 있습니다. 잠시 뒤 다시 확인하세요.

### KAMIS — `KAMIS_CERT_KEY` · `KAMIS_CERT_ID`
1. [kamis.or.kr](https://www.kamis.or.kr) 회원가입
2. 고객센터 → Open-API → [Open-API 이용신청](https://www.kamis.or.kr/customer/reference/openapi_write.do)
3. 승인되면 받은 인증키를 `KAMIS_CERT_KEY`, 신청한 아이디를 `KAMIS_CERT_ID`에 넣습니다.
   - 사업자 없이 업체구분 "일반"으로 신청할 수 있습니다.
   - 공공데이터포털에도 같은 가격정보 API가 있어 승인 대기 없이 쓸 수 있지만, 주소·형식이 달라 코드를 맞춰야 할 수 있습니다.

### `CRON_SECRET`
아무 긴 무작위 문자열입니다. `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`로 만들어 Vercel 환경 변수에 넣으면, Vercel Cron이 `Authorization: Bearer <값>`을 붙여 부릅니다.

## 만든 것

| 라우트 | 하는 일 |
|---|---|
| `POST /api/biz/lookup` `{ bizNumber }` | 입점 신청서 자동 채움(공정위: 상호·대표자·통신판매번호·주소) + 휴·폐업 확인(국세청) |
| `POST /api/biz/verify` `{ bizNumber, openDate, ceoName }` | 제출 때 국세청 등록 내용과 대조 (상호를 불러오지는 않음) |
| `GET /api/prices/market?items=배,사과` | 원물별 최근 소매 시세 (DB에 모은 값, 조사 지역 평균가) |
| `GET /api/cron/market-prices` | KAMIS 시세 수집 → `market_prices`. `vercel.json`이 매일 16시(KST) 부름 |

코드: `src/lib/biz/` · `src/lib/prices/` · `src/lib/external/http.js`, 시세 대상 원물 목록: `src/data/marketItems.js`

## 알아둘 것

- **KAMIS는 User-Agent가 브라우저가 아니면 연결을 끊습니다.** `fetchJson`이 넣어 주니 직접 `fetch`하지 마세요.
- KAMIS 명세 문서의 `itemcode`·`kindcode`는 실제 응답에서 `item_code`·`kind_code`입니다. 코드는 둘 다 받습니다.
- 주말·공휴일은 KAMIS 조사가 없어, 수집은 자료가 있는 날까지 최대 7일 거슬러 올라갑니다.
- 공정위 조회는 통신판매업 신고를 한 사업자만 나옵니다. 안 나오면 직접 입력을 열어 두세요.
- 시세를 화면에 보여 줄 때는 **기준일·출처·단위를 반드시 함께** 표시합니다(표시광고법).
- **테스트용 사업자번호 `000-00-00000`**: 국세청·공정위 조회 없이 입점 신청이 접수됩니다(개업일자·대표자는 아무 값). 관리자 승인은 그대로 필요하고, 관리자 화면에 '테스트 번호'로 표시됩니다. 실제 오픈 전에 이 번호의 판매자는 정리하세요. (`src/lib/biz/businessNumber.js`의 `TEST_BIZ_NUMBER`)
- 사업자 확인 라우트는 로그인이 붙기 전이라 IP당 분당 10회로 막아 둡니다. 로그인이 생기면 세션 확인을 넣으세요.
