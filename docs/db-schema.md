# 상품 DB 스키마 설계

판매자가 **사실**을 넣으면 AI가 **글**을 채우고, 승인된 것만 상품 페이지에 나가는 구조.
DB를 만들기 전에 어떤 컬럼이 필요한지 정리한 문서다.

전제 세 가지 (2026-10-31 확정):
- **역할은 구매자 · 판매자 · 관리자 셋이다**
- **판매자가 여럿이다** — 입점·정산·수수료가 있는 마켓플레이스
- **가격을 노출한다** — 장바구니·주문까지 간다

## 설계 원칙 — 컬럼을 3종으로 나눈다

지금 `src/data/productDetails.js`에는 성격이 다른 값이 한 객체에 섞여 있다.

```js
storageTemp: '0~4℃, 하나씩 감싸서 보관',   // 사실 — 틀리면 상품이 상한다
taste: '과즙이 풍부하고 육질이 단단함',      // 글 — AI가 써도 된다
stock: 12,                                 // 시스템 — 주문마다 바뀐다
```

섞어두면 **AI 재생성 한 번에 재고나 보관온도가 날아간다.** 그래서 모든 컬럼에 꼬리표를 단다.

| 꼬리표 | 뜻 | 누가 쓰나 | AI가 건드리나 |
|---|---|---|---|
| **F** | 사실 | 판매자만 | **절대 금지** |
| **W** | 글 | AI 초안 → 사람 승인 | 가능 |
| **S** | 시스템 | 자동 | — |

가격·재고·원산지·소비기한이 F다. 여기를 AI가 건드리면 허위표시이자 배송 사고다.

## 테이블 관계

```
auth.users  ← Supabase Auth가 관리 (비밀번호·소셜·세션·MFA). 우리가 안 만든다
   │
   ├─ profiles         (이름·연락처)
   ├─ user_roles       (buyer / seller / admin — 겸업 가능)
   │
   ├─ buyer_profiles ──┬── addresses   (배송지)
   │                   └── consents    (약관 동의 이력)
   ├─ admin_profiles   (level: super / staff)
   │
   └─ seller_profiles ─┬── farmers ────── (판매자 > 농가 관리 화면에서 등록)
                       └── products ──┬── product_options
                                      ├── product_facts   (F · 1:1)
                                      ├── product_copy    (W · draft/published)
                                      ├── product_images
                                      └── farmer_id ──► farmers  (등록 시 선택만)

banned_words      (금지어 사전 — 저장 시 검사)
ai_generations    (생성 이력 · 비용 — 관리자 '사용량' 메뉴)
```

`product_facts`와 `product_copy`를 **반드시 갈라야** 하는 이유:
- 글을 재생성해도 사실이 안 건드려진다
- 승인 전 초안이 페이지로 새지 않는다
- 수정 주체가 다르다 (사실 = 판매자, 글 = 검수자)

---

---

# 계정과 권한 (Supabase Auth 기준)

**인증은 Supabase Auth에 맡긴다. `users` 테이블을 직접 만들지 않는다.**

Supabase가 `auth` 스키마를 관리하므로 아래는 **우리가 만들지 않아도 되는 것**이다.

| 우리가 안 만듦 | Supabase가 주는 것 |
|---|---|
| `users` (이메일·비밀번호) | `auth.users` — 비밀번호 해시(bcrypt), 이메일 인증, 재설정 |
| `user_identities` | `auth.identities` — 한 계정에 여러 소셜 연결 기본 지원 |
| 세션·토큰 관리 | JWT 발급·갱신, `session_version` 상당 기능 |
| 로그인 시도 제한 | rate limiting 내장 |
| 2단계 인증 | MFA 내장 |

> 직접 만들면 비밀번호 재설정·이메일 인증·MFA·속도 제한을 전부 우리가 짜야 한다.

## profiles — auth.users 확장

Supabase 관례대로 `auth.users.id`를 그대로 PK로 쓰는 1:1 테이블을 둔다.

| 컬럼 | 타입 | | 설명 |
|---|---|---|---|
| `id` | uuid PK FK → `auth.users(id)` | S | `on delete cascade` |
| `name` | text | F | |
| `phone` | text | F | 카카오는 안 줄 수 있어 주문 때 따로 받는다 |
| `status` | enum | S | `active` `dormant` `withdrawn` |
| `created_at` | timestamptz | S | |

이메일·비밀번호는 여기 **중복 저장하지 않는다.** `auth.users`가 원본이다.

가입 직후 자동 생성되도록 `auth.users`에 트리거를 건다 (Supabase 표준 패턴).

## user_roles — 역할 (겸업 허용)

**한 사람이 구매자이면서 판매자일 수 있다.** 판매자용 페이지는 나중에 따로 만들 예정이다.

이건 Supabase가 **공식 문서에서 권장하는 RBAC 패턴과 같은 구조**다.

```sql
create type app_role as enum ('buyer', 'seller', 'admin');

create table public.user_roles (
  user_id    uuid references auth.users(id) on delete cascade,
  role       app_role not null,
  granted_at timestamptz default now(),
  primary key (user_id, role)
);
```

