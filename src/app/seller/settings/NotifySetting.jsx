'use client'

import { useEffect, useState } from 'react'

// 판매자 정보 → '알림 메일 받기' 켜기·끄기. 누르면 바로 저장합니다. (/api/seller/notifications)
// 새 주문·보낼 날짜·새 문의를 메일로도 받을지 정합니다. 판매자 센터 위쪽 알림은 끄더라도 항상 보여요.

export default function NotifySetting() {
  const [settings, setSettings] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    fetch('/api/seller/notifications?settings=1')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => alive && data?.settings && setSettings(data.settings))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  if (!settings) return null

  const toggle = async (e) => {
    const on = e.target.checked
    setSaving(true)
    setError('')
    try {
      const res = await fetch('/api/seller/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notifyOrders: on }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || '저장하지 못했어요. 잠시 뒤 다시 해 주세요.')
      setSettings((s) => ({ ...s, notifyOrders: data.notifyOrders }))
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="mk-panel mk-form" aria-labelledby="sp-notify">
      <div>
        <h2 id="sp-notify">알림 메일</h2>
        <p className="mk-form__hint">새 주문이 들어오거나, 보낼 날짜가 되었거나, 손님 문의가 오면 메일로 알려 드려요.</p>
      </div>
      <label className="mk-notify-toggle">
        <input type="checkbox" checked={settings.notifyOrders} onChange={toggle} disabled={saving || !settings.ready} />
        <span>알림 메일 받기</span>
      </label>
      <p className="mk-field__hint">
        {settings.email ? `받는 주소: ${settings.email} (위 ‘이메일’ 칸을 바꾸면 그 주소로 가요)` : '위 ‘이메일’ 칸에 주소를 적으면 그 주소로 보내 드려요.'}
        {' '}메일을 끄더라도 판매자 센터 위쪽 알림은 그대로 보여요.
      </p>
      {!settings.ready && <p className="mk-field__hint">이 설정은 아직 준비 중이에요. 지금은 메일이 켜진 상태로 보내져요.</p>}
      {error && (
        <p className="mk-field__error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
