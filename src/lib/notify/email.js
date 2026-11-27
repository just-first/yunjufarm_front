import 'server-only'

// 메일 보내기 (Resend HTTP API). RESEND_API_KEY·MAIL_FROM이 없으면 보내지 않고 { skipped: true }를 돌려줍니다.
// 그래서 키가 없는 개발 환경에서도 예약 작업이 멈추지 않습니다. 설명: docs/notifications.md
//
// 카카오 알림톡은 src/lib/notify/alimtalk.js (솔라피 키·템플릿을 넣으면 켜집니다. docs/alimtalk.md)

const API = 'https://api.resend.com/emails'

export const emailEnabled = () => Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM)

/** 메일 속 링크용 사이트 주소 (끝 / 없이) */
export const siteUrl = () => (process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || process.env.OPENROUTER_SITE_URL || 'http://localhost:3000').replace(/\/+$/, '')

const escape = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

/**
 * 간단한 안내 메일 본문. lines는 문단, link는 [바로가기] 버튼.
 * @param {{ title: string, lines: string[], link?: { href: string, label: string } }} input
 */
export function simpleHtml({ title, lines, link }) {
  const body = lines.map((l) => `<p style="margin:0 0 12px;line-height:1.6">${escape(l)}</p>`).join('')
  const button = link
    ? `<p style="margin:20px 0"><a href="${escape(link.href)}" style="background:#2f6b3a;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">${escape(link.label)}</a></p>`
    : ''
  return `<div style="font-family:sans-serif;max-width:560px;color:#222"><h2 style="font-size:18px">${escape(title)}</h2>${body}${button}<p style="color:#888;font-size:12px">윤주농장에서 보낸 안내 메일입니다.</p></div>`
}

/**
 * @param {{ to: string | string[], subject: string, html: string }} mail
 * @returns {Promise<{ sent: true } | { skipped: true } | { error: string }>}
 */
export async function sendEmail({ to, subject, html }) {
  if (!emailEnabled()) return { skipped: true }
  const list = (Array.isArray(to) ? to : [to]).filter(Boolean)
  if (!list.length) return { skipped: true }
  try {
    const res = await fetch(API, {
      method: 'POST',
      headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: process.env.MAIL_FROM, to: list, subject, html }),
      signal: AbortSignal.timeout(10_000),
    })
    if (res.ok) return { sent: true }
    const text = await res.text().catch(() => '')
    console.error('[email] 보내기 실패', res.status, text.slice(0, 300))
    return { error: `메일 보내기 실패 (${res.status})` }
  } catch (error) {
    console.error('[email] 보내기 실패', error.message)
    return { error: error.message }
  }
}