- 가입하면 트리거가 `buyer` 한 줄을 넣는다
- 판매자 신청 → 관리자 승인 → `seller` 추가
- 화면에는 "판매자센터로 전환" 같은 **역할 전환 UI**가 붙는다 (스마트스토어 방식)

### JWT에 역할 심기

RLS를 돌릴 때마다 `user_roles`를 조회하면 느리다. **Custom Access Token Hook**으로
로그인 시 JWT에 역할을 넣고, 정책에서는 `auth.jwt()`만 읽는다.

```sql
create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb language plpgsql stable as $$
declare
  claims jsonb;
  roles  text[];
begin
  select array_agg(role::text) into roles
    from public.user_roles where user_id = (event->>'user_id')::uuid;

  claims := event->'claims';
  claims := jsonb_set(claims, '{user_roles}', to_jsonb(coalesce(roles, '{}')));
  return jsonb_set(event, '{claims}', claims);
end;
$$;
```

> 공식 예제는 역할을 **하나만**(`user_role`) 담는다. 우리는 겸업이 있으므로
> **배열(`user_roles`)로 바꿨다.** 정책에서는 `auth.jwt()->'user_roles' ? 'seller'`로 검사한다.

> 역할을 바꾼 직후에는 **기존 토큰에 옛 역할이 남아 있다.** 판매자 승인 후 다시 로그인하거나
> 토큰을 갱신해야 반영된다. 승인 화면에 그 안내를 넣는다.

## 관리자

**관리자도 `auth.users`에 둔다.** 대신 `user_roles`에 `admin`을 넣는 경로를 막는다.

```sql
-- 누구도 자기 역할을 직접 추가할 수 없다. service_role 키로만 가능.
alter table public.user_roles enable row level security;
create policy "본인 역할 조회만" on public.user_roles
  for select using (user_id = auth.uid());
-- insert/update/delete 정책을 만들지 않는다 → service_role 외에는 전부 차단
```

이렇게 하면 "공개 가입 폼으로 관리자 권한이 생기는 사고"를 막으면서도 인증 체계는 하나로 간다.
관리자 계정은 **가입이 아니라 생성**이다 (서버 측 스크립트 또는 `super` 관리자 화면).

| 컬럼 | 타입 | | 설명 |
|---|---|---|---|
| `user_id` | uuid PK FK | S | `admin_profiles` |
| `level` | enum | F | `super` `staff` |
| `created_by` | uuid FK null | S | |

`level`을 두는 이유: 관리자 메뉴에 `설정 > 관리자 계정`(다른 관리자를 만들고 지우는 화면)이
있는데, 모든 관리자가 서로를 삭제할 수 있으면 사고가 난다. `super`만 계정 관리와
수수료율 변경을 할 수 있게 한다.

> 관리자 계정에 **MFA**를 걸 수 있다는 게 크다. 가장 중요한 계정이 2단계 인증을 쓸 수 있다.

## 소셜 로그인

버튼은 `src/components/LoginModal.jsx`에 **이미 있다**(구글·네이버·카카오). 연동만 하면 된다.

| 제공자 | Supabase 지원 | 작업 |
|---|---|---|
| **카카오** | ✅ 기본 제공자 | Kakao Developers에서 REST API 키·시크릿 발급 후 대시보드에 입력 |
| **구글** | ✅ 기본 제공자 | 동일 |
| **네이버** | ❌ 기본 제공자 아님 | **Custom OAuth 제공자**로 등록 |

네이버는 OIDC discovery를 지원하지 않으므로 **authorization / token / userinfo URL을 직접
입력**해야 한다. 커스텀 제공자는 **Free 플랜에서 3개까지** 되므로 네이버 하나는 문제없다.
식별자는 `custom:` 으로 시작해야 한다 (예: `custom:naver`).

### 미리 알아둘 함정 둘

1. **카카오는 이메일을 안 줄 수 있다.** 선택 동의 항목이고 사업자 검수가 필요하다.
   이메일 없는 계정이 생길 수 있으므로 **이메일을 주문·배송의 필수 연락처로 삼지 않는다.**
   주문 단계에서 연락처를 따로 받는다.

2. **같은 사람이 계정 두 개로 갈라진다.** 이메일로 가입한 사람이 나중에 카카오로 들어오면
   별개 계정이 생긴다. Supabase에는 **Identity Linking**이 있으니 그걸 쓰되,
   **자동으로 합치지 않는다.** 이메일만 보고 자동 병합하면, 남의 이메일로 소셜 계정을 만들어
   계정을 탈취할 수 있다. 로그인한 상태에서 본인이 "연결하기"를 누르게 한다.

## buyer_profiles — 구매자

| 컬럼 | 타입 | | 설명 |
|---|---|---|---|
| `user_id` | uuid PK FK | S | |
| `default_address_id` | uuid FK null | F | |
| `marketing_opt_in` | bool | F | 광고성 정보 수신 동의 |
| `points` | int | S | 적립금 (쓸 거라면) |

### addresses — 배송지 (1:N)

| 컬럼 | 타입 | | 설명 |
|---|---|---|---|
| `id` | uuid PK | S | |
| `user_id` | uuid FK | S | |
| `label` | text | F | 집 / 회사 |
| `recipient` / `phone` | text | **F** | 받는 사람 |
| `postcode` / `address1` / `address2` | text | **F** | |
| `is_default` | bool | F | |

