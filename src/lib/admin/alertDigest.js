import 'server-only'
import { getAlerts } from './alerts.js'
import { readSiteSettingsRow } from '@/lib/settings/site.js'
import { emailEnabled, sendEmail, simpleHtml, siteUrl } from '@/lib/notify/email.js'

// 관리자 알림 메일 (예약 작업 /api/cron/alerts 가 하루 한 번 부릅니다)
// 대시보드 '처리할 일' 중 건수가 있는 항목을, 관리자 → 설정 → 알림 수신자 가운데
// '이메일' 채널을 고르고 그 항목(또는 '전체')을 받기로 한 사람에게 보냅니다.
// 알림톡 채널은 저장만 되고 아직 보내지 않습니다(카카오 발송 대행 계약 필요).

const parse = (raw) => {
  try {
    return typeof raw === 'string' ? JSON.parse(raw) : raw
  } catch {
    return null
  }
}

export async function sendAlertDigest() {
  if (!emailEnabled()) return { skipped: '메일 설정(RESEND_API_KEY·MAIL_FROM)이 없어 보내지 않았어요.' }
  const row = await readSiteSettingsRow()
  const recipients = (row.alert_recipients ?? []).map(parse).filter((r) => r?.email && r.channels?.includes('email'))
  if (!recipients.length) return { skipped: '이메일로 받는 알림 수신자가 없어요.' }

  const open = (await getAlerts()).filter((a) => a.count > 0)
  if (!open.length) return { sent: 0, alerts: 0 }

  let sent = 0
  for (const r of recipients) {
    const mine = r.topics?.includes('all') ? open : open.filter((a) => r.topics?.includes(a.key))
    if (!mine.length) continue
    const title = `처리할 일 ${mine.reduce((s, a) => s + a.count, 0)}건이 있어요`
    const result = await sendEmail({
      to: r.email,
      subject: `[윤주농장 관리자] ${title}`,
      html: simpleHtml({
        title,
        lines: [`${r.name}님, 오늘 확인할 항목입니다.`, ...mine.map((a) => `· ${a.label}: ${a.count}건`)],
        link: { href: `${siteUrl()}/admin`, label: '관리자 대시보드 열기' },
      }),
    })
    if (result.sent) sent++
  }
  return { sent, alerts: open.length }
}
