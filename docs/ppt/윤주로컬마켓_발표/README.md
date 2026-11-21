# 윤주 로컬마켓 발표 자료

이 브랜치(`docs/presentation`)는 발표 자료를 주고받는 전용 브랜치입니다. develop으로 PR을 올리지 않습니다.

## 여는 법
`index.html`을 크롬이나 엣지로 엽니다. `img` 폴더가 같은 위치에 있어야 합니다.

| 키 | 동작 |
|---|---|
| → / Space / Enter | 다음 (5번 상품 등록 장은 단계가 먼저 넘어감) |
| ← | 이전 |
| F | 전체 화면 |
| T | 발표 타이머 |

Q&A 때는 주소 끝에 `#p15`, `#p16`, `#p17`을 붙이면 부록으로 바로 갑니다.

## 주고받는 법
처음 한 번만:
```bash
git stash -u                      # 하던 작업이 있으면 잠시 치워 두기
git fetch origin
git switch docs/presentation      # 발표 브랜치로 옮기기
```

그다음부터는 원격과 브랜치 이름을 꼭 같이 적어요:
```bash
git pull origin docs/presentation    # 받기
git add docs/ppt && git commit       # 고친 뒤
git push origin docs/presentation    # 올리기
```

원래 작업으로 돌아갈 때:
```bash
git switch 내-작업-브랜치
git stash pop                     # 치워 둔 작업 되돌리기
```

`There is no tracking information` 오류가 나면 지금 발표 브랜치가 아니라는 뜻이에요. `git branch --show-current`로 확인하고 `git switch docs/presentation`부터 다시 해요.

## 상추봇 숫자 (9번 장, 부록)
- 2026-11-21에 측정했습니다. 그날 사이트의 상품 데이터를 썼습니다.
- 질문 40개를 3번씩, 모두 120번 물었습니다.
- 정답 기준표로 자동 채점한 뒤, 답변을 직접 읽어 확인했습니다.
- 상담 기록은 남기지 않았습니다.
