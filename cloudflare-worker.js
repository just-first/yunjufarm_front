// Cloudflare Worker 진입점. 화면·API 요청은 OpenNext가 만든 워커에 그대로 넘기고,
// 크론(wrangler.jsonc의 triggers)이 울리면 시각에 맞는 예약 작업 API를 CRON_SECRET과 함께 부릅니다.
// .open-next/worker.js는 `npx opennextjs-cloudflare build`가 만드는 파일입니다. (docs/deploy-cloudflare.md)
import handler from './.open-next/worker.js'

// wrangler.jsonc triggers.crons 값 → 부를 API. 크론 문자열을 바꾸면 여기도 같이 바꿔야 합니다.
const JOBS = {
  '0 7 * * *': '/api/cron/market-prices', // 매일 07:00 UTC(한국 16:00) KAMIS 시세 수집
  '0 * * * *': '/api/cron/orders', // 매시 정각: 결제 대기 만료·자동 구매 확정·구매 후기 요청
  '0 0 * * *': '/api/cron/alerts', // 매일 00:00 UTC(한국 09:00) 관리자 알림 메일
}

export default {
  fetch: handler.fetch,

  async scheduled(event, env, ctx) {
    const path = JOBS[event.cron]
    if (!path) return console.error('[cron] 모르는 크론', event.cron)
    const request = new Request(`https://cron.local${path}`, {
      headers: { authorization: `Bearer ${env.CRON_SECRET}` },
    })
    ctx.waitUntil(
      handler.fetch(request, env, ctx).then(async (res) => {
        if (!res.ok) console.error(`[cron] ${path}`, res.status, await res.text())
      }),
    )
  },
}
