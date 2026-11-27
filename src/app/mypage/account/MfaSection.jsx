'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/db/supabaseClient.js'

// 마이페이지 → 계정 관리 → 2단계 인증(인증 앱). 구매자·판매자 누구나 켤 수 있고, 켠 계정만 로그인 때 6자리 코드를 한 번 더 묻습니다.
// Supabase Auth MFA(TOTP)를 브라우저 세션으로 바로 씁니다. 판단 규칙은 src/lib/auth/mfa.js
//  - 켜기: enroll(QR·키 발급) → 앱의 코드로 challengeAndVerify → 이 세션은 바로 aal2
//  - 끄기: unenroll (Supabase가 aal2 세션에서만 허락 — 켠 계정은 코드까지 넣고 들어와 있으므로 그대로 됩니다)

const isVerifiedTotp = (f) => f.factor_type === 'totp' && f.status === 'verified'

export default function MfaSection() {
  const [factor, setFactor] = useState(undefined) // undefined = 불러오는 중, null = 꺼짐
  const [enroll, setEnroll] = useState(null) // { factorId, qr, secret }
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    supabase.auth.mfa.listFactors().then(({ data, error: e }) => {
      if (!active) return
      if (e) return setError('2단계 인증 상태를 불러오지 못했어요. 잠시 후 다시 열어주세요.')
      setFactor((data?.all ?? []).find(isVerifiedTotp) ?? null)
    })
    return () => {
      active = false
    }
  }, [])

  const run = (fn) => async () => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await fn()
    } catch (e) {
      setError(e.message || '처리하지 못했어요. 잠시 후 다시 시도해주세요.')
    } finally {
      setBusy(false)
    }
  }

  const start = run(async () => {
    // 지난번에 QR만 띄우고 끝내지 않은 수단이 있으면 지우고 새로 만듭니다.
    const { data: list } = await supabase.auth.mfa.listFactors()
    for (const f of list?.all ?? []) {
      if (f.factor_type === 'totp' && f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id })
    }
    // 인증 앱 목록에 '윤주팜'으로 보입니다. 켜진 수단은 하나만 두므로(켜져 있으면 이 버튼이 없음) 이름이 겹치지 않습니다.
    const { data, error: e } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: '윤주팜', issuer: '윤주팜' })
    if (e) throw new Error('인증 앱 등록을 시작하지 못했어요. 잠시 후 다시 시도해주세요.')
    setEnroll({ factorId: data.id, qr: data.totp?.qr_code, secret: data.totp?.secret })
    setCode('')
  })

  const confirm = run(async () => {
    const { error: e } = await supabase.auth.mfa.challengeAndVerify({ factorId: enroll.factorId, code })
    if (e) throw new Error('코드가 맞지 않아요. 앱에 표시된 새 코드로 다시 입력해주세요.')
    setFactor({ id: enroll.factorId })
    setEnroll(null)
    setNotice('2단계 인증을 켰어요. 다음 로그인부터 인증 앱의 코드를 한 번 더 물어요.')
  })

  const cancel = run(async () => {
    await supabase.auth.mfa.unenroll({ factorId: enroll.factorId }).catch(() => {})
    setEnroll(null)
  })

  const disable = run(async () => {
    if (!window.confirm('2단계 인증을 끌까요? 다음 로그인부터 비밀번호만 확인합니다.')) return
    const { error: e } = await supabase.auth.mfa.unenroll({ factorId: factor.id })
    if (e) throw new Error('끄지 못했어요. 로그아웃 후 코드까지 넣고 다시 로그인한 뒤 시도해주세요.')
    setFactor(null)
    setNotice('2단계 인증을 껐어요.')
  })

  return (
    <section className="mk-panel" style={{ marginTop: 16 }}>
      <h2 className="mk-panel__title">2단계 인증 (인증 앱)</h2>
      <p>
        켜 두면 로그인할 때 비밀번호(또는 Google·네이버) 다음에 휴대폰 인증 앱(Google Authenticator, Microsoft Authenticator
        등)의 6자리 숫자를 한 번 더 확인해요. 비밀번호가 새어 나가도 휴대폰이 없으면 들어올 수 없어요.
      </p>

      {enroll ? (
        <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', alignItems: 'flex-start', marginTop: 12 }}>
          {enroll.qr && (
            <img src={enroll.qr} alt="인증 앱으로 찍을 QR 코드" width={180} height={180} style={{ background: '#fff' }} />
          )}
          <div style={{ flex: '1 1 240px', maxWidth: 420 }}>
            <p>1. 인증 앱에서 QR을 찍거나, 아래 키를 직접 입력하세요.</p>
            {enroll.secret && (
              <code style={{ display: 'block', wordBreak: 'break-all', margin: '6px 0 12px', fontSize: 14 }}>{enroll.secret}</code>
            )}
            <p>2. 앱에 나온 6자리 숫자를 넣으세요.</p>
            <div className="mk-field">
              <label htmlFor="mfa-code">인증 코드</label>
              <input
                id="mfa-code"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="6자리 숫자"
              />
            </div>
          </div>
        </div>
      ) : (
        <p style={{ marginTop: 8 }}>
          현재 상태: <strong>{factor === undefined ? '확인 중…' : factor ? '켜짐' : '꺼짐'}</strong>
        </p>
      )}

      {factor && !enroll && (
        <p style={{ marginTop: 8, fontSize: 14 }}>
          휴대폰을 바꾸거나 잃어버리면 코드를 받을 수 없어요. 바꾸기 전에 여기서 끄고 새 휴대폰으로 다시 켜 주세요. 이미 잃어버렸다면
          고객센터로 문의해 주세요.
        </p>
      )}
      {error && <p className="mk-field__error">{error}</p>}
      {notice && <p>{notice}</p>}

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 12 }}>
        {enroll ? (
          <>
            <button type="button" className="mk-btn mk-btn--green" onClick={confirm} disabled={busy || code.length !== 6}>
              확인하고 켜기
            </button>
            <button type="button" className="mk-link-btn" onClick={cancel} disabled={busy}>
              취소
            </button>
          </>
        ) : factor ? (
          <button type="button" className="mk-btn" onClick={disable} disabled={busy}>
            끄기
          </button>
        ) : (
          <button type="button" className="mk-btn mk-btn--green" onClick={start} disabled={busy || factor === undefined}>
            켜기
          </button>
        )}
      </div>
    </section>
  )
}
