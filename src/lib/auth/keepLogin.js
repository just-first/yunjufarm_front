// "로그인 상태 유지" 설정입니다. 브라우저·서버(proxy, 라우트)가 같이 씁니다.
//
// 로그인 창에서 체크하면 표시 쿠키(yj_keep=1)를 남기고, 로그인 쿠키(쇼핑몰 세션·관리자 세션)를 쓸 때마다
// 이 표시를 확인합니다.
// - 표시가 있으면: 쿠키에 만료일(maxAge)을 그대로 둬서 브라우저를 껐다 켜도 로그인이 유지됩니다.
// - 표시가 없으면: 만료일을 빼서 "세션 쿠키"로 씁니다. 브라우저를 닫으면 쿠키가 사라져 로그아웃됩니다.
// 세션 토큰은 한 시간마다 갱신되며 쿠키를 다시 쓰므로, 갱신할 때도 같은 규칙이 계속 적용됩니다.

export const KEEP_LOGIN_COOKIE = 'yj_keep'
export const KEEP_LOGIN_MAX_AGE = 60 * 60 * 24 * 400 // 400일 (브라우저 상한)

/** 쿠키 옵션에서 만료일을 빼야 하면 뺍니다. 지우는 쿠키(값이 빈 쿠키)는 그대로 둬야 실제로 지워집니다. */
export function applyKeepLogin(options, keep, value) {
  if (keep || !value) return options
  const { maxAge: _maxAge, expires: _expires, ...rest } = options ?? {}
  return rest
}
