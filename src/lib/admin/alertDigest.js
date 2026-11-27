import 'server-only'
import { getAlerts } from './alerts.js'
import { readSiteSettingsRow } from '@/lib/settings/site.js'
import { emailEnabled, sendEmail, simpleHtml, siteUrl } from '@/lib/notify/email.js'
import { alimtalkReady, sendAlimtalk } from '@/lib/notify/alimtalk.js'

// 관리자 알림 메일 (예약 작업 /api/cron/alerts 가 하루 한 번 부릅니다)
// 대시보드 '처리할 일' 중 건수가 있는 항목을, 관리자 → 설정 → 알림 수신자 가운데
// '이메일' 채널을 고르고 그 항목(또는 '전체')을 받기로 한 사람에게 보냅니다.
// '알림톡' 채널을 고른 사람에게는 솔라피 키·템플릿(KAKAO_TPL_ADMIN_DIGEST)이 있을 때 알림톡으로도 보냅니다.

const parse = (raw) => {
  try {
    return typeof raw === 'string' ? JSON.parse(raw) : raw
  } catch {
    return null
  }
}

// 같은 메일·번호가 수신자 목록에 두 번 있으면(항목별로 따로 등록한 경우 등) 한 통으로 합칩니다.
// 받을 항목은 합치고, 이름은 처음 것을 씁니다. 같은 알림이 한 사람에게 두 번 가지 않게 하려는 것입니다.
function mergeBy(list, keyOf) {
  const merged = new Map()
  for (const r of list) {
    const key = keyOf(r)
    const prev = merged.get(key)
    merged.set(key, prev ? { ...prev, topics: [...new Set([...(prev.topics ?? []), ...(r.topics ?? [])])] } : r)
  }
  return [...merged.values()]
}

export async function sendAlertDigest() {
  const mail = emailEnabled()
  const kakao = alimtalkReady('adminDigest')
  if (!mail && !kakao) return { skipped: '메일 설정(RESEND_API_KEY·MAIL_FROM)도 알림톡 설정도 없어 보내지 않았어요.' }
  const row = await readSiteSettingsRow()
  const all = (row.alert_recipients ?? []).map(parse).filter(Boolean)
  const byMail = mail
    ? mergeBy(all.filter((r) => r.email && r.channels?.includes('email')), (r) => String(r.email).trim().toLowerCase())
    : []
  const byKakao = kakao
    ? mergeBy(all.filter((r) => r.phone && r.channels?.includes('alimtalk')), (r) => String(r.phone).replace(/\D/g, ''))
    : []
  if (!byMail.length && !byKakao.length) return { skipped: '메일·알림톡으로 받는 알림 수신자가 없어요.' }

  const open = (await getAlerts()).filter((a) => a.count > 0)
  if (!open.length) return { sent: 0, alerts: 0 }

  const digestFor = (r) => {
    const mine = r.topics?.includes('all') ? open : open.filter((a) => r.topics?.includes(a.key))
    // (항목은 getAlerts()에서 key마다 하나씩이라 한 메일 안에서 겹치지 않습니다)
    return mine.length ? { mine, title: `처리할 일 ${mine.reduce((s, a) => s + a.count, 0)}건이 있어요` } : null
  }

  let sent = 0
  for (const r of byMail) {
    const d = digestFor(r)
    if (!d) continue
    const result = await sendEmail({
      to: r.email,
      subject: `[윤주농장 관리자] ${d.title}`,
      html: simpleHtml({
        title: d.title,
        lines: [`${r.name}님, 오늘 확인할 항목입니다.`, ...d.mine.map((a) => `· ${a.label}: ${a.count}건`)],
        link: { href: `${siteUrl()}/admin`, label: '관리자 대시보드 열기' },
      }),
    })
    if (result.sent) sent++
  }
  let kakaoSent = 0
  for (const r of byKakao) {
    const d = digestFor(r)
    if (!d) continue
    const result = await sendAlimtalk('adminDigest', r.phone, {
      제목: d.title,
      항목: d.mine.map((a) => `${a.label} ${a.count}건`).join(', '),
      링크: `${siteUrl()}/admin`,
    })
    if (result.sent) kakaoSent++
  }
  return { sent, kakaoSent, alerts: open.length }
}
