'use client'

import { useState } from 'react'
import { Flash, PageHead } from '../_ui/ui.jsx'
import { Spinner } from '@/components/Progress.jsx'
import MfaSection from './MfaSection.jsx'

// 섹션마다 따로 저장합니다. (PATCH /api/admin/settings → site_settings)
// 사업자 정보·기본 배송비는 저장하면 쇼핑몰 푸터·장바구니에 바로 반영됩니다.
const SAVED = '저장했습니다'

async function saveSection(section, values) {
  const res = await fetch('/api/admin/settings', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ section, values }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? `저장하지 못했습니다. (${res.status})`)
  return data.settings
}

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
// name: 서버 섹션 이름, toValues: 화면 값 → 보낼 값, fromSettings: 저장 후 받은 전체 설정 → 이 섹션 화면 값
function useSection(initial, { name, toValues = (d) => d, fromSettings }) {
  const [saved, setSaved] = useState(initial)
  const [draft, setDraftRaw] = useState(initial)
  const [flash, setFlash] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const setDraft = (next) => {
    setDraftRaw(next)
    setFlash('')
    setSaveError('')
  }
  return {
    draft,
    setDraft,
    flash,
    saving,
    saveError,
    dirty: JSON.stringify(saved) !== JSON.stringify(draft),
    save: async () => {
      setSaving(true)
      setSaveError('')
      try {
        const settings = await saveSection(name, toValues(draft))
        const next = fromSettings(settings)
        setSaved(next)
        setDraftRaw(next)
        setFlash(SAVED)
      } catch (err) {
        setSaveError(err.message)
      } finally {
        setSaving(false)
      }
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
        {section.saveError && (
          <span className="settings-error" role="alert">
            {section.saveError}
          </span>
        )}
        {section.dirty && (
          <button type="button" className="admin-btn" onClick={section.reset}>
            되돌리기
          </button>
        )}
        <button
          type="button"
          className="admin-btn admin-btn--primary"
          disabled={!section.dirty || Boolean(error) || section.saving}
          onClick={section.save}
        >
          {section.saving ? <Spinner size={16} label="저장 중" /> : '저장'}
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

export default function SettingsForm({ initial, topics, alimtalk }) {
  const shipping = useSection(toStrings(initial.shipping), { name: 'shipping', fromSettings: (s) => toStrings(s.shipping) })
  const schedule = useSection(toStrings(initial.schedule), { name: 'schedule', fromSettings: (s) => toStrings(s.schedule) })
  const commission = useSection(
    { rate: String(initial.commissionRate) },
    { name: 'commission', fromSettings: (s) => ({ rate: String(s.commissionRate) }) },
  )
  const business = useSection(initial.business, { name: 'business', fromSettings: (s) => s.business })
  const recipients = useSection(initial.recipients, { name: 'recipients', fromSettings: (s) => s.recipients })
  const alimtalkOff = useSection(initial.alimtalk?.off ?? [], { name: 'alimtalk', toValues: (off) => ({ off }), fromSettings: (s) => s.alimtalk?.off ?? [] })
  const reviewPoints = useSection(pointsView(initial.reviewPoints), { name: 'reviewPoints', fromSettings: (s) => pointsView(s.reviewPoints) })

  const shippingErrors = errorsOf(shipping.draft, { baseFee: {}, freeOver: {}, cutoffHour: { max: 23 } })
  const scheduleErrors = errorsOf(schedule.draft, {
    autoConfirmDays: { max: 60 },
    unansweredAlertDays: { max: 30 },
    unshippedAlertDays: { max: 60 },
    reviewRequestDays: { max: 60 },
    pendingOrderExpireMin: { max: 1440 },
  })
  const rateError = numberError(commission.draft.rate, { max: 100, integer: false })

  const setField = (section, key) => (value) => section.setDraft({ ...section.draft, [key]: value })

  return (
    <>
      <PageHead title="설정" desc="배송비·기준일·수수료율·후기 적립금·사업자 정보·알림 수신자·알림톡을 관리합니다." />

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
            label="당일 발송 마감"
            unit="시"
            value={shipping.draft.cutoffHour}
            onChange={setField(shipping, 'cutoffHour')}
            error={shippingErrors.cutoffHour}
            hint="이 시각 전 주문은 당일 발송으로 안내합니다. 제주·도서산간 추가 배송비는 판매자마다 정합니다."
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
            unit="일"
            value={schedule.draft.unansweredAlertDays}
            onChange={setField(schedule, 'unansweredAlertDays')}
            error={scheduleErrors.unansweredAlertDays}
            hint="고객 문의에 이 기간 넘게 답이 없으면 처리할 일에 올라옵니다."
          />
          <NumberField
            label="미발송 알림"
            unit="일"
            value={schedule.draft.unshippedAlertDays}
            onChange={setField(schedule, 'unshippedAlertDays')}
            error={scheduleErrors.unshippedAlertDays}
            hint="결제 후 이 기간 넘게 발송하지 않은 주문을 알려줍니다."
          />
          <NumberField
            label="구매 후기 요청"
            unit="일"
            value={schedule.draft.reviewRequestDays}
            onChange={setField(schedule, 'reviewRequestDays')}
            error={scheduleErrors.reviewRequestDays}
            hint="배송 완료 후 이 기간이 지나면 구매 후기 작성을 안내합니다."
          />
          <NumberField
            label="결제 대기 주문 자동 취소"
            unit="분"
            value={schedule.draft.pendingOrderExpireMin}
            onChange={setField(schedule, 'pendingOrderExpireMin')}
            error={scheduleErrors.pendingOrderExpireMin}
            hint="결제를 끝내지 않은 주문은 이 시간이 지나면 취소하고 재고를 돌려놓습니다."
          />
        </div>
      </Section>

      <Section
        title="판매 수수료율"
        desc="새로 승인하는 판매자에게 적용하는 기본 수수료율입니다. 판매자별 수수료율은 판매자 관리에서 바꿉니다."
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

      <ReviewPointsSection section={reviewPoints} />

      <BusinessSection section={business} />

      <RecipientsSection section={recipients} topics={topics} />

      {alimtalk && <AlimtalkSection section={alimtalkOff} status={alimtalk} />}

      <MfaSection />
    </>
  )
}

// 구매 후기 적립금: 켜기 + 사진·글 후기 금액 (저장하면 바로 적용, 이미 준 적립금은 그대로)
const pointsView = (p) => ({ on: p?.on ?? true, photo: String(p?.photo ?? 500), text: String(p?.text ?? 100) })

function ReviewPointsSection({ section }) {
  const { draft } = section
  const errors = draft.on ? errorsOf(draft, { photo: { max: 100000 }, text: { max: 100000 } }) : {}
  const set = (key) => (value) => section.setDraft({ ...draft, [key]: value })
  return (
    <Section
      title="구매 후기 적립금"
      desc="손님이 구매 후기를 쓰면 적립금을 줍니다. 글 후기에 나중에 사진을 붙이면 차액을 더 줍니다. 바꾼 값은 이후 후기부터 적용됩니다."
      section={section}
      error={firstError(errors)}
    >
      <label className="settings-check settings-switch">
        <input type="checkbox" checked={draft.on} onChange={(e) => set('on')(e.target.checked)} />
        <span>후기 적립금 주기</span>
      </label>
      {draft.on ? (
        <div className="admin-form-grid settings-narrow">
          <NumberField label="사진 후기" unit="원" value={draft.photo} onChange={set('photo')} error={errors.photo} hint="사진을 한 장 이상 붙인 후기" />
          <NumberField label="글 후기" unit="원" value={draft.text} onChange={set('text')} error={errors.text} hint="0원이면 글 후기에는 주지 않습니다." />
        </div>
      ) : (
        <p className="settings-note">꺼 두면 새 후기에 적립금을 주지 않고, 후기 쓰는 화면의 적립 안내도 숨깁니다. 이미 받은 적립금은 그대로예요.</p>
      )}
    </Section>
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

// 알림톡: 종류별 켜기·끄기 + 보낼 문구 미리보기. 실제 발송은 키·채널·템플릿 ID가 있어야 합니다. (docs/alimtalk.md)
function AlimtalkSection({ section, status }) {
  const off = section.draft
  const [open, setOpen] = useState(status.templates[0]?.key)
  const toggle = (key, on) => section.setDraft(on ? off.filter((k) => k !== key) : [...off, key])
  const shown = status.templates.find((t) => t.key === open)
  const [copied, setCopied] = useState(null)
  async function copy(t) {
    try {
      await navigator.clipboard.writeText(t.text)
      setCopied(t.key)
    } catch {
      setCopied(null)
    }
  }
  return (
    <Section
      title="알림톡"
      desc={
        status.dryRun
          ? '시험 모드입니다(ALIMTALK_DRY_RUN). 실제로 보내지 않고, 보냈다면 나갔을 문구를 서버 로그에 남깁니다.'
          : status.connected
          ? '카카오 알림톡이 연결되어 있습니다. 켠 알림 중 템플릿 ID가 있는 것만 나갑니다.'
          : '아직 연결 전입니다. 솔라피 키·발신번호·카카오 채널 ID를 넣으면 켠 알림이 바로 나갑니다. (docs/alimtalk.md)'
      }
      section={section}
    >
      {!status.connected && status.missing?.length > 0 && (
        <div className="settings-alimtalk__setup">
          <p>
            <strong>연결하려면 서버 환경변수(Railway Variables)에 아래 값을 넣고 다시 배포하세요.</strong> 그다음 템플릿별 ID를 넣으면
            그 알림부터 나갑니다.
          </p>
          <ul>
            {status.missing.map((k) => (
              <li key={k.env}>
                <code>{k.env}</code> {k.where}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="settings-alimtalk">
        <ul className="settings-alimtalk__list">
          {status.templates.map((t) => {
            const on = !off.includes(t.key)
            return (
              <li key={t.key} className={open === t.key ? 'is-open' : undefined}>
                <label className="settings-check">
                  <input type="checkbox" checked={on} onChange={(e) => toggle(t.key, e.target.checked)} />
                  <span>
                    <small>{t.audience}</small> {t.label}
                  </span>
                </label>
                <span className={`settings-alimtalk__state${status.connected && t.ready ? ' is-ready' : ''}`}>
                  {status.connected && t.ready ? (on ? '발송 중' : '꺼짐') : t.ready ? '템플릿 ID 있음' : `템플릿 ID 필요 (${t.env})`}
                </span>
                <button type="button" className="admin-btn" onClick={() => setOpen(t.key)} aria-pressed={open === t.key}>
                  미리보기
                </button>
              </li>
            )
          })}
        </ul>
        {shown && (
          <figure className="settings-alimtalk__preview" aria-label={`${shown.label} 미리보기`}>
            <figcaption>{shown.label} · 예시</figcaption>
            <p>{shown.preview}</p>
            <div className="settings-alimtalk__register">
              <span>
                카카오 검수에 등록할 문구 → 통과 후 나온 ID를 <code>{shown.env}</code>에
              </span>
              <button type="button" className="admin-btn" onClick={() => copy(shown)}>
                {copied === shown.key ? '복사했어요' : '문구 복사'}
              </button>
            </div>
            <pre>{shown.text}</pre>
          </figure>
        )}
      </div>
    </Section>
  )
}
