'use client'

import { useState } from 'react'
import Link from 'next/link'
import { INHERITED_FIELDS } from '@/data/sellerProfile.js'

// 상품마다 바뀌지 않는 정보를 한 번만 적는 화면입니다.
// 여기 적어두면 상품을 올릴 때마다 같은 내용을 다시 쓰지 않아도 됩니다.

const FIELDS = [
  { key: 'shopName',    label: '상호',            required: true,  placeholder: '예) 성환 배 농가' },
  { key: 'ceo',         label: '대표자',           required: true,  placeholder: '예) 배윤주' },
  { key: 'bizNumber',   label: '사업자등록번호',     required: true,  placeholder: '예) 235-87-03341' },
  { key: 'mailOrderNumber', label: '통신판매업신고번호', required: false, placeholder: '예) 2025-충남천안-2000' },
  { key: 'address',     label: '사업장 소재지',      required: true,  placeholder: '예) 충남 천안시 서북구 동서대로 163' },
  { key: 'contactPhone', label: '소비자상담 전화',    required: true,  placeholder: '예) 041-544-2566' },
  { key: 'contactEmail', label: '이메일',           required: false, placeholder: '예) olive7083@naver.com' },
]

export default function SellerSettings({ initial, farmer }) {
  const [form, setForm] = useState(initial)
  const [tried, setTried] = useState(false)
  const [saved, setSaved] = useState(false)

  const set = (key) => (e) => {
    setForm({ ...form, [key]: e.target.value })
    setSaved(false)
  }

  const missing = FIELDS.filter((f) => f.required && !String(form[f.key] ?? '').trim())

  const submit = (e) => {
    e.preventDefault()
    setTried(true)
    if (missing.length) return
    setSaved(true)
  }

  return (
    <div className="mk mk-studio">
      <div className="mk-studio__bar">
        <div className="mk-wrap">
          <strong>윤주(주)농업회사법인 · 생산자 센터</strong>
          <span>
            <Link href="/seller">← 상품 올리기로</Link>
          </span>
        </div>
      </div>

      <div className="mk-wrap mk-studio__layout">
        <div className="mk-studio__main">
          <p className="mk-mock">
            미리보기 화면입니다. 아직 서버에 저장되지 않아 새로고침하면 처음 상태로 돌아가요.
          </p>

          {saved && (
            <div className="mk-done" role="status">
              <span className="mk-done__check" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m5 12 5 5L20 7" />
                </svg>
              </span>
              <div className="mk-done__text">
                <strong>저장했어요</strong>
                <p>이제 상품을 올릴 때 이 정보가 자동으로 채워져요.</p>
              </div>
              <button type="button" className="mk-btn mk-btn--outline" onClick={() => setSaved(false)}>
                닫기
              </button>
            </div>
          )}

          <form className="mk-panel mk-form" onSubmit={submit} noValidate>
            <div>
              <h1>판매자 정보</h1>
              <p className="mk-form__hint">
                상품마다 바뀌지 않는 정보예요. 여기 한 번만 적어두면
                상품 올릴 때마다 다시 쓰지 않아도 돼요.
              </p>
            </div>

            {FIELDS.map((f) => {
              const error = tried && f.required && !String(form[f.key] ?? '').trim()
              return (
                <div className="mk-field" key={f.key}>
                  <label htmlFor={`sp-${f.key}`}>
                    {f.label} {f.required && <span className="mk-req">*</span>}
                  </label>
                  <input
                    id={`sp-${f.key}`}
                    value={form[f.key] ?? ''}
                    onChange={set(f.key)}
                    placeholder={f.placeholder}
                    aria-invalid={error}
                  />
                  {error && <span className="mk-field__error">{f.label}을(를) 적어 주세요.</span>}
                </div>
              )
            })}

            <div className="mk-legal">
              <p className="mk-field__hint">
                이 정보가 상품 등록 폼의 아래 항목으로 자동으로 들어갑니다.
              </p>
              <dl className="mk-dl">
                {INHERITED_FIELDS.map((f) => (
                  <div key={f.key}>
                    <dt>{f.label}</dt>
                    <dd>{f.value(form, farmer) || <em>아직 비어 있어요</em>}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <button type="submit" className="mk-btn mk-btn--green mk-submit">
              저장하기
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
