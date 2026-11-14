import { handle } from '@/lib/api/handle.js'
import { cronAuthorized } from '@/lib/api/cron.js'
import { sendAlertDigest } from '@/lib/admin/alertDigest.js'

// 관리자 알림 메일: 대시보드 '처리할 일'을 하루 한 번 알림 수신자(관리자 → 설정)에게 메일로 보냅니다.
// 처리할 일이 없으면 보내지 않습니다. 메일 설정(RESEND_API_KEY·MAIL_FROM)이 없으면 건너뜁니다.
//
// GET /api/cron/alerts   Authorization: Bearer <CRON_SECRET>

export const maxDuration = 60

export const GET = handle(async (request) => {
  if (!cronAuthorized(request)) return Response.json({ error: '권한이 없습니다.' }, { status: 401 })
  return Response.json(await sendAlertDigest())
})
