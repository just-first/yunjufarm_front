// 모든 응답에 붙이는 보안 헤더. 바꿔도 화면이 깨지지 않는 것만 골랐습니다.
// 외부 스크립트(토스 결제 등)를 막는 script-src 같은 CSP 항목은 연동이 끝난 뒤 따로 정하세요.
const securityHeaders = [
  // 다른 사이트가 우리 화면을 iframe에 넣어 클릭을 가로채는 것(클릭재킹)을 막습니다.
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'" },
  // 업로드된 파일을 브라우저가 멋대로 스크립트로 해석하지 않게 합니다.
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  // 외부 사이트로 이동할 때 주소 전체(쿼리 포함) 대신 도메인만 넘깁니다.
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // 쓰지 않는 브라우저 기능은 끕니다. (라벨 촬영은 파일 입력이라 camera와 무관)
  // 마이크는 상추봇 음성 입력(useSpeechInput.js)이 쓰므로 우리 사이트에서만 허용합니다. 다른 사이트에 끼워 넣은 화면에서는 꺼집니다.
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), geolocation=(), browsing-topics=()' },
  // 한 번 HTTPS로 들어온 브라우저는 2년간 HTTP로 접속하지 않습니다. (localhost HTTP에서는 무시됨)
  { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
]

/** @type {import('next').NextConfig} */
const nextConfig = {
  // 개발 서버 왼쪽 아래에 뜨는 Next.js 표시기를 숨깁니다. 화면을 가려서요.
  // 컴파일·런타임 오류는 이걸 꺼도 그대로 표시됩니다.
  devIndicators: false,

  // 응답에서 X-Powered-By: Next.js를 뺍니다. 어떤 프레임워크인지 알려 줄 이유가 없어서요.
  poweredByHeader: false,

  headers() {
    return [{ source: '/:path*', headers: securityHeaders }]
  },
}

export default nextConfig
