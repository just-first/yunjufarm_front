# Cloudflare 배포

Next.js 앱을 [OpenNext 어댑터](https://opennext.js.org/cloudflare)로 바꿔 Cloudflare **Workers**에서 돌립니다. 무료 플랜은 상업용 사용이 가능합니다.

## Cloudflare 대시보드 설정 (Workers → 저장소 연결)

| 칸 | 값 |
|---|---|
| 프로덕션 브랜치 | `main` |
| 빌드 명령 | `npx opennextjs-cloudflare build` |
| 배포 명령 | `npx opennextjs-cloudflare deploy` |
| 미리보기 명령 (main 외 브랜치) | `npx opennextjs-cloudflare upload` |
| Cloudflare Access로 보호 | 끄기 (켜면 손님도 로그인해야 함) |

- Worker 이름은 [wrangler.jsonc](../wrangler.jsonc)의 `name`(`yunjufarm`)과 같아야 합니다. 다르면 둘 중 하나를 맞추세요(`services[0].service`도 같이).
- 배포가 끝나면 `yunjufarm.<계정>.workers.dev` 주소가 생깁니다. 내 도메인은 Worker → 설정 → 도메인 및 경로에서 붙입니다. 도메인을 Cloudflare에 추가할 때는 `www.` 없는 루트 도메인만 넣습니다.

## 환경 변수

`.env.local`의 값을 같은 이름으로 넣습니다. **`.env.local` 파일은 커밋하지 않습니다.**

- **빌드 변수** (설정 → 빌드 → 변수 및 비밀): `NEXT_PUBLIC_`로 시작하는 값. 빌드할 때 코드에 박히므로 여기 있어야 합니다.
- **런타임 변수** (설정 → 변수 및 비밀, 유형은 '비밀'): `NEXT_PUBLIC_*`도 함께, 그리고 `SUPABASE_SECRET_KEY`, `TOSS_SECRET_KEY`, `OPENROUTER_API_KEY`, `KAMIS_CERT_KEY`, `KAMIS_CERT_ID`, `DATA_GO_KR_SERVICE_KEY`, `CRON_SECRET`, `ADMIN_API_TOKEN` 등.

## 시세 크론

`vercel.json`은 Cloudflare가 읽지 않습니다. 대신 [wrangler.jsonc](../wrangler.jsonc)의 `triggers.crons`가 [cloudflare-worker.js](../cloudflare-worker.js)의 `scheduled()`를 부르고, 거기서 예약 작업 주소를 `CRON_SECRET`과 함께 호출합니다. 런타임 변수에 `CRON_SECRET`이 없으면 401로 실패합니다.

| cron (UTC) | 주소 | 하는 일 |
|---|---|---|
| `0 7 * * *` | `/api/cron/market-prices` | 시세 갱신 |
| `0 * * * *` | `/api/cron/orders` | 배송 완료 정리·결제 대기 만료·자동 구매 확정·후기 요청 |
| `0 0 * * *` | `/api/cron/alerts` | 관리자 '처리할 일' 메일 |

메일 설정은 [notifications.md](notifications.md)를 보세요.

## 로컬에서 미리 돌려 보기

```bash
npm run cf:preview   # OpenNext로 빌드한 뒤 Workers 환경(wrangler)으로 띄움
```

- Windows에서는 빌드 중 심볼릭 링크 권한 오류(`EPERM: symlink`)가 납니다. Windows 설정 → 개발자 모드를 켜거나 WSL에서 실행하세요. Cloudflare 빌드 서버(Linux)에서는 문제없습니다.
- 로컬 Workers 환경의 비밀 값은 `.dev.vars`에 넣습니다(커밋 금지, `.gitignore`에 있음).
- 평소 개발은 그대로 `npm run dev`입니다.

## 알아 둘 제약

- **로그인 유지([src/proxy.js](../src/proxy.js))**: Next.js 16의 Proxy(Node.js 미들웨어)를 OpenNext는 '실험 기능'으로 지원합니다. 배포 후 로그인이 오래 유지되는지(세션 연장), 관리자가 1시간 뒤에도 로그인돼 있는지 확인하세요.
- **무료 플랜 CPU 한도**: 요청 하나당 CPU 10ms(외부 API·DB를 기다리는 시간은 빼고). 엑셀 상품 올리기처럼 무거운 요청이 실패하면 Workers 유료 플랜(월 $5)을 검토하세요.
- **Next.js 버전**: 어댑터가 요구하는 최소 버전이 있습니다(지금 16.4.5 이상). Next.js를 올릴 때 어댑터도 같이 올리세요.
- 캐시용 R2 버킷과 이미지 최적화 연결은 쓰지 않습니다(`next/image` 미사용).

## Cloudflare를 그만 쓸 때 (예: Vercel로 이동)

Cloudflare 관련 코드는 아래가 전부이고, 나머지 앱 코드는 건드리지 않았습니다. 지우면 원래 상태로 돌아갑니다.

1. 파일 삭제: `wrangler.jsonc`, `open-next.config.ts`, `cloudflare-worker.js`, `public/_headers`, `docs/deploy-cloudflare.md`
2. `npm uninstall @opennextjs/cloudflare wrangler`
3. `package.json`의 `cf:build`, `cf:preview` 스크립트 삭제
4. `.gitignore`의 `# Cloudflare(OpenNext)` 아래 세 줄 삭제
5. README의 배포 문단과 이 문서 링크 정리

Vercel은 `vercel.json`(크론)이 그대로 남아 있어 저장소만 연결하면 됩니다.
