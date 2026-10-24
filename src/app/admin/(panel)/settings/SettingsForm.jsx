'use client'

import { useState } from 'react'
import { Flash, MockNotice, PageHead } from '../_ui/ui.jsx'

const SAVED = '저장했습니다 (목데이터)'

// 숫자 입력은 문자열로 들고 있다가 검사합니다. (입력 중 빈칸·소수점을 허용하려고)
const toStrings = (obj) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, String(v)]))

function numberError(value, { max, integer = true } = {}) {
  if (String(value).trim() === '') return '값을 입력하세요.'
  const n = Number(value)
  if (!Number.isFinite(n)) return '숫자만 입력하세요.'
  if (n < 0) return '0 이상이어야 합니다.'
  if (integer && !Number.isInteger(n)) return '정수로 입력하세요.'
  if (max != null && n > max) return `${max} 이하여야 합니다.`
  return ''
}

// 섹션 하나의 저장 상태: 마지막으로 저장한 값과 지금 입력 중인 값을 따로 들고 비교합니다.
function useSection(initial) {
  const [saved, setSaved] = useState(initial)
  const [draft, setDraftRaw] = useState(initial)
  const [flash, setFlash] = useState('')
  const setDraft = (next) => {
    setDraftRaw(next)
    setFlash('')
  }
  return {
    draft,
    setDraft,
    flash,
    dirty: JSON.stringify(saved) !== JSON.stringify(draft),
    save: () => {
      setSaved(draft)
      setFlash(SAVED)
    },
    reset: () => setDraftRaw(saved),
  }
}

function Section({ title, desc, section, error, children }) {
  return (
    <section className="admin-panel">
      <h2>{title}</h2>
      {desc && <p className="settings-desc">{desc}</p>}
      {children}
      <div className="settings-foot">
        <Flash message={section.flash} />
        {section.dirty && error && <span className="settings-error">{error}</span>}
        {section.dirty && (
          <button type="button" className="admin-btn" onClick={section.reset}>
            되돌리기
          </button>
        )}
        <button
          type="button"
          className="admin-btn admin-btn--primary"
          disabled={!section.dirty || Boolean(error)}
          onClick={section.save}
        >
          저장
        </button>
      </div>
    </section>
  )
}

function NumberField({ label, unit, value, onChange, error, hint, step }) {
  return (
    <label className="admin-field">
      <span>
        {label} ({unit})
      </span>
      <input
        type="number"
        inputMode="decimal"
        min="0"
        step={step}
        className="admin-input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={Boolean(error)}
      />
      {error ? <small className="settings-error">{error}</small> : hint && <small>{hint}</small>}
    </label>
  )
}

// 숫자 필드 묶음 섹션의 검사 결과: { 필드: 오류 문구 }
const errorsOf = (draft, rules) => Object.fromEntries(Object.entries(rules).map(([k, r]) => [k, numberError(draft[k], r)]))
const firstError = (errors) => Object.values(errors).find(Boolean) ?? ''