### consents — 약관 동의 이력

전자상거래법상 **언제 무엇에 동의했는지** 남겨야 한다. 현재 값만 들고 있으면 분쟁 때 증명이 안 된다.

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` / `user_id` | uuid | |
| `kind` | enum | `terms` `privacy` `marketing` `age14` |
| `version` | text | 동의한 약관 버전 |
| `agreed` | bool | |
| `agreed_at` | timestamptz | |

## seller_profiles — 판매자

| 컬럼 | 타입 | | 설명 |
|---|---|---|---|
| `user_id` | uuid PK FK | S | |
| `shop_name` | text | F | 상호 |
| `biz_number` | text | **F** | 사업자등록번호 |
| `mail_order_number` | text | **F** | 통신판매업신고번호 |
| `ceo` | text | F | 대표자 |
| `contact_phone` / `contact_email` | text | F | |
| `status` | enum | S | `pending` `active` `suspended` |
| `commission_rate` | numeric(4,2) | F | 수수료율 (%) |
| `settlement_bank` / `settlement_account` / `settlement_holder` | text | **F** | 정산 계좌 |
| `approved_by` / `approved_at` | uuid / timestamptz | S | 입점 승인 |

> **정산 계좌는 민감정보다.** 판매자 본인과 정산 담당자만 읽을 수 있어야 하고,
> 목록 조회 쿼리에 딸려 나오지 않게 `select *`를 쓰지 않는다. 암호화 저장도 검토할 것.

`status='pending'`인 판매자는 **상품을 등록할 수 없다.** 관리자 `판매자 관리`에서 승인해야 한다.

## 권한 요약

| | 구매자 | 판매자 | 관리자 |
|---|---|---|---|
| 상품 조회 | ✅ | ✅ | ✅ |
| 상품 등록·수정 | — | **자기 것만** | 강제 수정·숨김 |
| AI 글 생성 | — | 자기 상품 | 전체 |
| AI 글 게시 승인 | — | 경고 없을 때만 | 경고 있는 건 관리자 |
| 주문 | ✅ | — | 대리 처리 |
| 주문 조회 | 자기 것 | 자기 상품 주문 | 전체 |
| 정산 확인 | — | 자기 것 | 전체·지급 처리 |
| 금지어 사전 | — | — | ✅ |
| 판매자 승인 | — | — | ✅ |
| 관리자 계정 관리 | — | — | `super`만 |

이 표를 **RLS 정책으로 옮긴다.** 앱 코드에서 `where seller_id = ?`를 빠뜨리는 실수를
DB가 막아주기 때문이다. 역할 검사는 JWT 클레임을 읽는다 (DB 조회 없음).

```sql
-- 판매자는 자기 상품만 쓴다
create policy "판매자 자기 상품" on public.products
  for all
  using  (seller_id = auth.uid())
  with check (seller_id = auth.uid());

-- 관리자는 전체
create policy "관리자 전체" on public.products
  for all
  using (auth.jwt()->'user_roles' ? 'admin');

-- 누구나 게시된 상품은 읽는다
create policy "게시 상품 공개" on public.products
  for select using (status = 'active');
