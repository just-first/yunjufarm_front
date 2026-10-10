# yunjufarm

윤주(주)농업회사법인 홈페이지 (Vite + React)

## 실행

```bash
npm install
npm run dev      # 개발 서버
npm run build    # 배포용 빌드 (dist/)
npm run lint
```

## 페이지

| 경로 | 내용 |
|---|---|
| `/` | 메인 |
| `/products`, `/products/:id` | 상품 목록 · 상세 정보 |
| `/about` | 기업 소개 |
| `/people` | 함께하는 사람들 |
| `/support` | 고객센터 게시판 |
| `/chatbot` | 챗봇 상담 |

로그인·회원가입은 상단바 오른쪽 사람 아이콘을 누르면 열리는 창에서 진행합니다.

## 참고

- 로그인·회원가입, 고객센터 문의글은 백엔드 연동 전까지 브라우저 `localStorage`에 저장됩니다.
- 구글·네이버·카카오 간편가입은 각 서비스의 API 키를 발급받아 연동해야 합니다.
- 사진 출처와 라이선스는 `/credits` 페이지(`src/data/credits.js`)에 있습니다. CC BY 사진은 출처 표기를 유지해야 합니다.
- `src/data/products.js`의 가격·산지 정보와 `src/data/farmers.js`의 농가 정보는 예시 데이터입니다. 실제 정보로 교체해주세요.
