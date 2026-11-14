import 'server-only'

// 예약 작업(/api/cron/*) 인증. Authorization: Bearer <CRON_SECRET> 이 맞아야 통과합니다.
// CRON_SECRET이 없으면 개발 서버에서만 열리고, 배포 환경에서는 막힙니다.
export function cronAuthorized(request) {
  const secret = process.env.CRON_SECRET
  if (!secret) return process.env.NODE_ENV !== 'production'
  return request.headers.get('authorization') === `Bearer ${secret}`
}
