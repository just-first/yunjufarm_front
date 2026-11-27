# 카카오 알림톡

코드는 다 들어가 있습니다. **키와 템플릿 ID만 넣으면 바로 나갑니다.** 넣기 전에는 아무것도 보내지 않고, DB도 읽지 않습니다.

- 발송: [src/lib/notify/alimtalk.js](../src/lib/notify/alimtalk.js) (발송 대행: 솔라피 SOLAPI)
- 주문 알림: [src/lib/notify/orderAlimtalk.js](../src/lib/notify/orderAlimtalk.js), [src/lib/seller/alerts.js](../src/lib/seller/alerts.js), [src/lib/admin/alertDigest.js](../src/lib/admin/alertDigest.js)
- 켜고 끄기: 관리자 → 설정 → **알림톡** (종류별 체크, 미리보기)

## 켜는 순서

1. **카카오 비즈니스 채널**을 만들고 비즈니스 인증을 받습니다. (business.kakao.com)
2. **솔라피** 가입 → 발신번호 등록 → 카카오 채널 연동 → 채널 ID(`KA01PF…`)를 받습니다.
3. 솔라피에서 아래 **템플릿 문구를 그대로** 등록하고 검수를 받습니다. (보통 1~3일) 통과하면 템플릿 ID(`KA01TP…`)가 나옵니다.
4. `.env.local`과 Railway Variables에 넣고 다시 배포합니다.

| 변수 | 값 |
|---|---|
| `SOLAPI_API_KEY`, `SOLAPI_API_SECRET` | 솔라피 콘솔 → API Key |
| `SOLAPI_SENDER` | 등록한 발신번호 (숫자만) |
| `KAKAO_PFID` | 채널 ID |
| `KAKAO_TPL_…` | 템플릿별 ID (아래 표) |
| `ALIMTALK_SMS_FALLBACK` | `true`면 알림톡 실패 시 문자로 대신 보냄 (문자 요금 별도). 기본은 안 보냄 |

5. 관리자 → 설정 → 알림톡에서 확인합니다. 비어 있는 값은 이름과 받는 곳이 노란 칸에 뜨고, 종류마다 '문구 복사'로 등록할 문구를 바로 복사할 수 있습니다.

템플릿 ID가 없는 종류는 건너뜁니다. 그래서 검수가 끝난 것부터 하나씩 켜도 됩니다.

## 템플릿 문구

`#{…}`까지 글자 하나 다르지 않게 등록해야 합니다. 바꾸려면 `TEMPLATES`의 `text`도 같이 바꾸세요.

| 받는 사람 | 언제 | 변수 |
|---|---|---|
| 구매자 | 결제 완료 | `KAKAO_TPL_ORDER_PAID` |
| 구매자 | 발송 처리 (관리자·판매자) | `KAKAO_TPL_SHIPPED` |
| 구매자 | 배송 완료 (택배 조회 연동 또는 관리자 '배송 완료') | `KAKAO_TPL_DELIVERED` |
| 판매자 | 새 주문 | `KAKAO_TPL_SELLER_NEW_ORDER` |
| 판매자 | 발송 기한 (예약 작업, 하루 한 번) | `KAKAO_TPL_SELLER_SHIP_LATE` |
| 관리자 | 처리할 일 (예약 작업, 하루 한 번) | `KAKAO_TPL_ADMIN_DIGEST` |

**KAKAO_TPL_ORDER_PAID**
```
[윤주 로컬마켓] 주문이 접수됐어요.

주문번호: #{주문번호}
상품: #{상품}
결제금액: #{금액}원

농부님이 준비해서 보내 드릴게요.
주문 확인: #{링크}
```

**KAKAO_TPL_SHIPPED**
```
[윤주 로컬마켓] 상품을 보냈어요.

상품: #{상품}
보낸 곳: #{판매자}
택배: #{택배사} #{송장번호}

배송 조회: #{링크}
```

**KAKAO_TPL_DELIVERED**
```
[윤주 로컬마켓] 상품이 도착했어요.

상품: #{상품}

받아 보신 뒤 후기를 남겨 주시면 농부님께 큰 힘이 돼요.
후기 쓰기: #{링크}
```

**KAKAO_TPL_SELLER_NEW_ORDER**
```
[윤주 로컬마켓] 새 주문이 들어왔어요.

상품: #{상품}
금액: #{금액}원
보낼 날짜: #{발송기한}까지

주문 확인: #{링크}
```

**KAKAO_TPL_SELLER_SHIP_LATE**
```
[윤주 로컬마켓] #{제목}

보내신 뒤에는 송장 번호를 꼭 넣어 주세요.
주문 확인: #{링크}
```

**KAKAO_TPL_ADMIN_DIGEST**
```
[윤주 로컬마켓 관리자] #{제목}

#{항목}

대시보드: #{링크}
```

## 받는 번호

- 구매자: 주문서의 **받는 분 연락처** (선물 주문이면 받는 분에게 갑니다)
- 판매자: 판매자 정보의 **연락처** (`seller_profiles.contact_phone`)
- 관리자: 설정 → 알림 수신자 중 채널 '알림톡'을 고른 사람의 연락처

휴대폰 번호(010 등)가 아니면 보내지 않습니다.

## 키 없이 시험해 보기

`ALIMTALK_DRY_RUN=true`를 넣으면 실제로 보내지 않고, 결제·발송·배송 완료 때 **보냈다면 나갔을 문구**를 서버 로그에 `[alimtalk:시험]`으로 남깁니다. 관리자 화면에도 '시험 모드'로 보입니다. 실제 발송 전에는 꼭 빼세요.

## 참고

- 응답 뒤에(`after`) 보내므로 결제·발송 처리가 느려지지 않고, 실패해도 주문에는 영향이 없습니다. 실패는 서버 로그에 `[alimtalk]`로 남습니다.
- 알림톡은 정보성 문구만 됩니다. 광고 문구를 넣으면 검수에서 떨어집니다.
- 링크는 `SITE_URL`(없으면 `NEXT_PUBLIC_SITE_URL`) 기준입니다. 배포 주소로 맞춰 두세요.
