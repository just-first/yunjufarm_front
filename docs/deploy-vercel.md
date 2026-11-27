# Vercel 배포 (GitHub Actions)

> **지금은 쓰지 않습니다 (2026-11-27).** 배포는 Railway로 옮겼고, `vercel-deploy.yml`은 시크릿이 없어 main에 머지될 때마다 실패만 해서 지웠습니다.
> 다시 Vercel을 쓰려면 아래 설명대로 워크플로를 되살리세요. (git 기록에 남아 있습니다)

Vercel 무료(Hobby)는 조직의 비공개 저장소를 직접 연결할 수 없어서, GitHub Actions가 Vercel CLI로 빌드해 올립니다.
`main`에 push(머지)되면 자동 배포됩니다. 설정 파일: `.github/workflows/vercel-deploy.yml`

## 처음 한 번 설정

1. **Vercel 프로젝트 만들기** (내 컴퓨터, 저장소 폴더에서)
   ```bash
   npx vercel login
   npx vercel link        # 새 프로젝트 만들기 → 이름 yunjufarm
   ```
   만들어진 `.vercel/project.json`에서 `orgId`, `projectId`를 확인합니다. (`.vercel` 폴더는 커밋하지 않습니다)
2. **토큰 만들기**: Vercel → Account Settings → Tokens → Create
3. **GitHub Secrets 넣기**: 저장소 → Settings → Secrets and variables → Actions
   - `VERCEL_TOKEN` = 2번 토큰
   - `VERCEL_ORG_ID` = orgId
   - `VERCEL_PROJECT_ID` = projectId
4. **환경변수 넣기**: Vercel 프로젝트 → Settings → Environment Variables (Production)에 `.env.example`의 값들을 넣습니다. `CRON_SECRET`도 꼭 넣습니다.
5. **Supabase 주소 등록**: Supabase → Authentication → URL Configuration의 Redirect URLs에 `https://<프로젝트>.vercel.app/**`를 추가합니다. (안 하면 Google 로그인 후 localhost로 갑니다)
6. GitHub → Actions → "Vercel 배포" → Run workflow로 첫 배포를 돌립니다.

## 알아 둘 점

- 서버 함수는 `vercel.json`의 `regions: ["icn1"]`(서울)에서 돕니다. Supabase DB가 서울에 있어서, 기본값(미국 동부 iad1)으로 두면 DB를 읽을 때마다 태평양을 오가 페이지가 1초 넘게 느려집니다.
- 크론은 `vercel.json`대로 돌지만, 무료 요금제는 **하루 한 번**만 됩니다(주문 자동 처리도 하루 한 번).
- Vercel 무료는 **비상업용**입니다. 실제 판매를 시작하면 Pro로 바꿉니다.
- 환경변수를 바꾼 뒤에는 Actions에서 Run workflow로 다시 배포해야 반영됩니다.
