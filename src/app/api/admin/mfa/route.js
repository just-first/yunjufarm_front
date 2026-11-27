import { NextResponse } from 'next/server'
import { adminFromRequest } from '@/lib/admin/apiGuard.js'
import { audit } from '@/lib/admin/audit.js'
import { ADMIN_ACCESS_COOKIE, unsealAdminCookie, writeAdminSession } from '@/lib/admin/cookies.js'
import { enrollTotp, unenrollTotp, verifiedTotp, verifyTotp } from '@/lib/admin/mfa.js'
import { registerAdminSession } from '@/lib/admin/session.js'
import { handle } from '@/lib/api/handle.js'
import { KEEP_LOGIN_COOKIE } from '@/lib/auth/keepLogin.js'

// 관리자 2단계 인증(인증 앱) 켜기·끄기 — 관리자 → 설정 화면에서 부릅니다. (src/lib/admin/mfa.js)
//
// GET  /api/admin/mfa                                  → { enabled }
// POST /api/admin/mfa { action: 'enroll' }             → { factorId, qr, secret }  QR을 인증 앱으로 찍습니다
// POST /api/admin/mfa { action: 'verify', factorId, code } → { enabled: true }   코드가 맞으면 켜지고, 쿠키를 aal2 토큰으로 바꿉니다
// POST /api/admin/mfa { action: 'disable' }            → { enabled: false }

const unauthorized = () => Response.json({ error: '관리자 권한이 필요합니다.' }, { status: 401 })

export const GET = handle(async (request) => {
  const admin = await adminFromRequest(request)
  if (!admin) return unauthorized()
  return Response.json({ enabled: Boolean(verifiedTotp(admin)) })
})

export const POST = handle(async (request) => {
  const admin = await adminFromRequest(request)
  if (!admin) return unauthorized()
  const token = unsealAdminCookie(request.cookies.get(ADMIN_ACCESS_COOKIE)?.value)
  const body = await request.json().catch(() => null)
  const fail = (result) => Response.json({ error: result.error }, { status: result.status >= 500 ? 502 : 400 })

  if (body?.action === 'enroll') {
    if (verifiedTotp(admin)) return Response.json({ error: '이미 2단계 인증이 켜져 있어요.' }, { status: 409 })
    const result = await enrollTotp(token, admin)
    return result.error ? fail(result) : Response.json(result.data)
  }

  if (body?.action === 'verify') {
    const code = String(body.code ?? '').replace(/\s/g, '')
    if (!/^\d{6}$/.test(code) || typeof body.factorId !== 'string') {
      return Response.json({ error: '인증 앱에 표시된 6자리 코드를 입력해 주세요.' }, { status: 400 })
    }
    const result = await verifyTotp(token, body.factorId, code)
    if (result.error) return Response.json({ error: '코드가 맞지 않아요. 앱에 표시된 새 코드로 다시 시도해 주세요.' }, { status: 400 })
    // 같은 세션이 aal2로 올라간 새 토큰입니다. 쿠키를 바꿔 끼워야 다음 요청부터 통과합니다.
    await registerAdminSession(result.data.access_token, admin.id)
    audit(admin, { action: 'mfa.enable', targetType: 'admin', targetId: admin.id })
    const keep = request.cookies.get(KEEP_LOGIN_COOKIE)?.value === '1'
    return writeAdminSession(NextResponse.json({ enabled: true }), result.data, keep)
  }

  if (body?.action === 'disable') {
    const factor = verifiedTotp(admin)
    if (!factor) return Response.json({ enabled: false })
    const result = await unenrollTotp(token, factor.id)
    if (result.error) return fail(result)
    audit(admin, { action: 'mfa.disable', targetType: 'admin', targetId: admin.id })
    return Response.json({ enabled: false })
  }

  return Response.json({ error: 'action은 enroll, verify, disable 중 하나입니다.' }, { status: 400 })
})
