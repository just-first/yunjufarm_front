# 협업 규칙

## 1. 브랜치
- `main`: 배포용, 오류 없는 버전만. 관리자가 `develop`에서 머지
- `develop`: 작업 통합 브랜치. 직접 push 금지, 머지는 관리자만 가능
- `feature/back(or front)/기능명`, `fix/back(or front)/버그명`: `develop`에서 생성 → `develop`으로 PR
- 이름은 영어 소문자 + 하이픈, 개인 이름 X (예: `feature/back/login-page`, `fix/front/signup-button-error`)
- 브랜치 하나에 기능 하나, 1~3일 안에 PR, 머지 후 삭제

## 2. 작업 순서
```bash
git checkout develop && git pull origin develop   # 작업 전 항상 최신화
git checkout -b feature/back/login-page                # 브랜치 생성
git add . && git commit                           # -m 없이 (템플릿 사용)
git push origin feature/back/login-page                # 이후 GitHub에서 develop으로 PR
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

## 6. AI 기능
- OpenRouter 연동 모듈이 이미 있습니다. 새로 만들지 말고 가져다 쓰세요 → `docs/ai-module.md`
- 클라이언트에서는 `@/lib/ai/client.js`의 `askAI()`, 서버에서는 `@/lib/ai/openrouter.js`의 `chat()`
- 모델은 별칭으로 지정합니다 (`fast`·`balanced`·`smart`·`cheap`·`free`·`vision`) → `src/lib/ai/models.js`
- `OPENROUTER_API_KEY`는 각자 `.env.local`에 넣습니다. **절대 커밋하지 마세요**
- 설정 확인: `npm run ai:check` / 모델 목록: `npm run ai:check -- --list`
- AI 에이전트(Claude Code 등)에게 줄 지침은 `AGENTS.md`에 있습니다