```

---

# 상품

## farmers — 생산자 소개

**농가 정보는 상품 등록 폼에서 받지 않는다.** `판매자 마이페이지 > 농가 관리`에서 등록·수정하고,
상품 등록 때는 **드롭다운에서 고르기만** 한다.

이유:
- 농가 이야기는 상품마다 바뀌지 않는다. 한 농가가 배·사과·배즙을 팔면 이야기는 하나인데,
  상품마다 받으면 세 벌이 생기고 **서로 어긋난다**
- 상품 10개를 올리는 판매자가 농가 소개를 10번 쓰게 할 수는 없다
- **AI 비용이 1/N이 된다** — `story`를 한 번 생성해 전 상품이 재사용한다
- 농사 연차가 바뀌면 한 곳만 고치면 된다

**1 판매자 : N 농가**를 유지한다. 지금 `src/data/farmers.js`에 `성환 배 농가`·`천안 사과 농가`가
따로 있는 것처럼, 판매자 하나가 여러 계약농가를 둘 수 있다.

> 농가가 하나뿐인 판매자가 대부분일 테니, **입점 승인 시 `seller_profiles` 정보로 농가 1개를
> 자동 생성**해둔다. 그러면 대부분은 이 화면을 볼 일이 없고, 여러 농가를 다루는 판매자만 들어간다.

| 컬럼 | 타입 | | 설명 |
|---|---|---|---|
| `id` | uuid PK | S | |
| `seller_id` | uuid FK → `seller_profiles` | F | 이 농가를 등록한 판매자 |
| `name` / `region` | text | F | |
| `years` | int | F | 농사 연차 |
| `image_url` | text | F | |
| `quote` | text | F | 농부가 직접 한 말 — **AI가 쓰면 안 된다** |
| `interview_note` | text | **F** | 인터뷰 메모 원문 ← AI 입력 |
| `story` | text[] | **W** | AI가 메모로 쓴 소개글 |

> `src/app/products/[id]/FarmerStory.jsx` 주석에 "인터뷰 후 story 필드를 추가해 교체"라고
> 적혀 있다. `interview_note`(원문) → `story`(AI 작성)가 그 자리다.
> `quote`는 실제 발언이라 AI가 지어내면 안 된다.

## products — 판매 단위

| 컬럼 | 타입 | | 설명 |
|---|---|---|---|
| `id` | uuid PK | S | |
| `slug` | text unique | F | URL (`/products/pear`) |
| `seller_id` | uuid FK → `seller_profiles` **NOT NULL** | F | |
| `farmer_id` | uuid FK null | F | |
| `category` | enum | F | `base` 농축액 · `set` 과일세트 · `produce` 농산물 |
| `name` | text | **F** | |
| `price` | int | **F** | 원 단위 정수. 소수점 쓰지 말 것 |
| `unit` | text | F | 기준 규격 `3kg` |
| `price_updated_at` | timestamptz | S | 상세 페이지가 표시 중 |
| `stock` | int | S | 주문마다 변동 |
| `status` | enum | S | `draft` `active` `hidden` `soldout` |
| `created_at` / `updated_at` | timestamptz | S | |

## product_options — 용량별 가격·재고

**현재 구조의 버그 지점.** 지금은 `options: ['3kg','5kg','10kg']`(products.js)과
`optionPrices: {'5kg': 39000}`(productDetails.js)가 **다른 파일에 따로** 있다.
옵션을 추가하고 가격을 빠뜨리면 조용히 어긋난다. 한 테이블로 합친다.

| 컬럼 | 타입 | | 설명 |
|---|---|---|---|
| `id` | uuid PK | S | |
| `product_id` | uuid FK | S | |
| `label` | text | F | `5kg` |
| `price` | int | **F** | |
| `stock` | int | S | |
| `sort_order` | int | F | |

제약: `UNIQUE (product_id, label)`

## product_facts — 판매자가 넣는 사실 (1:1)

**컬럼 구성을 화면이 아니라 법에서 가져왔다.** 온라인 판매는
「전자상거래 등에서의 상품 등의 정보제공에 관한 고시」의 항목을 상품 페이지에 표시할
의무가 있고, 가공식품은 「식품 등의 표시·광고에 관한 법률」이 추가로 걸린다.
표시 의무 항목이 곧 테이블의 뼈대다.

### 공통 (고시 공통 항목)

| 컬럼 | 고시 항목 | 예시 |
|---|---|---|
| `origin` | 원산지 | 충남 당진 |
| `producer` | 생산자 / 제조원 | 윤주농업회사법인 |
| `producer_address` | 소재지 | 충남 천안시 서북구… |
| `net_weight` | 포장단위별 내용물의 용량(중량) | 1.9kg |
| `quantity` | 수량 / 개수 / 크기 | 8~10과 |
| `safety_notice` | 소비자 안전을 위한 주의사항 | 대두 함유 / 개봉 후 냉장 |
| `consumer_phone` | 소비자상담 관련 전화번호 | 비우면 판매자 연락처 |
| `is_imported` / `import_declared` | 수입 여부·수입신고 필함 | |

> **소비자상담 전화번호는 모든 카테고리의 법정 항목이다.** 빠뜨리기 쉬운데,
> 판매자 연락처를 기본값으로 끌어다 쓰면 실수를 줄일 수 있다.

### 가공식품 — `category = 'base'`

농축액 베이스가 여기 해당한다. **지금 데이터 구조에 통째로 빠져 있던 부분이다.**

| 컬럼 | 고시·표시기준 항목 | 예시 |
|---|---|---|
| `food_type` | 식품의 유형 | 과·채가공품 |
| `item_report_no` | **품목보고번호** | 20261234567890 |
| `manufactured_on` | 제조연월일 | 2026-09-14 |
| `consume_by_rule` | **소비기한** 또는 품질유지기한 | 제조일로부터 12개월 |
| `ingredients` | 원재료명 및 함량 | 유자 58%, 설탕, 정제수 |
| `nutrition` (jsonb) | 영양성분 (표시대상에 한함) | |
| `gmo` | 유전자변형식품 해당 여부 | 해당 없음 |

> ⚠ **"유통기한"이 아니라 "소비기한"이다.** 2023-01-01 시행 개정으로 표시 기준이 바뀌었다.
> 컬럼명·화면 라벨·안내문에 유통기한이 남아 있으면 전부 고쳐야 한다.

### 농축수산물 — `category = 'produce' | 'set'`

| 컬럼 | 고시 항목 |
|---|---|
| `production_year` | 생산연도 |
| `grade` | 등급 |
| `composition` | 상품 구성 (세트 구성품) |
| `storage_type` / `storage_temp` | 보관방법 또는 취급방법 |
| `season` `harvest_note` `cultivation` | 화면용 보조 정보 (법정 항목 아님) |

### AI 입력

| 컬럼 | 설명 |
|---|---|
| **`seller_note`** | 자유 메모. **AI 글 생성의 유일한 입력** |

`seller_note`가 비면 AI는 쓸 재료가 없어서 결국 지어낸다. "올해 비가 적어 당도가 좋음"
같은 메모 한 줄이면 충분하다.

### 누락을 트리거로 막는다

표시 의무 항목이 비면 **저장 자체가 실패한다.** 문서에 "필수"라고 적어두는 것보다 확실하다.

```sql
create trigger product_facts_required
  before insert or update on public.product_facts
  for each row execute function public.check_product_facts_required();
