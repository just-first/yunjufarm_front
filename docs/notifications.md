# 예약 작업 · 알림 메일

## 예약 작업

`vercel.json`의 crons가 부릅니다. Vercel 무료(Hobby)는 하루 한 번만 돕니다.

| 주소 | 시각 | 하는 일 |
|---|---|---|
| `/api/cron/orders` | 매일 00:30 UTC (09:30 KST) | 아래 4가지 |
| `/api/cron/alerts` | 매일 00:00 UTC (09:00 KST) | 관리자 '처리할 일' 메일 |
| `/api/cron/market-prices` | 매일 07:00 UTC (16:00 KST) | 시세 갱신 |

`/api/cron/orders` ([src/lib/shop/orderJobs.js](../src/lib/shop/orderJobs.js)) — 기준 값은 관리자 → 설정에서 바꿉니다.

1. **배송 중 → 배송 완료**: 택배 조회 연동이 없어 발송 = 배송 완료로 봅니다.
2. **결제 대기 만료**: '결제 대기 주문 자동 취소(분)'이 지난 결제 전 주문을 취소합니다. 가상계좌 입금 대기는 그대로 둡니다.
3. **자동 구매 확정**: 배송 완료 후 '자동 구매확정(일)'이 지나면 확정합니다.
4. **구매 후기 요청**: 배송 완료 후 '구매 후기 요청(일)'이 지나도 후기가 없으면 마이페이지 알림 + 메일(설정 시). 주문마다 한 번.

같은 호출에서 90일 지난 방문 기록(`site_visits`, 대시보드 '방문자')도 지웁니다. ([src/lib/visits.js](../src/lib/visits.js))

호출하려면 `Authorization: Bearer $CRON_SECRET`이 필요합니다. 직접 돌려 보기:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://<도메인>/api/cron/orders
```

## 메일 (Resend)

[src/lib/notify/email.js](../src/lib/notify/email.js). 아래 값이 없으면 메일만 건너뛰고 나머지는 그대로 돕니다.

| 변수 | 예 |
|---|---|
| `RESEND_API_KEY` | resend.com → API Keys |
| `MAIL_FROM` | `윤주농장 <noreply@보낸-도메인>` (Resend에서 인증한 도메인) |
| `SITE_URL` | `https://yunjufarm.example` (메일 속 링크) |

- 구매자: 구매 후기 요청 메일
- 관리자: 관리자 → 설정 → 알림 수신자 중 채널 '이메일'을 고른 사람에게, 고른 항목의 처리할 일 건수

## 알림톡

카카오 비즈니스 채널과 발송 대행사 계약이 필요해 붙이지 않았습니다. 설정 화면에서 '알림톡'을 골라도 저장만 됩니다.
