'use client'

import { useEffect, useState } from 'react'
import { BANK_CODES, guessBankCode, SELLER_PAYOUT_STATUS } from '@/lib/payments/payoutLabels.js'
import { Badge, DetailList } from '../_ui/ui.jsx'

// 판매자 관리 → 상세 → 토스 지급대행 셀러 등록·상태. 서버: /api/admin/sellers/:id/payout → src/lib/admin/payouts.js
// TOSS_PAYOUT_ENABLED=true일 때만 SellersManager가 그립니다. 등록에는 입점 정보(상호·대표자·사업자번호·연락처)와
// 판매자가 판매자 센터에서 적은 정산 계좌를 그대로 씁니다.

const BUSINESS_TYPES = [
  ['INDIVIDUAL_BUSINESS', '개인사업자'],
  ['CORPORATE', '법인사업자'],
]

async function call(sellerId, method, body) {
  const res = await fetch(`/api/admin/sellers/${sellerId}/payout`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? `처리하지 못했습니다. (${res.status})`)
  return data.item
}

export default function TossSellerField({ sellerId }) {
  const [info, setInfo] = useState(null)
  const [businessType, setBusinessType] = useState('INDIVIDUAL_BUSINESS')
  const [bankCode, setBankCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    let alive = true
    call(sellerId, 'GET')
      .then((item) => {
        if (!alive) return
        setInfo(item)
        setBankCode(guessBankCode(item.bank))
      })
      .catch((err) => alive && setMessage(err.message))
    return () => {
      alive = false
    }
  }, [sellerId])

  const run = async (body, done) => {
    setBusy(true)
    setMessage('')
    try {
      const item = await call(sellerId, 'POST', body)
      setInfo((v) => ({ ...v, ...item }))
      setMessage(done)
    } catch (err) {
      setMessage(err.message)
    } finally {
      setBusy(false)
    }
  }

  const [label, tone, desc] = SELLER_PAYOUT_STATUS[info?.payoutStatus] ?? []

  return (
    <>
      <h3>토스 지급대행</h3>
      {!info ? (
        <p className="admin-panel__note">{message || '불러오는 중…'}</p>
      ) : info.tossSellerId ? (
        <>
          <DetailList
            rows={[
              ['상태', label ? <Badge key="s" tone={tone}>{label}</Badge> : '확인 필요'],
              ['토스 셀러 id', info.tossSellerId],
              ['등록일', info.payoutRegisteredAt],
            ].filter(([, v]) => v != null)}
          />
          {desc && <p className="admin-panel__note">{desc}</p>}
          <button type="button" className="admin-btn" disabled={busy} onClick={() => run({ action: 'refresh' }, '토스에서 상태를 다시 읽었습니다.')}>
            상태 새로고침
          </button>
        </>
      ) : (
        <>
          <DetailList
            rows={[
              ['상호', info.shopName],
              ['대표자', info.ceo],
              ['사업자번호', info.bizNumber],
              ['정산 계좌', info.accountTail ? `${info.bank ?? '-'} ****${info.accountTail} (${info.holder ?? '-'})` : '등록 안 됨'],
            ]}
          />
          <label className="admin-field">
            <span>사업자 구분</span>
            <select className="admin-select" value={businessType} onChange={(e) => setBusinessType(e.target.value)}>
              {BUSINESS_TYPES.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label className="admin-field">
            <span>은행 (판매자가 적은 이름: {info.bank ?? '-'})</span>
            <select className="admin-select" value={bankCode} onChange={(e) => setBankCode(e.target.value)}>
              <option value="">은행을 고르세요</option>
              {BANK_CODES.map(([code, name]) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <p className="admin-panel__note">
            개인사업자는 등록 뒤 토스가 판매자 휴대폰으로 본인인증 문자를 보냅니다. 판매자가 인증을 마쳐야 송금할 수 있습니다.
          </p>
          <button
            type="button"
            className="admin-btn admin-btn--primary"
            disabled={busy || !bankCode || !info.accountTail}
            onClick={() => run({ action: 'register', businessType, bankCode }, '토스 셀러로 등록했습니다.')}
          >
            토스 셀러 등록
          </button>
        </>
      )}
      {info && message && <p className="admin-panel__note">{message}</p>}
    </>
  )
}