```

빠진 항목 이름을 모아 한 번에 알려준다:

```
상품정보제공고시 표시 의무 항목이 비어 있습니다: 품목보고번호, 소비기한
```

### 카테고리 전용 — `extra jsonb`

법정 항목이 아닌 카테고리별 부가 정보는 컬럼으로 펼치지 않는다.

```jsonc
// category = 'base'
{ "dilution_ratio": "원액 30g + 물 170ml", "yield_per_unit": "1.9kg 기준 약 60잔" }

// category = 'set'
{ "gift_packaging": "보자기 포장 가능" }
```

## product_copy — AI가 쓰는 글

**한 상품에 최대 2행**: `status='draft'`(작업 중) + `status='published'`(게시 중).
상품 페이지는 `published`만 읽는다.

| 컬럼 | 타입 | | 설명 |
|---|---|---|---|
| `id` | uuid PK | S | |
| `product_id` | uuid FK | S | |
| `status` | enum | S | `draft` `published` |
| `summary` | text | W | 한 줄 요약, 40자 |
| `description` | text[] | W | 2~3문단 |
| **`taste`** | text | **W** | 현재 facts에 섞여 있음 → 이쪽 |
| `storage_tip` | text | W | |
| **`dishes`** | text[] | **W** | 현재 facts에 섞여 있음 → 이쪽 |
| `tags` | text[] | W | |
| `seo_description` | text | W | 80~120자 |
| `source_hash` | text | S | facts+note 해시 |
| `model` | text | S | `anthropic/claude-sonnet-5.5` |
| `prompt_version` | text | S | `v1` |
| `warnings` | jsonb | S | 금지어·날조 의심 |
| `generated_at` | timestamptz | S | |
| `approved_by` / `approved_at` | uuid / timestamptz | S | |

제약: `UNIQUE (product_id, status)`

`source_hash`는 **사실이 안 바뀌었으면 재생성을 건너뛰는** 용도다. 버튼 연타로 돈이 나가는 걸 막는다.

## product_images — 사진

슬롯을 정해두면 그 자체가 판매자에게 주는 **촬영 가이드**가 된다.

| 컬럼 | 타입 | | 설명 |
|---|---|---|---|
| `id` | uuid PK | S | |
| `product_id` | uuid FK | S | |
| `url` | text | F | |
| `slot` | enum | F | `hero` `texture` `contents` `farm` `usage` |
| `alt` | text | **W** | AI 생성 (접근성·SEO) |
| `sort_order` | int | F | |

> 상품 실물 사진은 **AI로 생성하지 않는다.** 실제와 다른 식품 이미지는 기만 광고다.
> AI는 `alt` 작성과 사진에서 정보 읽기(라벨 → `ingredients` 자동 입력)에만 쓴다.

## banned_words — 금지어 사전

이미 관리자 메뉴와 목데이터가 있다 (`src/lib/admin/mock/data.js`).

| 컬럼 | 타입 | 예시 |
|---|---|---|
| `id` / `word` | text | 면역력 강화 |
| `category` | text | 효능 표현 |
| `reason` | text | 건강기능식품 오인 |
| `hits` | int | 걸린 횟수 |

**검사는 AI가 아니라 문자열 대조로 한다.** 법적 리스크를 AI 판단에 맡기지 않는다.
그리고 **AI 생성물뿐 아니라 판매자가 직접 친 문장에도 적용한다** — 판매자가 "면역력에 좋아요"라고
타이핑할 수 있으니, 금지어 검사는 AI 기능이 아니라 **저장 단계의 공통 검증**이다.

## ai_generations — 생성 이력·비용

관리자 `사용량` 메뉴(2차)가 읽는다.

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` | uuid PK | |
| `target_type` | enum | `product_copy` `farmer_story` `image_alt` |
| `target_id` | uuid | |
| `seller_id` | uuid FK | 판매자별 사용량 |
| `model` | text | |
| `input_tokens` / `output_tokens` | int | |
| `cost_krw` | numeric(10,2) | |
| `ok` | bool | 검사 통과 여부 |
| `created_at` | timestamptz | |

---

## 멀티 판매자라서 생기는 것 (상품 쪽)

- `products.seller_id`는 **NOT NULL**. 모든 조회에 판매자 필터가 붙는다
- 판매자는 **자기 상품만** 보고 고친다. Postgres면 RLS로 거는 게 안전하다
  (앱 코드에서 `where seller_id = ?`를 빠뜨리는 실수를 DB가 막아준다)
- 관리자는 전체를 보고 **숨김·강제 수정**만 한다 (관리자 메뉴 정의와 일치)

### 승인은 누가 하나

| 상황 | 승인 주체 |
|---|---|
| 금지어·날조 경고 **없음** | 판매자가 바로 게시 |
| 경고 **있음** | 판매자는 게시 불가 → **관리자 검토 큐** |

