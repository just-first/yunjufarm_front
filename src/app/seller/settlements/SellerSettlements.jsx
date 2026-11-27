'use client'

import { useEffect, useState } from 'react'
import { formatPrice } from '@/data/products.js'
import SellerBar from '../SellerBar.jsx'
import SettlementExport from './SettlementExport.jsx'
import { Spinner } from '@/components/Progress.jsx'

// 생산자 센터 → 정산 내역.
// 관리자가 기간별로 정산을 만들면(배송 완료·구매 확정 주문 기준) 여기 보입니다. 지급 예정일 = 기간 끝 + 7일.
// 정산 받을 계좌도 여기서 등록합니다. (GET·PATCH /api/seller/settlements)

const STATUS = { scheduled: '지급 예정', held: '지급 보류', paid: '지급 완료' }

export default function SellerSettlements() {
  const [data, setData] = useState(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    fetch('/api/seller/settlements')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error())))
      .then((d) => alive && setData(d))
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
    }
  }, [])

  const net = data ? data.upcoming.sales - data.upcoming.refunds : 0
  const estimate = Math.max(0, net - Math.round((net * (data?.commissionRate ?? 0)) / 100))

  return (
    <div className="mk mk-studio">
      <SellerBar />
      <div className="mk-wrap mk-studio__layout">
        <div className="mk-studio__main">
          {failed ? (
            <p className="mk-panel">정산 내역을 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.</p>
          ) : !data ? (
            <p className="mk-panel">불러오고 있어요…</p>
          ) : (
            <>
              <AccountPanel
                account={data.account}
                onSaved={(account) => setData((d) => ({ ...d, account }))}
              />

              <section className="mk-panel">
                <h2 className="mk-panel__title">다음 정산에 들어갈 금액</h2>
                <dl className="mk-dl">
                  <div>
                    <dt>배송 완료·구매 확정 주문</dt>
                    <dd>{data.upcoming.orders}건</dd>
                  </div>
                  <div>
                    <dt>판매 금액 (상품+배송비)</dt>
                    <dd>{formatPrice(data.upcoming.sales)}</dd>
                  </div>
                  {data.upcoming.refunds > 0 && (
                    <div>
                      <dt>환불</dt>
                      <dd>−{formatPrice(data.upcoming.refunds)}</dd>
                    </div>
                  )}
                  <div>
                    <dt>수수료 ({data.commissionRate}%)</dt>
                    <dd>−{formatPrice(net - estimate)}</dd>
                  </div>
                  <div className="mk-summary__total">
                    <dt>받을 금액 (예상)</dt>
                    <dd>{formatPrice(estimate)}</dd>
                  </div>
                </dl>
                <p className="mk-shop__hint">지급 예정일: 정산 기간 끝 + 7일</p>
              </section>

              <section className="mk-panel">
                <h1 className="mk-panel__title">정산 내역</h1>
                {data.settlements.length === 0 ? (
                  <p className="mk-empty">아직 만들어진 정산이 없어요.</p>
                ) : (
                  <ul className="mk-inquiries">
                    {data.settlements.map((s) => (
                      <li key={s.id} className="mk-panel mk-inquiries__item">
                        <div className="mk-inquiries__row" style={{ cursor: 'default' }}>
                          <span className={`mk-inquiries__status ${s.status === 'paid' ? 'is-done' : ''}`}>{STATUS[s.status] ?? s.status}</span>
                          <span className="mk-inquiries__title">
                            <strong>
                              {s.period} · {formatPrice(s.payout)}
                            </strong>
                            <small>
                              주문 {s.itemCount}건 · 판매 {formatPrice(s.sales)}
                              {s.refunds > 0 && ` · 환불 −${formatPrice(s.refunds)}`} · 수수료 {s.commissionRate}% −{formatPrice(s.commission)}
                              {' · '}
                              {s.status === 'paid' ? `지급 ${s.paidAt}` : `지급 예정 ${s.payoutDate ?? '-'}`}
                            </small>
                            {s.status === 'held' && s.holdReason && <small>보류 사유: {s.holdReason}</small>}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <SettlementExport />
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function AccountPanel({ account, onSaved }) {
  const [editing, setEditing] = useState(!account.registered)
  const [form, setForm] = useState({ bank: account.bank, holder: account.holder, account: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })

  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/seller/settlements', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? '저장하지 못했어요.')
      onSaved(data.account)
      setForm((f) => ({ ...f, account: '' }))
      setEditing(false)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mk-panel">
      <h2 className="mk-panel__title">정산 받을 계좌</h2>
      {!editing ? (
        <div className="mk-reviews__actions" style={{ justifyContent: 'space-between' }}>
          <span>
            {account.bank} {account.masked} ({account.holder})
          </span>
          <button type="button" className="mk-btn mk-btn--outline" onClick={() => setEditing(true)}>
            계좌 바꾸기
          </button>
        </div>
      ) : (
        <form onSubmit={save}>
          {!account.registered && (
            <p className="mk-shop__hint">계좌가 없으면 정산을 받을 수 없어요. 사업자 명의 계좌를 적어 주세요.</p>
          )}
          <div className="mk-field__pair">
            <div className="mk-field">
              <label htmlFor="st-bank">은행</label>
              <input id="st-bank" value={form.bank} onChange={set('bank')} placeholder="예: 농협은행" maxLength={30} />
            </div>
            <div className="mk-field">
              <label htmlFor="st-holder">예금주</label>
              <input id="st-holder" value={form.holder} onChange={set('holder')} maxLength={30} />
            </div>
          </div>
          <div className="mk-field">
            <label htmlFor="st-account">계좌번호</label>
            <input
              id="st-account"
              inputMode="numeric"
              value={form.account}
              onChange={set('account')}
              placeholder={account.registered ? `지금: ${account.masked}` : '숫자와 - 만'}
              maxLength={40}
            />
          </div>
          {error && (
            <p className="mk-field__error" role="alert">
              {error}
            </p>
          )}
          <div className="mk-reviews__actions">
            {account.registered && (
              <button type="button" className="mk-btn mk-btn--outline" onClick={() => setEditing(false)}>
                그만두기
              </button>
            )}
            <button type="submit" className="mk-btn mk-btn--green" disabled={busy}>
              {busy ? <Spinner size={16} label="저장 중" /> : '계좌 저장'}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
