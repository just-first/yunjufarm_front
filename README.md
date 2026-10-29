# yunjufarm

윤주(주)농업회사법인 홈페이지 (Next.js App Router)

## 실행

```bash
npm install
npm run dev      # 개발 서버 (http://localhost:3000)
npm run build    # 배포용 빌드 (.next/)
npm run start    # 빌드 결과 실행
npm run lint
```

## 페이지

| 경로 | 파일 | 내용 |
|---|---|---|
| `/` | `src/app/page.jsx` | 메인 |
| `/products` | `src/app/products/page.jsx` | 상품 목록 |
| `/products/:id` | `src/app/products/[id]/page.jsx` | 상품 상세 정보 |
| `/about` | `src/app/about/page.jsx` | 기업 소개 |
| `/people` | `src/app/people/page.jsx` | 함께하는 사람들 |
| `/support` | `src/app/support/page.jsx` | 고객센터 게시판 |
| `/chatbot` | `src/app/chatbot/page.jsx` | 챗봇 상담 |
| `/credits` | `src/app/credits/page.jsx` | 사진 출처 |

로그인·회원가입은 상단바 오른쪽 사람 아이콘을 누르면 열리는 창에서 진행합니다.

## 구조

```
src/
  app/          라우트 (App Router). 폴더 = 주소, page.jsx = 화면
    layout.jsx  모든 페이지가 공유하는 상단바·푸터·폰트·메타데이터
    globals.css 전체 스타일
  components/   여러 페이지에서 쓰는 조각
  data/         상품·농가·회사 정보
public/images/  사진
```

- 기본은 **서버 컴포넌트**입니다. `useState`·`useEffect`처럼 브라우저에서 동작하는 기능이 필요한 파일에만 첫 줄에 `'use client'`를 적습니다.
  (`ProductFilter`, `ProductDetailView`, `SupportBoard`, `ChatRoom`, `Header`, `LoginModal`, `AuthContext`, `FloatingButtons`)
- 페이지 제목·설명은 각 `page.jsx`의 `export const metadata`로 지정합니다.
- 이동 링크는 `next/link`의 `<Link href="...">`를 씁니다. 현재 주소는 `usePathname()`으로 확인합니다.
- `@/` 는 `src/` 를 가리킵니다 (`jsconfig.json`).

## 참고

- 로그인·회원가입, 고객센터 문의글은 백엔드 연동 전까지 브라우저 `localStorage`에 저장됩니다.
  서버에서 미리 만든 화면과 어긋나지 않도록, 저장된 값은 화면이 뜬 뒤(`useEffect`)에 불러옵니다.
- 구글·네이버·카카오 간편가입은 각 서비스의 API 키를 발급받아 연동해야 합니다.
- 사진 출처와 라이선스는 `/credits` 페이지(`src/data/credits.js`)에 있습니다. CC BY 사진은 출처 표기를 유지해야 합니다.
- `src/data/products.js`의 가격·산지 정보와 `src/data/farmers.js`의 농가 정보는 예시 데이터입니다. 실제 정보로 교체해주세요.
- 상품 상세의 고정 항목(수확일·맛·재배 방식·소비기한·재고 등)은 `src/data/productDetails.js`, 발송 마감 시각·발송 요일은 `src/data/shipping.js`에 있습니다. 모두 예시 값입니다.
- 사진·데이터가 아직 없는 자리는 `src/components/Placeholder.jsx`의 `<Placeholder>`(사진 자리)와 `<Tbd>`(글자 자리)로 표시합니다. 자료가 준비되면 이 둘을 실제 `<img>`나 값으로 바꿔주세요.
- 사진은 아직 일반 `<img>` 태그를 씁니다. 필요하면 `next/image`로 바꿔 자동 최적화를 쓸 수 있습니다.