경고가 없는 것까지 관리자가 다 보면 병목이 된다. 반대로 경고가 있는 걸 판매자가 자체 승인하면
금지어 사전을 둔 의미가 없다.

---

# 더 필요한 테이블

관리자 목데이터(`src/lib/admin/mock/data.js`)가 이미 전제하고 있는 것들이다.
화면이 먼저 만들어져 있으니 **여기에 맞춰 테이블을 깎으면 된다.**

## ⚠ 먼저 — 주문은 판매자별로 쪼개야 한다

멀티 판매자에서 가장 많이 틀리는 지점이다. 목데이터는 주문 하나에 `sellerId`가 하나지만,
장바구니에는 **여러 판매자의 상품이 섞여 담긴다.**

- **결제는 한 번** 일어난다 (고객은 카드를 한 번 긁는다)
- **정산·배송·환불은 판매자별로** 따로 돈다

그래서 2단계가 필요하다.

```
order_groups   결제 단위   ← 고객이 보는 "주문 1건", 결제 금액 합계
   └─ orders   판매자 단위 ← 정산·배송·분쟁이 걸리는 실제 단위
         └─ order_items
```

한 단계로 만들면 "한 판매자 물건만 환불"이나 "판매자별 정산"에서 전부 막힌다.
**나중에 쪼개는 건 거의 불가능하다.** 지금 정해야 한다.

## 주문·결제

### order_groups — 결제 단위

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` | text PK | `O-20261024-0012` 형식 |
| `buyer_id` | uuid FK | |
| `total_amount` / `total_shipping_fee` | int | 전체 합계 |
| `address_snapshot` | jsonb | **배송지 복사본** (주소록이 바뀌어도 과거 주문은 고정) |
| `ordered_at` | timestamptz | |

### orders — 판매자 단위

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` | uuid PK | |
| `group_id` | text FK | |
| `seller_id` | uuid FK | |
| `amount` / `shipping_fee` | int | |
| `status` | enum | `paid` `preparing` `shipping` `delivered` `confirmed` `refund_requested` `disputed` `cancelled` |
| `confirmed_at` | timestamptz | 구매확정 (자동확정 기준일은 `site_settings`) |

상태값은 목데이터의 `orders[].status`를 그대로 가져왔다.

### order_items — 상품 스냅샷

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` / `order_id` | uuid | |
| `product_id` | uuid FK | 참조용 (상품이 지워져도 아래 값은 남는다) |
| `product_name` | text | **그 시점 이름** |
| `option_label` | text | `5kg` |
| `unit_price` | int | **그 시점 가격** |
| `qty` | int | |

> 상품명·가격을 **복사해 둔다.** 판매자가 가격을 바꿨다고 과거 주문 금액이 따라 바뀌면 안 된다.

### payments — PG 거래

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` / `group_id` | | |
| `provider` | text | 토스·KG이니시스 등 |
| `provider_tx_id` | text | PG 거래 키 |
| `method` | enum | `card` `transfer` `vbank` `easy` |
| `amount` | int | |
| `status` | enum | `ready` `paid` `cancelled` `partial_cancelled` `failed` |
| `receipt_url` | text | |
| `paid_at` / `cancelled_at` | timestamptz | |

### shipments — 배송

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` / `order_id` | | |
| `carrier` | text | CJ대한통운 |
| `tracking_no` | text | 목데이터 `trackingNo` |
| `shipped_at` / `delivered_at` | timestamptz | |

## 분쟁·환불

목데이터에서는 `orders[].dispute`가 객체로 박혀 있다. 분쟁은 상태가 여러 번 바뀌고
관리자가 개입하므로 **별도 테이블**로 뺀다.

### disputes

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` / `order_id` | | |
| `reason` | text | 딸기 절반 이상 물러서 도착 |
| `buyer_claim` / `seller_claim` | text | 양쪽 주장 |
| `requested_amount` | int | |
| `status` | enum | `open` `seller_replied` `admin_review` `resolved` |
| `resolution` | text | |
| `resolved_by` | uuid FK | 처리한 관리자 |
| `opened_at` / `resolved_at` | timestamptz | |

### refunds

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` / `order_id` / `payment_id` | | |
| `amount` | int | 부분 환불 가능 |
| `reason` | text | |
| `status` | enum | `requested` `approved` `rejected` `done` |
| `processed_by` | uuid FK | |

## 정산

### settlements

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` / `seller_id` | | |
| `period_start` / `period_end` | date | 목데이터는 `'2026-10-01 ~ 10-15'` 문자열 — **날짜 둘로 쪼갠다** |
| `sales` / `refunds` | int | |
| `commission_rate` | numeric(4,2) | **그 시점 수수료율을 복사** |
| `status` | enum | `scheduled` `held` `paid` |
| `hold_reason` | text | 분쟁 중인 주문 1건 |
| `payout_date` / `paid_at` | date / timestamptz | |

### settlement_items — 어떤 주문이 들어갔나

정산 금액이 맞는지 나중에 증명하려면 **근거가 남아야 한다.** 합계만 있으면 분쟁 때 못 푼다.

`settlement_id` / `order_id` / `amount` / `commission`

### 부가세 · 지급대행 · 판매자 알림 (0033)

