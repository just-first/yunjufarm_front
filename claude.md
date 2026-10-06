# 협업 규칙

## 1. 브랜치
- `main`: 배포용, 오류 없는 버전만. 관리자가 `develop`에서 머지
- `develop`: 작업 통합 브랜치. 직접 push 금지, 머지는 관리자만 가능
- `feature/기능명`, `fix/버그명`: `develop`에서 생성 → `develop`으로 PR
- 이름은 영어 소문자 + 하이픈, 개인 이름 X (예: `feature/login-page`, `fix/signup-button-error`)
- 브랜치 하나에 기능 하나, 1~3일 안에 PR, 머지 후 삭제

## 2. 작업 순서
```bash
git checkout develop && git pull origin develop   # 작업 전 항상 최신화
git checkout -b feature/login-page                # 브랜치 생성
git add . && git commit                           # -m 없이 (템플릿 사용)
git push origin feature/login-page                # 이후 GitHub에서 develop으로 PR
```

## 3. 커밋 메시지
- 형식과 타입은 `.gitmessage` 참고, 한글로 작성
- 최초 1회 설정: `git config --local commit.template .gitmessage`

## 4. PR
- 제목은 커밋과 같은 형식: `[Feat] - 로그인 페이지 구현`
- 본문에 작업 내용을 `*` 목록으로 작성
- 작업이 끝나면 PR 올리고 관리자에게 머지 요청
- 승인·머지는 관리자만 진행 (`develop` → `main` 포함)

## 5. 충돌
- PR 올린 사람이 직접 해결, 막히면 단톡방에 도움 요청
- 예방: PR 올리기 전 `git merge develop`으로 최신 내용 반영
