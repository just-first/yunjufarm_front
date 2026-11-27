'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import SellerBar from '../SellerBar.jsx'
import NotifySetting from './NotifySetting.jsx'
import { INHERITED_FIELDS } from '@/data/sellerProfile.js'
import { shrinkImage } from '../image.js'
import { Spinner, UploadProgress } from '@/components/Progress.jsx'
import { uploadImage } from '../uploadImage.js'

// 상품마다 바뀌지 않는 정보를 한 번만 적는 화면입니다.
// 여기 적어두면 상품을 올릴 때마다 같은 내용을 다시 쓰지 않아도 됩니다.
// DB에 저장되고(PATCH /api/seller/profile · /api/seller/farmer), 상품 페이지의
// '판매자 정보'·'농가 이야기'에 그대로 나갑니다.

const FIELDS = [
  { key: 'shopName',    label: '상호',            required: true,  placeholder: '예) 성환 배 농가' },
  { key: 'ceo',         label: '대표자',           required: true,  placeholder: '예) 배윤주' },
  // 입점 승인 때 확인한 번호라 여기서는 못 바꿉니다. (서버도 막음)
  { key: 'bizNumber',   label: '사업자등록번호',     required: true,  placeholder: '예) 235-87-03341', locked: true },
  { key: 'mailOrderNumber', label: '통신판매업신고번호', required: false, placeholder: '예) 2025-충남천안-2000' },
  { key: 'address',     label: '사업장 소재지',      required: true,  placeholder: '예) 충남 천안시 서북구 동서대로 163' },
  { key: 'contactPhone', label: '소비자상담 전화',    required: true,  placeholder: '예) 041-544-2566' },
  { key: 'contactEmail', label: '이메일',           required: false, placeholder: '예) olive7083@naver.com' },
]

const digits = (value) => String(value ?? '').replace(/[^0-9]/g, '')
const won = (value) => `${Number(value).toLocaleString('ko-KR')}원`

const farmerForm = (f) => ({
  name: f.name ?? '',
  region: f.region ?? '',
  years: f.years == null ? '' : String(f.years),
  quote: f.quote ?? '',
  story: (f.story ?? []).join('\n\n'),
  image: f.image ?? null,
})