추가만 한 칸입니다. 비어 있어도 지금 기능은 그대로 돌아가고, 지난 데이터는 나중에 채웁니다.

| 표 | 컬럼 | 설명 |
|---|---|---|
| `products` / `order_items` | `tax_type` | `taxable` 과세 · `tax_free` 면세 · null 미지정. 주문 상품은 주문 시점 값을 복사 |
| `payments` | `cash_receipt_type` · `cash_receipt_amount` | 현금영수증 종류(소득공제·지출증빙)와 금액. 토스 응답에서 채움 |
| `seller_profiles` | `toss_seller_id` · `payout_status` · `payout_registered_at` | 토스 지급대행 셀러 등록 정보 |
| `settlements` | `payout_id` · `payout_status` · `payout_requested_at` · `payout_error` | 토스 송금 요청 기록. 직접 송금하면 비어 있음 |
| `seller_profiles` | `notify_orders` | 판매자 알림 메일 받기 (기본 켬) |

## 리뷰·신고

### reviews

관리자 메뉴의 `신고된 상품·리뷰 처리`가 리뷰의 존재를 전제한다.

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` / `product_id` / `buyer_id` | | |
| `order_item_id` | uuid FK **NOT NULL** | **산 사람만 쓴다** — 이걸로 강제 |
| `rating` | int | 1~5 |
| `body` | text | |
| `images` | text[] | |
| `status` | enum | `visible` `hidden` |
| `created_at` | timestamptz | |

제약: `UNIQUE (order_item_id)` — 한 번 산 것에 리뷰 하나

### reports — 신고

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` | | |
| `target_type` | enum | `product` `review` |
| `target_id` | uuid | |
| `reason` / `detail` | text | |
| `reporter_id` | uuid FK | |
| `status` | enum | `pending` `resolved` |
| `resolution` | text | 상품 숨김 |

## 문의

### inquiries

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` | | |
| `scope` | enum | `site`(관리자가 답변) `seller`(판매자가 답변) |
| `buyer_id` / `seller_id` | uuid FK | |
| `category` | text | 회원·결제·배송·상품·교환/환불 |
| `title` / `body` | text | |
| `status` | enum | `waiting` `answered` |
| `created_at` | timestamptz | |

### inquiry_messages — 답변 (1:N)

목데이터는 `answer` 한 칸이지만, **실제로는 되묻기가 생긴다.** 처음부터 1:N으로 둔다.

`inquiry_id` / `author_id` / `author_role` / `body` / `created_at`

> `SELLER_REPLY_LIMIT_HOURS = 24`가 코드에 있다. `created_at` 기준으로
> 24시간 넘은 `waiting`을 세면 관리자 알림함의 "판매자 미답변"이 된다.

## 챗봇 · RAG

### chat_sessions / chat_messages

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `session_id` | uuid | 한 대화 |
| `user_id` | uuid FK null | 비로그인도 쓴다 |
| `question` / `answer` | text | |
| `result` | enum | `ok` `unhelpful` `failed` |
| `source` | enum | `cache` `knowledge` `ai` |
| `created_at` | timestamptz | |

`result`·`source`는 목데이터 `chatLogs`에서 그대로 가져왔다.
관리자 화면이 **실패·"도움 안 됨"만 걸러 보는** 용도로 쓴다.

### chatbot_knowledge — 공통 지식

`id` / `title` / `body` / `active` / `updated_by` / `updated_at`

### chatbot_cache — 캐시 답변

`id` / `question` / `answer` / `hits` / `source_message_id` / `updated_at`

### chatbot_quick_buttons

`id` / `label` / `message` / `sort_order` / `active`

### knowledge_chunks — 벡터 검색 (pgvector)

**여기가 지금 설계에서 제일 크게 빠져 있던 것.** PRD의 차별점인 RAG 상담이 돌아가려면
문단별 벡터를 저장할 곳이 필요하다. Supabase는 `pgvector`를 지원한다.

```sql
create extension if not exists vector;

create table public.knowledge_chunks (
  id          uuid primary key default gen_random_uuid(),
  source_type text not null,          -- 'product' | 'knowledge' | 'policy' | 'faq'
  source_id   uuid,
  content     text not null,          -- 조각 원문
  embedding   vector(768) not null,   -- 제미나이 임베딩 768차원
  updated_at  timestamptz default now()
);

create index on public.knowledge_chunks
  using hnsw (embedding vector_cosine_ops);
