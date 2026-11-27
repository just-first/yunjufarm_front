'use client'

import SellTerms from './SellTerms.jsx'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/components/auth.js'
import { isTestBizNumber } from '@/lib/biz/businessNumber.js'

// 입점 신청서. 제출하면 POST /api/seller/apply가 국세청 진위확인 후 seller_profiles에 '승인 대기'로 남깁니다.
// 사업자번호를 넣고 '불러오기'를 누르면 통신판매업 신고 정보로 빈칸을 채웁니다(/api/biz/lookup).

const FIELDS = [
  { key: 'bizNumber', label: '사업자등록번호', required: true, placeholder: '예) 235-87-03341' },
  { key: 'bizOpenDate', label: '개업일자', required: true, placeholder: '예) 2021-03-05', hint: '사업자등록증에 있어요. 국세청 확인에 써요.' },
  { key: 'ceo', label: '대표자', required: true, placeholder: '예) 배윤주' },
  { key: 'shopName', label: '상호', required: true, placeholder: '예) 성환 배 농가' },
  { key: 'mailOrderNumber', label: '통신판매업신고번호', required: false, placeholder: '예) 2025-충남천안-2000' },
  { key: 'address', label: '사업장 소재지', required: true, placeholder: '예) 충남 천안시 서북구 동서대로 163' },
  { key: 'contactPhone', label: '소비자상담 전화', required: true, placeholder: '예) 041-544-2566' },
  { key: 'contactEmail', label: '이메일', required: false, placeholder: '예) farm@example.com' },
]
const EMPTY = Object.fromEntries(FIELDS.map((f) => [f.key, '']))

