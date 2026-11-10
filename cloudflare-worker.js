// Cloudflare Worker 진입점. 화면·API 요청은 OpenNext가 만든 워커에 그대로 넘기고,
// 크론(wrangler.jsonc의 triggers)이 울리면 시세 수집 API를 CRON_SECRET과 함께 부릅니다.
// .open-next/worker.js는 `npx opennextjs-cloudflare build`가 만드는 파일입니다. (docs/deploy-cloudflare.md)
import handler from './.open-next/worker.js'

export default {
  fetch: handler.fetch,

  async scheduled(event, env, ctx) {
    const request = new Request('https://cron.local/api/cron/market-prices', {
      headers: { authorization: `Bearer ${env.CRON_SECRET}` },
    })
    ctx.waitUntil(
      handler.fetch(request, env, ctx).then(async (res) => {
        if (!res.ok) console.error('[cron/market-prices]', res.status, await res.text())
      }),
    )
  },
}
