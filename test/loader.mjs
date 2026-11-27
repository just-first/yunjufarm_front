// 시험에서 앱 코드를 그대로 불러오기 위한 모듈 해석기입니다.
// - '@/…' → src/…  (Next 별칭)
// - server-only, next/*, DB·토스·서버 세션 → test/stubs/ 의 가짜 모듈 (네트워크·DB에 닿지 않게)
const ROOT = new URL('../', import.meta.url)
const stub = (name) => new URL(`./stubs/${name}`, import.meta.url).href

const BY_NAME = {
  'server-only': stub('empty.mjs'),
  'next/server': stub('next-server.mjs'),
  'next/headers': stub('next-headers.mjs'),
  'next/navigation': stub('next-navigation.mjs'),
  'next/cache': stub('next-cache.mjs'),
}
// 실제 파일 위치로 바꿔 끼우는 것 (상대 경로로 불러도 걸리게)
const BY_FILE = {
  'src/lib/db/supabase.js': stub('supabase.mjs'),
  'src/lib/db/supabaseServer.js': stub('supabaseServer.mjs'),
  'src/lib/payments/toss.js': stub('toss.mjs'),
}

export async function resolve(specifier, context, next) {
  if (BY_NAME[specifier]) return { url: BY_NAME[specifier], shortCircuit: true }
  const target = specifier.startsWith('@/') ? new URL(`src/${specifier.slice(2)}`, ROOT).href : specifier
  const result = await next(target, context)
  for (const [file, url] of Object.entries(BY_FILE)) {
    if (result.url === new URL(file, ROOT).href) return { url, shortCircuit: true }
  }
  return result
}
