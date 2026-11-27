# 예약 작업 · 알림 메일

## 예약 작업

Supabase **pg_cron**이 정해진 시각에 배포 주소(Railway)의 `/api/cron/*`를 `Authorization: Bearer <CRON_SECRET>`으로 부릅니다 ([0035_cron_schedule.sql](../supabase/migrations/0035_cron_schedule.sql)). `vercel.json` crons는 Railway 이전 후 지웠습니다.

처음 한 번(또는 주소·비밀값이 바뀌면) Supabase SQL Editor에서 Vault에 넣습니다. 비밀값은 Railway의 `CRON_SECRET`과 같아야 합니다.

```sql
select vault.create_secret('https://yunjufarmfront-production.up.railway.app', 'cron_site_url');
select vault.create_secret('<CRON_SECRET 값>', 'cron_secret');
```

확인: `select * from cron.job;` · `select * from cron.job_run_details order by start_time desc limit 10;` · `select status_code, left(content, 200) from net._http_response order by created desc limit 10;`

| 주소 | 시각 | 하는 일 |
|---|---|---|
| `/api/cron/orders` | 매일 00:30 UTC (09:30 KST) | 아래 5가지 |
| `/api/cron/alerts` | 매일 00:00 UTC (09:00 KST) | 관리자 '처리할 일' 메일 |
| `/api/cron/market-prices` | 매일 07:00 UTC (16:00 KST) | 시세 갱신 |

`/api/cron/orders` ([src/lib/shop/orderJobs.js](../src/lib/shop/orderJobs.js)) — 기준 값은 관리자 → 설정에서 바꿉니다.

1. **배송 중 → 배송 완료**: 택배 조회 키가 있으면 택배사 기록이 배달 완료인 주문만, 없으면 모두 정리합니다. ([delivery-tracking.md](delivery-tracking.md))
2. **결제 대기 만료**: '결제 대기 주문 자동 취소(분)'이 지난 결제 전 주문을 취소합니다. 가상계좌 입금 대기는 그대로 둡니다.
3. **자동 구매 확정**: 배송 완료 후 '자동 구매확정(일)'이 지나면 확정합니다.
4. **구매 후기 요청**: 배송 완료 후 '구매 후기 요청(일)'이 지나도 후기가 없으면 마이페이지 알림 + 메일(설정 시). 주문마다 한 번.
5. **판매자 발송 기한 알림**: 아직 안 보낸 주문(결제 완료·상품 준비 중) 중 오늘이 발송 기한이거나 기한이 지난 주문을 판매자에게 알립니다. 주문마다 '오늘 마감' 한 번, '기한 지남' 한 번. 메일은 판매자마다 한 통으로 묶습니다.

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
- 판매자: 새 주문(결제 완료 때) · 발송 기한(위 5번) · 새 상품 문의. 판매자 정보의 이메일(없으면 계정 이메일)로 보내고, 판매자 정보 → '알림 메일 받기'(`seller_profiles.notify_orders`)를 끄면 메일만 멈춥니다. 판매자 센터 위쪽 사이트 알림은 항상 남습니다. ([src/lib/seller/alerts.js](../src/lib/seller/alerts.js))
  - 발송 기한 = 발송 요일의 마감 시각 전 결제면 그날, 아니면 다음 발송 요일. 판매자가 정하지 않았으면 관리자 → 설정의 발송 요일·마감 시각.
- 관리자: 관리자 → 설정 → 알림 수신자 중 채널 '이메일'을 고른 사람에게, 고른 항목의 처리할 일 건수

## 알림톡

솔라피 키·카카오 채널·템플릿 ID를 넣으면 바로 나갑니다. 넣기 전에는 아무것도 보내지 않습니다. 켜는 법·템플릿 문구: [alimtalk.md](alimtalk.md)