export default function SettingsForm({ initial, topics }) {
  const shipping = useSection(toStrings(initial.shipping))
  const schedule = useSection(toStrings(initial.schedule))
  const commission = useSection({ rate: String(initial.commissionRate) })
  const business = useSection(initial.business)
  const recipients = useSection(initial.recipients)

  const shippingErrors = errorsOf(shipping.draft, { baseFee: {}, freeOver: {}, remoteExtra: {} })
  const scheduleErrors = errorsOf(schedule.draft, {
    autoConfirmDays: { max: 60 },
    sellerReplyAlertHours: { max: 720 },
    unshippedAlertDays: { max: 60 },
  })
  const rateError = numberError(commission.draft.rate, { max: 100, integer: false })

  const setField = (section, key) => (value) => section.setDraft({ ...section.draft, [key]: value })

  return (
    <>
      <PageHead title="설정" desc="배송비·기준일·수수료율·사업자 정보·알림 수신자를 관리합니다." />
      <MockNotice />

      <Section
        title="배송비"
        desc="판매자가 따로 정하지 않은 상품에 적용되는 기본 배송비입니다."
        section={shipping}
        error={firstError(shippingErrors)}
      >
        <div className="admin-form-grid">
          <NumberField
            label="기본 배송비"
            unit="원"
            value={shipping.draft.baseFee}
            onChange={setField(shipping, 'baseFee')}
            error={shippingErrors.baseFee}
          />
          <NumberField
            label="무료배송 기준 금액"
            unit="원"
            value={shipping.draft.freeOver}
            onChange={setField(shipping, 'freeOver')}
            error={shippingErrors.freeOver}
            hint="이 금액 이상 사면 기본 배송비가 붙지 않습니다."
          />
          <NumberField
            label="제주·도서산간 추가"
            unit="원"
            value={shipping.draft.remoteExtra}
            onChange={setField(shipping, 'remoteExtra')}
            error={shippingErrors.remoteExtra}
            hint="무료배송이어도 추가로 받습니다."
          />
        </div>
      </Section>

      <Section
        title="기준일"
        desc="자동 처리와 대시보드 알림이 이 기준으로 움직입니다."
        section={schedule}
        error={firstError(scheduleErrors)}
      >
        <div className="admin-form-grid">
          <NumberField
            label="자동 구매확정"
            unit="일"
            value={schedule.draft.autoConfirmDays}
            onChange={setField(schedule, 'autoConfirmDays')}
            error={scheduleErrors.autoConfirmDays}
            hint="배송 완료 후 이 기간이 지나면 구매확정되고 정산 대상이 됩니다."
          />
          <NumberField
            label="판매자 미답변 알림"
            unit="시간"
            value={schedule.draft.sellerReplyAlertHours}
            onChange={setField(schedule, 'sellerReplyAlertHours')}
            error={scheduleErrors.sellerReplyAlertHours}
            hint="고객 문의에 이 시간 넘게 답이 없으면 처리할 일에 올라옵니다."
          />
          <NumberField
            label="미발송 알림"
            unit="일"
            value={schedule.draft.unshippedAlertDays}
            onChange={setField(schedule, 'unshippedAlertDays')}
            error={scheduleErrors.unshippedAlertDays}
            hint="결제 후 이 기간 넘게 발송하지 않은 주문을 알려줍니다."
          />
        </div>
      </Section>

      <Section
        title="판매 수수료율"
        desc="정산할 때 판매 금액(환불 제외)에서 떼는 비율입니다. 바꾸면 다음 정산부터 적용됩니다."
        section={commission}
        error={rateError}
      >
        <div className="admin-form-grid settings-narrow">
          <NumberField
            label="수수료율"
            unit="%"
            step="0.1"
            value={commission.draft.rate}
            onChange={(rate) => commission.setDraft({ rate })}
            error={rateError}
            hint="0~100 사이, 소수점 가능"
          />
        </div>
      </Section>

      <BusinessSection section={business} />

      <RecipientsSection section={recipients} topics={topics} />
    </>
  )
}

const BUSINESS_FIELDS = [
  ['name', '상호'],
  ['ceo', '대표자'],
  ['address', '주소'],
  ['phone', '전화'],
  ['email', '이메일'],
  ['bizNumber', '사업자등록번호'],
  ['mailOrderNumber', '통신판매업 신고번호'],
]

function BusinessSection({ section }) {
  const { draft } = section
  const empty = BUSINESS_FIELDS.find(([key]) => !draft[key].trim())
  const error = empty
    ? `${empty[1]}을(를) 입력하세요.`
    : !/^\S+@\S+\.\S+$/.test(draft.email.trim())
      ? '이메일 형식을 확인하세요.'
      : ''

  return (
    <Section title="사업자 정보" desc="쇼핑몰 하단(푸터)에 표시됩니다." section={section} error={error}>
      <div className="admin-form-grid">
        {BUSINESS_FIELDS.map(([key, label]) => (
          <label key={key} className="admin-field">
            <span>{label}</span>
            <input
              className="admin-input"
              type={key === 'email' ? 'email' : 'text'}
              value={draft[key]}
              onChange={(e) => section.setDraft({ ...draft, [key]: e.target.value })}
            />
          </label>
        ))}
      </div>
      <h3 className="settings-subhead">푸터 미리보기</h3>
      <p className="admin-quote">
        {draft.name} | 대표 {draft.ceo} | {draft.address}
        {'\n'}전화 {draft.phone} | {draft.email}
        {'\n'}사업자등록번호 {draft.bizNumber} | 통신판매업 신고 {draft.mailOrderNumber}
      </p>
    </Section>
  )
}