```

- 768차원은 `src/lib/ai/models.js`의 `EMBEDDING_MODELS.gemini.dimensions`와 **맞춰야 한다**
- **임베딩 모델을 바꾸면 이 테이블을 전부 다시 만들어야 한다** (벡터 공간이 달라짐)
- 검색은 `src/lib/ai/vector.js`의 JS 계산 대신 **DB에서 `<=>` 연산자로** 하는 게 빠르다.
  데이터가 적을 때는 JS로도 충분하니, 조각 수가 수천 개를 넘으면 그때 옮긴다

## 콘텐츠 관리

관리자 `콘텐츠 관리` 메뉴가 쓰는 것들. 구조가 단순해 묶어 적는다.

| 테이블 | 컬럼 |
|---|---|
| `banners` | `id` `image_url` `link` `sort_order` `active` `starts_at` `ends_at` |
| `home_sections` | `id` `kind` `title` `config jsonb` `sort_order` `active` |
| `notices` | `id` `title` `body` `pinned` `published_at` |
| `faqs` | `id` `category` `question` `answer` `sort_order` |
| `policies` | `id` `kind`(`terms`/`privacy`/`noemail`) `version` `body` `effective_at` |
| `surveys` | `id` `question` `type`(`single`/`multiple`) `active` |
| `survey_options` | `id` `survey_id` `label` `sort_order` |
| `survey_responses` | `id` `survey_id` `option_id` `user_id` `created_at` |

> `policies.version`은 `consents.version`과 짝이다. 약관이 바뀌면 새 버전을 올리고,
> 누가 어느 버전에 동의했는지가 그때 의미를 가진다.

> 목데이터의 `surveys[].responses`는 숫자 배열(집계값)이다. 집계만 필요하면 그대로 둬도 되지만,
> **중복 응답을 막거나 응답자를 분석하려면** `survey_responses`가 있어야 한다.

## 설정·운영

### site_settings — 한 행짜리 테이블

`배송비 기준` `자동 구매확정일` `판매 수수료율` `사업자 정보(푸터)` `알림 수신자`.
키-값으로 흩뿌리지 말고 **한 행에 컬럼으로** 두는 편이 타입이 보장돼 낫다.

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` | int PK (항상 1) | `check (id = 1)` |
| `shipping_fee` / `free_shipping_over` | int | 현재 `src/data/shipping.js`에 하드코딩 |
| `ship_cutoff_hour` / `ship_weekdays` | int / int[] | 동일 |
| `auto_confirm_days` | int | 배송완료 후 N일 뒤 자동 구매확정 |
| `default_commission_rate` | numeric(4,2) | |
| `company_*` | text | 푸터 사업자 정보 (`src/data/company.js`) |
| `alert_recipients` | text[] | |

### admin_audit_logs — 아무도 요구 안 했지만 필요하다

관리자는 **남의 상품을 강제 수정하고, 숨기고, 환불을 대리 처리한다.** 기록이 없으면
판매자가 "내가 안 했는데 바뀌었다"고 할 때 증명할 방법이 없다.

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` | uuid PK | |
| `admin_id` | uuid FK | |
| `action` | text | `product.hide` `order.refund` `seller.suspend` |
| `target_type` / `target_id` | text / uuid | |
| `before` / `after` | jsonb | 바뀐 값 |
| `memo` | text | |
| `created_at` | timestamptz | |

### point_transactions — 적립금을 쓸 거라면

`buyer_profiles.points`에 숫자만 들고 있으면 **왜 그 숫자인지 설명할 수 없다.**

`id` / `user_id` / `amount`(±) / `reason` / `order_id` / `created_at`
→ 잔액은 합계로 구한다

## 장바구니

| 테이블 | 컬럼 |
|---|---|
| `cart_items` | `id` `user_id` `product_id` `option_id` `qty` `added_at` |

제약: `UNIQUE (user_id, option_id)`

> 비로그인 장바구니는 **DB에 넣지 않는다.** 브라우저 localStorage에 두었다가
> 로그인할 때 합친다. 안 그러면 쓰레기 행이 계속 쌓인다.

---

## 인덱스

```sql
-- auth.users / auth.identities 인덱스는 Supabase가 관리한다
user_roles (user_id)         -- PK (user_id, role)
addresses (user_id)
consents (user_id, kind)
seller_profiles (status)     -- 입점 심사 대기 목록
admins (login_id)            -- unique

products (seller_id, status)
products (category, status)
products (slug)              -- unique
product_options (product_id)
product_copy (product_id, status)   -- unique
product_images (product_id, slot)
ai_generations (seller_id, created_at)

order_groups (buyer_id, ordered_at desc)
orders (seller_id, status)
orders (group_id)
order_items (order_id)
order_items (product_id)
payments (provider, provider_tx_id)   -- unique
shipments (order_id)
disputes (status)
settlements (seller_id, period_start)
reviews (product_id, status)
reviews (order_item_id)               -- unique
reports (status, target_type)
inquiries (scope, status, created_at)
inquiry_messages (inquiry_id)
chat_messages (result, created_at)    -- 실패·불만족만 거르는 화면
cart_items (user_id)
admin_audit_logs (target_type, target_id)
point_transactions (user_id, created_at)

-- 벡터 검색 (근사 최근접)
knowledge_chunks  using hnsw (embedding vector_cosine_ops)
knowledge_chunks (source_type, source_id)
```

## 남은 결정

1. **소셜 로그인 제공자 우선순위** — 버튼은 셋 다 있지만, 실제 사이트가 카카오 공식채널과
   네이버 블로그를 쓰고 있어 **카카오 → 네이버 → 구글** 순이 맞아 보인다.
   각각 사업자 검수와 키 발급이 필요하므로 미리 신청해 둘 것.
2. **기존 예시 데이터 11종을 어떻게 할 것인가** — 실제 상품(농축액 7종 + 세트 4종)과
   겹치는 게 성환 배·천안 사과·딸기뿐이다. 마이그레이션이 아니라 새로 넣는 게 맞아 보인다.