const date = (iso) => (iso ? new Date(iso).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul' }) : '')

export default function SellerApplyForm({ loggedIn, initial, terms }) {
  const router = useRouter()
  const { user, openModal } = useAuth()
  const [application, setApplication] = useState(initial)
  const [form, setForm] = useState(() => ({ ...EMPTY, ...initial?.form }))
  const [tried, setTried] = useState(false)
  const [sending, setSending] = useState(false)
  const [looking, setLooking] = useState(false)
  // 사업자 정보 불러오기 결과. 사업자번호 칸 바로 아래에 보여 줍니다. (번호를 고치면 지웁니다)
  const [check, setCheck] = useState(null)
  const [error, setError] = useState('')

  // 이 화면에서 로그인하면 서버에서 신청서를 다시 읽습니다.
  useEffect(() => {
    if (!loggedIn && user) router.refresh()
  }, [loggedIn, user, router])

  const set = (key) => (e) => {
    setForm({ ...form, [key]: e.target.value })
    if (key === 'bizNumber') setCheck(null)
  }
  const missing = FIELDS.filter((f) => f.required && !form[f.key].trim())

  const lookup = async () => {
    setLooking(true)
    setCheck(null)
    try {
      const res = await fetch('/api/biz/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bizNumber: form.bizNumber }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? '사업자 정보를 불러오지 못했어요.')
      const m = data.mailOrder ?? {}
      // 이미 적은 칸은 덮어쓰지 않습니다.
      const fill = { bizNumber: data.bizNumber, shopName: m.shopName, ceo: m.ceoName, mailOrderNumber: m.mailOrderNumber, address: m.address, contactPhone: m.phone, contactEmail: m.email }
      const filled = FIELDS.filter((f) => f.key !== 'bizNumber' && !form[f.key].trim() && fill[f.key]).map((f) => f.label)
      setForm((f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim() ? v : (fill[k] ?? v)])))
      setCheck({ status: data.status, mailOrder: data.mailOrder, filled, warnings: data.warnings ?? [] })
    } catch (err) {
      setCheck({ error: err.message })
    } finally {
      setLooking(false)
    }
  }

  const submit = async (e) => {
    e.preventDefault()
    setTried(true)
    setError('')
    if (missing.length) return
    setSending(true)
    try {
      const res = await fetch('/api/seller/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? '신청하지 못했어요. 잠시 후 다시 눌러 주세요.')
      setApplication(data.application)
    } catch (err) {
      setError(err.message)
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="mk mk-studio">
      <div className="mk-wrap mk-studio__layout">
        <div className="mk-studio__main">
          {body()}
          {terms && <SellTerms {...terms} />}
        </div>
      </div>
    </div>
  )

  function body() {
    if (!loggedIn) {
      return (
        <section className="mk-panel mk-form">
          <h1>입점 신청</h1>
          <p className="mk-form__hint">윤주 로컬마켓 회원이면 누구나 생산자로 입점을 신청할 수 있어요. 먼저 로그인해 주세요.</p>
          <button type="button" className="mk-btn mk-btn--green mk-submit" onClick={() => openModal()}>
            로그인하기
          </button>
        </section>
      )
    }
    if (application?.status === 'pending') {
      return (
        <section className="mk-panel mk-form" role="status">
          <h1>입점 신청을 접수했어요</h1>
          <p className="mk-form__hint">
            {date(application.appliedAt)}에 접수했어요. 관리자가 확인한 뒤 승인되면 판매자 센터가 열려요.
          </p>
          <Link href="/" className="mk-btn mk-btn--outline">
            쇼핑 계속하기
          </Link>
        </section>
      )
    }
    if (application?.status === 'suspended') {
      return (
        <section className="mk-panel mk-form" role="status">
          <h1>판매가 정지된 계정이에요</h1>
          {application.reason && <p className="mk-form__hint">사유: {application.reason}</p>}
          <p className="mk-form__hint">정지 해제는 고객센터로 문의해 주세요.</p>
          <Link href="/support" className="mk-btn mk-btn--outline">
            고객센터로
          </Link>
        </section>
      )
    }

    return (
      <form className="mk-panel mk-form" onSubmit={submit} noValidate>
        <div>
          <h1>입점 신청</h1>
          <p className="mk-form__hint">사업자 정보를 적어 주세요. 국세청 확인 후 관리자가 승인하면 바로 상품을 올릴 수 있어요.</p>
        </div>

        {application?.status === 'rejected' && (
          <p className="mk-field__error" role="alert">
            지난 신청이 반려됐어요{application.reason ? ` — ${application.reason}` : ''}. 고쳐서 다시 신청해 주세요.
          </p>
        )}

        {FIELDS.map((f) => {
          const fieldError = tried && f.required && !form[f.key].trim()
          return (
            <div className="mk-field" key={f.key}>
              <label htmlFor={`sa-${f.key}`}>
                {f.label} {f.required && <span className="mk-req">*</span>}
              </label>
              <input id={`sa-${f.key}`} value={form[f.key]} onChange={set(f.key)} placeholder={f.placeholder} aria-invalid={fieldError} />
              {f.key === 'bizNumber' && (
                <button type="button" className="mk-btn mk-btn--outline" onClick={lookup} disabled={looking || !form.bizNumber.trim()}>
                  {looking ? '불러오는 중…' : '사업자 정보 불러오기'}
                </button>
              )}
              {f.key === 'bizNumber' && check && <BizCheck check={check} test={isTestBizNumber(form.bizNumber)} />}
              {f.hint && <span className="mk-field__hint">{f.hint}</span>}
              {fieldError && <span className="mk-field__error">{f.label}을(를) 적어 주세요.</span>}
            </div>
          )
        })}

        {error && (
          <p className="mk-field__error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="mk-btn mk-btn--green mk-submit" disabled={sending}>
          {sending ? '확인하는 중…' : '입점 신청하기'}
        </button>
      </form>
    )
  }
}

// 사업자 정보 불러오기 결과: 국세청 상태, 통신판매업 신고, 자동으로 채운 칸을 사업자번호 칸 바로 아래에 보여 줍니다.
// 신고가 없는 사업자(면제·비영리 등)는 채울 정보가 없으니 '직접 적어 주세요'를 분명히 알립니다.
function BizCheck({ check, test }) {
  if (check.error) {
    return (
      <div className="mk-bizcheck is-bad" role="alert">
        <p>{check.error}</p>
      </div>
    )
  }
  const { status, mailOrder, filled, warnings } = check
  const bad = status && !status.active
  return (
    <div className={`mk-bizcheck ${bad ? 'is-bad' : ''}`} role="status">
      {!test && (
        <dl>
          <div>
            <dt>국세청</dt>
            <dd>
              {status
                ? status.active
                  ? `✓ ${status.state}${status.taxType ? ` · ${status.taxType}` : ''}`
                  : status.registered
                    ? `✕ ${status.state}`
                    : '✕ 등록되지 않은 번호'
                : '지금은 확인하지 못했어요. 신청할 때 다시 확인해요.'}
            </dd>
          </div>
          {status?.registered !== false && (
            <div>
              <dt>통신판매업 신고</dt>
              <dd>
                {mailOrder
                  ? `✓ ${mailOrder.mailOrderNumber ?? '신고 있음'}${mailOrder.state ? ` · ${mailOrder.state}` : ''}`
                  : '신고 정보 없음'}
              </dd>
            </div>
          )}
        </dl>
      )}
      {filled.length > 0 && <p className="mk-bizcheck__filled">자동으로 채운 칸: {filled.join(', ')}. 나머지 칸은 직접 적어 주세요.</p>}
      {warnings.map((w) => (
        <p key={w} className="mk-bizcheck__warn">
          {w}
        </p>
      ))}
    </div>
  )
}