const CHANNELS = [
  ['email', '이메일'],
  ['alimtalk', '알림톡'],
]

function RecipientsSection({ section, topics }) {
  const list = section.draft
  const update = (id, patch) => section.setDraft(list.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  const toggle = (arr, value, on) => (on ? [...arr, value] : arr.filter((v) => v !== value))
  const topicLabel = (r) =>
    r.topics.includes('all')
      ? '전체'
      : r.topics.map((t) => topics.find((x) => x.key === t)?.label ?? t).join(', ') || '선택 안 함'

  const error =
    list.length === 0
      ? '수신자를 한 명 이상 두세요.'
      : list.some((r) => !r.name.trim())
        ? '이름을 입력하세요.'
        : list.some((r) => !/^\S+@\S+\.\S+$/.test(r.email.trim()))
          ? '이메일 형식을 확인하세요.'
          : list.some((r) => r.channels.includes('alimtalk') && !r.phone.trim())
            ? '알림톡을 받으려면 연락처를 입력하세요.'
            : list.some((r) => r.channels.length === 0)
              ? '받을 채널을 하나 이상 고르세요.'
              : list.some((r) => r.topics.length === 0)
                ? '받을 알림을 하나 이상 고르세요.'
                : ''

  return (
    <Section
      title="알림 수신자"
      desc="처리할 일이 생기면 이 사람들에게 이메일·알림톡으로 알립니다."
      section={section}
      error={error}
    >
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>이름</th>
              <th>이메일</th>
              <th>연락처</th>
              <th>채널</th>
              <th>받는 알림</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.id}>
                <td>
                  <input
                    className="admin-input settings-cell-input"
                    value={r.name}
                    onChange={(e) => update(r.id, { name: e.target.value })}
                    aria-label="이름"
                  />
                </td>
                <td>
                  <input
                    className="admin-input settings-cell-input settings-cell-input--wide"
                    type="email"
                    value={r.email}
                    onChange={(e) => update(r.id, { email: e.target.value })}
                    aria-label="이메일"
                  />
                </td>
                <td>
                  <input
                    className="admin-input settings-cell-input"
                    type="tel"
                    value={r.phone}
                    onChange={(e) => update(r.id, { phone: e.target.value })}
                    aria-label="연락처"
                  />
                </td>
                <td>
                  {CHANNELS.map(([value, label]) => (
                    <label key={value} className="settings-check">
                      <input
                        type="checkbox"
                        checked={r.channels.includes(value)}
                        onChange={(e) => update(r.id, { channels: toggle(r.channels, value, e.target.checked) })}
                      />
                      {label}
                    </label>
                  ))}
                </td>
                <td>
                  <details className="settings-topics">
                    <summary>{topicLabel(r)}</summary>
                    <label className="settings-check">
                      <input
                        type="checkbox"
                        checked={r.topics.includes('all')}
                        onChange={(e) => update(r.id, { topics: e.target.checked ? ['all'] : [] })}
                      />
                      전체
                    </label>
                    {!r.topics.includes('all') &&
                      topics.map((t) => (
                        <label key={t.key} className="settings-check">
                          <input
                            type="checkbox"
                            checked={r.topics.includes(t.key)}
                            onChange={(e) => update(r.id, { topics: toggle(r.topics, t.key, e.target.checked) })}
                          />
                          {t.label}
                        </label>
                      ))}
                  </details>
                </td>
                <td className="admin-table__actions">
                  <button
                    type="button"
                    className="admin-btn admin-btn--danger"
                    onClick={() => section.setDraft(list.filter((x) => x.id !== r.id))}
                  >
                    삭제
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="settings-foot settings-foot--start">
        <button
          type="button"
          className="admin-btn"
          onClick={() =>
            section.setDraft([
              ...list,
              { id: `rc${Date.now().toString(36)}`, name: '', email: '', phone: '', channels: ['email'], topics: ['all'] },
            ])
          }
        >
          + 수신자 추가
        </button>
      </div>
    </Section>
  )
}
