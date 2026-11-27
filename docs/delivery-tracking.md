# 택배 배송 조회 (tracker.delivery)

키만 넣으면 바로 켜집니다. 키가 없으면 예전처럼 **발송 = 배송 완료**로 동작하고, 손님에게는 택배사 조회 링크만 보입니다.

## 켜는 법

1. https://console.tracker.delivery 가입 → 앱 만들기 → **Client ID / Client Secret** 발급
2. `.env.local`과 **Railway → Variables**에 넣고 다시 배포

```
TRACKER_DELIVERY_CLIENT_ID=...
TRACKER_DELIVERY_CLIENT_SECRET=...
# 선택: 기록이 끝내 안 잡힐 때 배송 완료로 정리할 날짜 (기본 10)
TRACKER_FALLBACK_DAYS=10
```

## 켜지면 달라지는 것

| 단계 | 키 없음 | 키 있음 |
|---|---|---|
| 판매자·관리자 발송 처리 (엑셀 포함) | 배송 완료 | **배송 중** |
| 배송 완료로 바뀌는 때 | 발송 즉시 | 택배사 기록이 '배달 완료'일 때 (예약 작업 매일 09:30, 또는 손님이 '배송 상황'을 열 때) |
| 기록이 안 잡히는 송장 | — | 발송 후 `TRACKER_FALLBACK_DAYS`일 뒤 배송 완료 |
| 손님 화면 (마이페이지 배송 조회 · 주문 완료) | 택배사에서 보기 링크 | + **배송 상황** 버튼 (택배사 기록 시간순) |

구매 확정·후기 요청은 배송 완료 시각부터 셉니다.

조회하는 택배사: CJ대한통운, 우체국택배, 한진택배, 롯데택배, 로젠택배, 경동택배. 목록 밖 택배사는 키가 있어도 예전처럼 발송 즉시 배송 완료로 처리합니다.

## 택배 없이 시험해 보기

`TRACKER_TEST_CARRIER=true`를 넣으면 택배사 **테스트택배**(tracker.delivery `dev.track.dummy`)를 쓸 수 있습니다. 송장번호에 배달 완료 시각을 넣습니다.

- `2026-11-27T09:00:00Z`처럼 **지난 시각**이면 그 전 하루 동안 3시간마다 '배송 중' 기록이 있고, 마지막이 '배달 완료'입니다.
- **앞으로 올 시각**(24시간 안)이면 아직 '배송 중'입니다.
- 하루보다 오래 지났거나 너무 먼 시각이면 기록이 없다고 나옵니다.

실제 운영에서는 빼 두세요.

## 코드

- [src/lib/shop/tracker.js](../src/lib/shop/tracker.js): API 호출, 택배사 ID, 5분 캐시
- [src/lib/shop/deliveryCheck.js](../src/lib/shop/deliveryCheck.js): 배송 중 → 배송 완료 (예약 작업)
- [src/app/api/tracking/route.js](../src/app/api/tracking/route.js): 손님 조회. 우리 가게에서 보낸 송장만 조회하고, 호출 수는 `tracking` 한도로 제한합니다.
- [src/app/mypage/TrackingInfo.jsx](../src/app/mypage/TrackingInfo.jsx): 화면

## 비용

tracker.delivery는 무료 사용량이 있고, 넘으면 유료입니다. 요금은 콘솔에서 확인하세요. 조회 결과는 서버에서 5분 동안 재사용합니다.
