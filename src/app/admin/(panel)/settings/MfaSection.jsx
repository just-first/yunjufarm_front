'use client'

import { useEffect, useState } from 'react'
import { Flash } from '../_ui/ui.jsx'

// 관리자 2단계 인증(인증 앱) 켜기·끄기. 켠 계정만 로그인 때 6자리 코드를 한 번 더 묻습니다. (src/lib/admin/mfa.js)
// 여러 사람이 같이 쓰는 계정에서 켜면 휴대폰을 가진 사람만 들어올 수 있으니 주의합니다.

async function call(body) {
  const res = await fetch('/api/admin/mfa', {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? '처리하지 못했어요. 잠시 후 다시 시도해 주세요.')
  return data
}

export default function MfaSection() {
  const [enabled, setEnabled] = useState(null) // null = 불러오는 중
  const [enroll, setEnroll] = useState(null) // { factorId, qr, secret }
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [flash, setFlash] = useState('')

  useEffect(() => {
    call()
      .then((d) => setEnabled(d.enabled))
      .catch((e) => setError(e.message))
  }, [])

  const run = (fn) => async () => {
    setBusy(true)
    setError('')
    setFlash('')
    try {
      await fn()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const start = run(async () => {
    setEnroll(await call({ action: 'enroll' }))
    setCode('')
  })
  const confirm = run(async () => {
    await call({ action: 'verify', factorId: enroll.factorId, code })
    setEnroll(null)
    setEnabled(true)
    setFlash('2단계 인증을 켰어요. 다음 로그인부터 코드를 물어요.')
  })
  const disable = run(async () => {
    if (!window.confirm('2단계 인증을 끌까요? 비밀번호만으로 로그인하게 됩니다.')) return
    await call({ action: 'disable' })
    setEnabled(false)
    setFlash('2단계 인증을 껐어요.')
  })

  return (
    <section className="admin-panel">
      <h2>2단계 인증</h2>
      <p className="settings-desc">
        켜면 관리자 로그인 때 휴대폰 인증 앱(Google Authenticator 등)의 6자리 코드를 한 번 더 확인합니다. 지금 로그인한 계정에만
        적용돼요. 여러 사람이 함께 쓰는 계정이라면 켜기 전에 꼭 상의하세요.
      </p>

      {enroll ? (
        <div className="settings-mfa">
          {enroll.qr && <img className="settings-mfa__qr" src={enroll.qr} alt="인증 앱으로 찍을 QR 코드" width={180} height={180} />}
          <div>
            <p className="settings-note">
              인증 앱으로 QR을 찍거나, 아래 키를 직접 입력한 뒤 앱에 표시된 6자리 코드를 넣으세요.
            </p>
            {enroll.secret && <code className="settings-mfa__secret">{enroll.secret}</code>}
            <label className="field">
              <span>인증 코드</span>
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="6자리 숫자"
              />
            </label>
          </div>
        </div>
      ) : (
        <p className="settings-note">현재 상태: {enabled == null ? '확인 중…' : enabled ? '켜짐' : '꺼짐'}</p>
      )}

      <div className="settings-foot">
        <Flash message={flash} />
        {error && (
          <span className="settings-error" role="alert">
            {error}
          </span>
        )}
        {enroll && (
          <button type="button" className="admin-btn" onClick={() => setEnroll(null)} disabled={busy}>
            취소
          </button>
        )}
        {enroll ? (
          <button type="button" className="admin-btn admin-btn--primary" onClick={confirm} disabled={busy || code.length !== 6}>
            확인하고 켜기
          </button>
        ) : enabled ? (
          <button type="button" className="admin-btn" onClick={disable} disabled={busy}>
            끄기
          </button>
        ) : (
          <button type="button" className="admin-btn admin-btn--primary" onClick={start} disabled={busy || enabled == null}>
            켜기
          </button>
        )}
      </div>
    </section>
  )
}