export default function SellerSettings({ initial, farmer, shippingDefaults }) {
  const [form, setForm] = useState(initial)
  const [farm, setFarm] = useState(() => farmerForm(farmer))
  const [tried, setTried] = useState(false)
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const photoInput = useRef(null)

  const set = (key) => (e) => {
    setForm({ ...form, [key]: e.target.value })
    setSaved(false)
  }
  const setFarmValue = (key) => (e) => {
    setFarm({ ...farm, [key]: key === 'years' ? digits(e.target.value) : e.target.value })
    setSaved(false)
  }

  const setDigits = (key) => (e) => {
    setForm({ ...form, [key]: digits(e.target.value) })
    setSaved(false)
  }

  const missing = FIELDS.filter((f) => f.required && !String(form[f.key] ?? '').trim())
  const feeMissing = !String(form.shippingFee ?? '').trim()
  const farmMissing = !farm.name.trim() || !farm.region.trim()

  const uploadPhoto = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploading({ progress: null })
    setError('')
    try {
      const url = await uploadImage({
        blob: await shrinkImage(file),
        farmerId: farmer.id,
        name: 'farm.jpg',
        onProgress: (progress) => setUploading({ progress }),
      })
      setFarm((f) => ({ ...f, image: url }))
      setSaved(false)
    } catch (err) {
      setError(err.message)
    } finally {
      setUploading(false)
    }
  }

  const send = async (url, body) => {
    const res = await fetch(url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null)
    const data = await res?.json().catch(() => null)
    if (!res?.ok) throw new Error(data?.error ?? '저장하지 못했어요. 잠시 후 다시 눌러 주세요.')
    return data
  }

  const submit = async (e) => {
    e.preventDefault()
    setTried(true)
    setError('')
    if (missing.length || farmMissing || feeMissing) return

    setSaving(true)
    try {
      const profile = await send('/api/seller/profile', { ...form, farmerId: farmer.id })
      const farmed = await send('/api/seller/farmer', { ...farm, farmerId: farmer.id })
      setForm(profile.profile)
      setFarm(farmerForm(farmed.farmer))
      setSaved(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  // 미리보기는 지금 적은 값으로 (상품 등록 폼에 들어갈 값)
  const preview = { ...farmer, name: farm.name, region: farm.region }

  return (
    <div className="mk mk-studio">
      <SellerBar />

      <div className="mk-wrap mk-studio__layout">
        <div className="mk-studio__main">
          {saved && (
            <div className="mk-done" role="status">
              <span className="mk-done__check" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m5 12 5 5L20 7" />
                </svg>
              </span>
              <div className="mk-done__text">
                <strong>저장했어요</strong>
                <p>상품 페이지에 바로 반영</p>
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
                한 번 적으면 상품 등록 때 자동 입력
              </p>
            </div>

            {FIELDS.map((f) => {
              const fieldError = tried && f.required && !String(form[f.key] ?? '').trim()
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
                    aria-invalid={fieldError}
                    readOnly={f.locked}
                  />
                  {f.locked && <span className="mk-field__hint">바뀌었다면 관리자에게 문의해 주세요. 다시 확인 후 바꿔 드려요.</span>}
                  {fieldError && <span className="mk-field__error">{f.label}을(를) 적어 주세요.</span>}
                </div>
              )
            })}

            {/* ---------- 배송비 ---------- */}
            <section className="mk-legal" aria-labelledby="sp-ship">
              <strong id="sp-ship">배송비</strong>
              <p className="mk-field__hint">
                우리 농가 상품끼리 묶어 한 번만 받음
                {shippingDefaults && (
                  <>
                    {' '}
                    (사이트 기본: {won(shippingDefaults.fee)}
                    {shippingDefaults.freeOver ? ` · ${won(shippingDefaults.freeOver)} 이상 무료` : ''})
                  </>
                )}
              </p>
              <div className="mk-field__pair">
                <div className="mk-field">
                  <label htmlFor="sp-ship-fee">
                    배송비 (원) <span className="mk-req">*</span>
                  </label>
                  <input
                    id="sp-ship-fee"
                    inputMode="numeric"
                    value={form.shippingFee ?? ''}
                    onChange={setDigits('shippingFee')}
                    placeholder="예) 3500"
                    aria-invalid={tried && feeMissing}
                  />
                  {form.shippingFee === '0' && <span className="mk-field__hint">항상 무료배송으로 보여요.</span>}
                </div>
                <div className="mk-field">
                  <label htmlFor="sp-ship-free">무료배송 기준 (원)</label>
                  <input
                    id="sp-ship-free"
                    inputMode="numeric"
                    value={form.freeShippingOver ?? ''}
                    onChange={setDigits('freeShippingOver')}
                    placeholder="비우면 무료배송 없음"
                  />
                  {form.freeShippingOver && (
                    <span className="mk-field__hint">{won(form.freeShippingOver)} 이상 사면 배송비가 무료예요.</span>
                  )}
                </div>
              </div>
              {tried && feeMissing && <span className="mk-field__error">배송비를 적어 주세요. 무료면 0을 적어요.</span>}
            </section>

            {/* ---------- 농가 소개 ---------- */}
            <section className="mk-legal" aria-labelledby="sp-farm">
              <strong id="sp-farm">농가 소개</strong>
              <p className="mk-field__hint">‘농가 이야기’에 표시 · 빈 칸은 숨김</p>
              <div className="mk-field__pair">
                <div className="mk-field">
                  <label htmlFor="sp-farm-name">
                    농가 이름 <span className="mk-req">*</span>
                  </label>
                  <input id="sp-farm-name" value={farm.name} onChange={setFarmValue('name')} aria-invalid={tried && !farm.name.trim()} />
                </div>
                <div className="mk-field">
                  <label htmlFor="sp-farm-region">
                    지역 (원산지) <span className="mk-req">*</span>
                  </label>
                  <input id="sp-farm-region" value={farm.region} onChange={setFarmValue('region')} placeholder="예) 충남 천안 성환" aria-invalid={tried && !farm.region.trim()} />
                </div>
              </div>
              <div className="mk-field">
                <label htmlFor="sp-farm-years">농사 지은 햇수</label>
                <input id="sp-farm-years" inputMode="numeric" value={farm.years} onChange={setFarmValue('years')} placeholder="예) 30" />
              </div>
              <div className="mk-field">
                <label htmlFor="sp-farm-quote">한마디</label>
                <input id="sp-farm-quote" maxLength={120} value={farm.quote} onChange={setFarmValue('quote')} placeholder="예) 한 알 한 알 봉지를 씌워 키웁니다." />
              </div>
              <div className="mk-field">
                <label htmlFor="sp-farm-story">농가 이야기</label>
                <textarea id="sp-farm-story" rows={5} value={farm.story} onChange={setFarmValue('story')} placeholder="어떻게 농사를 시작했는지, 무엇을 지키는지 편하게 적어 주세요. 빈 줄로 문단을 나눠요." />
              </div>
              <div className="mk-field">
                <span className="mk-field__label">농가 사진</span>
                <input ref={photoInput} type="file" accept="image/*" onChange={uploadPhoto} hidden />
                <div className="mk-photos">
                  <div className="mk-photo">
                    {farm.image ? (
                      <>
                        <img src={farm.image} alt="농가 사진" />
                        <button type="button" className="mk-photo__remove" onClick={() => setFarm({ ...farm, image: null })} aria-label="농가 사진 빼기">
                          ×
                        </button>
                      </>
                    ) : (
                      <button type="button" className="mk-photo-add" onClick={() => photoInput.current?.click()} disabled={Boolean(uploading)}>
                        {uploading ? <UploadProgress progress={uploading.progress} /> : '사진 넣기'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
              {tried && farmMissing && <span className="mk-field__error">농가 이름과 지역을 적어 주세요.</span>}
            </section>

            <div className="mk-legal">
              <p className="mk-field__hint">상품 등록 때 자동 입력</p>
              <dl className="mk-dl">
                {INHERITED_FIELDS.map((f) => (
                  <div key={f.key}>
                    <dt>{f.label}</dt>
                    <dd>{f.value(form, preview) || <em>아직 비어 있어요</em>}</dd>
                  </div>
                ))}
              </dl>
            </div>

            {error && (
              <p className="mk-field__error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="mk-btn mk-btn--green mk-submit" disabled={saving}>
              {saving ? <Spinner label="저장 중" /> : '저장하기'}
            </button>
          </form>

          <NotifySetting />

          {/* 2단계 인증은 구매자·판매자 같은 계정이라 계정 관리 화면 한 곳에서 켭니다. (src/app/mypage/account/MfaSection.jsx) */}
          <section className="mk-panel" style={{ marginTop: 16 }}>
            <h2 className="mk-panel__title">로그인 보안</h2>
            <p>
              2단계 인증을 켜면 로그인 때 휴대폰 인증 앱의 6자리 숫자를 한 번 더 확인해요. 정산 계좌가 있는 판매자 계정은 켜 두기를
              권해요. <Link href="/mypage/account">계정 관리에서 켜기 →</Link>
            </p>
          </section>
        </div>
      </div>
    </div>
  )
}
