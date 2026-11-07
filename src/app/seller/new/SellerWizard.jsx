'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import Link from 'next/link'
import ProductDetailView from '@/app/products/[id]/ProductDetailView.jsx'
import { INHERITED_FIELDS, inheritedValues } from '@/data/sellerProfile.js'
import OptionsEditor from '../OptionsEditor.jsx'
import ProductPreview from '../ProductPreview.jsx'
import { previewPage } from '../productPreview.js'
import {
  CATEGORIES,
  DETAIL_IMAGE_SLOT,
  PHOTO_SLOTS,
  baseOfUnit,
  detailFields,
  emptyOption,
  emptyValues,
  legalFields,
  missingLegal,
  optionsValid,
  tagsFor,
  unitBases,
} from '../productForm.js'

// 단계별 상품 등록 시안(디자인 A). 왼쪽은 한 단계씩 질문, 오른쪽은 실제 상품 상세페이지(ProductDetailView)를
// 저장 전 값으로 그려 스크롤을 따라오게 둡니다. 지금 단계에 해당하는 영역은 wizard.css가 강조합니다.
//
// 시안이라 DB·AI를 건드리지 않습니다(DEMO). 사진은 브라우저 안에서만 보이고, AI 문구는 예시로 만들고, 저장은 하지 않습니다.
// 원본에 옮길 때는 SellerStudio와 같은 API(/api/products/images · /api/products/copy · /api/products)를 부르면 됩니다.
const DEMO = true

const STEPS = [
  { key: 'photo', label: '종류·사진', title: '무엇을 파시나요?', desc: '상품 종류를 고르고 사진을 넣어 주세요.' },
  { key: 'basic', label: '이름·가격', title: '이름과 가격을 알려주세요', desc: '판매 단위(무게·개수)마다 가격과 수량을 적어 주세요.' },
  { key: 'story', label: '상품 특징', title: '상품 특징을 알려주세요', desc: '어떤 맛이고 어떤 점이 특별한가요?', optional: true },
  { key: 'keep', label: '보관·배송', title: '보관과 배송을 알려주세요', desc: '보관법은 꼭 알려야 해요. 나머지는 선택이에요.', optional: true },
  { key: 'check', label: '최종 확인', title: '마지막으로 확인해 주세요', desc: '법으로 꼭 알려야 하는 항목과 빠진 곳을 확인해요.' },
]
const STEP_OF = Object.fromEntries(STEPS.map((s, i) => [s.key, i]))

// 미리보기에서 단계마다 보여 줄 곳. 처음 보이는 영역으로 스크롤합니다.
const FOCUS = {
  photo: '.gallery',
  basic: '.detail__info',
  story: '#desc',
  keep: '#shipping',
  check: '#notice',
}

// 미리보기는 데스크톱 상세페이지 폭으로 그린 뒤 패널 폭에 맞춰 줄입니다.
const PAGE_WIDTH = 1120
const MAX_TAGS = 5

const EMPTY_COPY = { summary: '', description: '', taste: '', storage_tip: '', dishes: '', tags: [], seo_description: '', season: '', produce_item: null }

// 'AI로 문구 다듬기' 시안용 예시. 실제로는 /api/products/copy가 판매자 메모로 씁니다.
function demoCopy(form) {
  const name = form.name.trim() || '이 상품'
  const note = form.seller_note.trim().replace(/\s+/g, ' ')
  const first = note.split(/(?<=[.!?요다])\s/)[0] ?? ''
  const tags = tagsFor(form.category, { name: form.name }).slice(0, 3)
  return {
    summary: (first || `정성껏 길러 보내는 ${name}`).slice(0, 40),
    description: [
      note ? `${note}` : `${name}을(를) 생산자가 직접 골라 보내 드려요.`,
      form.harvest_note.trim() ? `${form.harvest_note.trim()}해서 신선하게 받아 보실 수 있어요.` : '주문이 들어오면 상태 좋은 것만 골라 꼼꼼히 포장해 보내요.',
    ].join('\n\n'),
    taste: note ? note.slice(0, 80) : '',
    storage_tip: '받으시면 바로 냉장 보관하시고, 드시기 전에 씻어 주세요.',
    dishes: form.category === 'base' ? '' : '그대로, 샐러드',
    tags,
    seo_description: `${name} 산지 직송`,
    season: '',
    produce_item: null,
  }
}

// 자주 쓰는 값은 버튼으로, 그 밖의 값은 아래 칸에 직접 적습니다. (SellerStudio의 ChoiceInput과 같은 동작)
function ChoiceInput({ id, label, choices, value, onChange, placeholder, suffix = '', numeric, hint }) {
  const custom = choices.includes(value) ? '' : value
  return (
    <div className="mk-field">
      <span className="mk-field__label" id={`${id}-label`}>
        {label}
      </span>
      <div className="mk-choices" role="group" aria-labelledby={`${id}-label`}>
        {choices.map((c) => (
          <button key={c} type="button" className="mk-choice" aria-pressed={value === c} onClick={() => onChange(value === c ? '' : c)}>
            {c}
            {suffix}
          </button>
        ))}
      </div>
      <input
        id={id}
        aria-label={`${label} 직접 적기`}
        inputMode={numeric ? 'numeric' : undefined}
        value={custom}
        onChange={(e) => onChange(numeric ? e.target.value.replace(/[^0-9]/g, '') : e.target.value)}
        placeholder={placeholder}
      />
      {hint && <span className="mk-field__hint">{hint}</span>}
    </div>
  )
}

function LegalField({ field: f, value, onChange }) {
  return (
    <div className="mk-field">
      <label htmlFor={`sw-legal-${f.key}`}>
        {f.label} {f.required && <span className="mk-req">*</span>}
      </label>
      {f.choices ? (
        <div className="mk-choices" role="group" aria-label={f.label}>
          {f.choices.map((c) => (
            <button key={c} type="button" className="mk-choice" aria-pressed={value === c} onClick={() => onChange(c)}>
              {c}
            </button>
          ))}
        </div>
      ) : f.textarea ? (
        <textarea id={`sw-legal-${f.key}`} rows={2} value={value ?? ''} onChange={(e) => onChange(e.target.value)} placeholder={f.placeholder} />
      ) : (
        <input id={`sw-legal-${f.key}`} value={value ?? ''} onChange={(e) => onChange(e.target.value)} placeholder={f.placeholder} />
      )}
      {f.hint && <span className="mk-field__hint">{f.hint}</span>}
    </div>
  )
}

function PhotoSlot({ slot, label, url, onPick, onRemove, detail }) {
  return (
    <div className={`mk-photo${detail ? ' mk-photo--detail' : ''}`}>
      {url ? (
        <>
          <img src={url} alt={label} />
          <button type="button" className="mk-photo__remove" onClick={() => onRemove(slot)} aria-label={`${label} 빼기`}>
            ×
          </button>
        </>
      ) : (
        <button type="button" className="mk-photo-add" onClick={() => onPick(slot)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
            <circle cx="12" cy="13" r="3.5" />
          </svg>
          사진 넣기
        </button>
      )}
      {!detail && <span className="mk-photo__label">{label}</span>}
    </div>
  )
}

export default function SellerWizard({ farmer, profile }) {
  const [step, setStep] = useState(0)
  const [form, setForm] = useState(emptyValues)
  const [legal, setLegal] = useState({})
  const [details, setDetails] = useState({})
  const [photos, setPhotos] = useState({})
  const [copy, setCopy] = useState(null)
  const [copyEdited, setCopyEdited] = useState(false)
  const [copyLoading, setCopyLoading] = useState(false)
  const [saved, setSaved] = useState(null) // 시안: 누른 버튼만 기억합니다 ('draft' | 'publish')
  const [previewing, setPreviewing] = useState(false)
  const closePreview = useCallback(() => setPreviewing(false), [])
  const photoInput = useRef(null)
  const photoSlot = useRef(null)
  const panel = useRef(null)
  const [zoom, setZoom] = useState(0.5)

  const current = STEPS[step]
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })
  const setCategory = (category) => {
    const allowed = unitBases(category).map((b) => b.value)
    const options = allowed.includes(baseOfUnit(form.options[0]?.unit))
      ? form.options
      : form.options.map((o) => ({ ...o, unit: emptyOption('weight').unit }))
    setForm({ ...form, category, options })
  }
  const setLegalValue = (key) => (value) => setLegal({ ...legal, [key]: value })
  const setDetail = (key) => (value) => setDetails({ ...details, [key]: value })

  // 보관법(storage_type)은 4단계, 나머지 법정 항목은 5단계에서 묻습니다.
  const fields = legalFields(form.category)
  const keepField = fields.find((f) => f.key === 'storage_type')
  const checkFields = fields.filter((f) => f.key !== 'storage_type')
  const extraFields = detailFields(form.category)
  const inherited = inheritedValues(profile, farmer)
  const optionsOk = optionsValid(form.options)
  const hasPhoto = PHOTO_SLOTS.some((p) => photos[p.slot])

  // 빠진 필수 항목은 다음 단계로 넘어가는 걸 막지 않고, 최종 확인에서 모아 보여 줍니다.
  const missing = [
    !hasPhoto && { label: '상품 사진 1장', step: 'photo' },
    !form.name.trim() && { label: '상품 이름', step: 'basic' },
    !optionsOk && { label: '판매 단위의 양·가격', step: 'basic' },
    ...missingLegal(form.category, legal).map((label) => ({ label, step: label === keepField?.label ? 'keep' : 'check' })),
  ].filter(Boolean)

  const go = (i) => {
    setSaved(null)
    setStep(Math.min(Math.max(i, 0), STEPS.length - 1))
  }

  // ── 사진: 시안이라 올리지 않고 이 브라우저 안에서만 보여 줍니다 ──
  const pickPhoto = (slot) => {
    photoSlot.current = slot
    photoInput.current?.click()
  }
  const addPhoto = (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    const slot = photoSlot.current
    if (!file || !slot) return
    setPhotos((p) => {
      if (p[slot]) URL.revokeObjectURL(p[slot])
      return { ...p, [slot]: URL.createObjectURL(file) }
    })
  }
  const removePhoto = (slot) => {
    URL.revokeObjectURL(photos[slot])
    const rest = { ...photos }
    delete rest[slot]
    setPhotos(rest)
  }

  // ── AI 문구 다듬기 (시안: 예시 결과) ──
  const polish = () => {
    if (copyEdited && !window.confirm('직접 고친 소개 문구가 새로 쓰여요. 계속할까요?')) return
    setCopyLoading(true)
    setTimeout(() => {
      setCopy(demoCopy(form))
      setCopyEdited(false)
      setCopyLoading(false)
    }, 900)
  }
  const editCopy = (patch) => {
    setCopy({ ...(copy ?? EMPTY_COPY), ...patch })
    setCopyEdited(true)
  }
  const setCopyValue = (key) => (e) => editCopy({ [key]: e.target.value })
  const tagOptions = tagsFor(form.category, { produce: copy?.produce_item, name: form.name })
  const shownTags = (copy?.tags ?? []).filter((t) => tagOptions.includes(t))
  const toggleTag = (tag) =>
    editCopy({ tags: shownTags.includes(tag) ? shownTags.filter((t) => t !== tag) : [...shownTags, tag].slice(0, MAX_TAGS) })

  const save = (publish) => {
    if (publish && missing.length) return
    if (DEMO) setSaved(publish ? 'publish' : 'draft')
  }

  // ── 미리보기 ──
  const dishes = (copy?.dishes ?? '').split(/[,\n]/).map((d) => d.trim()).filter(Boolean).slice(0, 3)
  // 판매 단위를 다 지우면 상세페이지를 그릴 수 없어 미리보기를 비웁니다.
  const page = form.options.length ? previewPage({ form, legal, details, photos, copy, dishes, recipes: [], farmer, profile }) : null

  // 패널 폭에 맞춰 상세페이지를 줄입니다.
  useLayoutEffect(() => {
    const el = panel.current
    if (!el) return
    const fit = () => setZoom(Math.min(1, el.clientWidth / PAGE_WIDTH))
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // 단계가 바뀌면 미리보기를 그 단계의 영역으로 스크롤합니다.
  useEffect(() => {
    const el = panel.current
    const target = el?.querySelector(FOCUS[current.key])
    if (!el || !target) return
    const top = target.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop
    el.scrollTo({ top: Math.max(top - 24, 0), behavior: 'smooth' })
  }, [current.key])

  return (
    <div className="mk mk-studio sw-page">
      <div className="mk-studio__bar">
        <div className="mk-wrap">
          <strong>윤주(주)농업회사법인 · 생산자 센터</strong>
          <span>
            {farmer.name} 님 · <Link href="/seller">← 기존 등록 화면으로 돌아가기</Link>
          </span>
        </div>
      </div>

      <div className="mk-wrap sw">
        {DEMO && (
          <div className="sw-demo sw-demo--banner" role="note">
            <div>
              <strong>저장되지 않는 디자인 시안이에요</strong>
              <p>여기서 적은 내용은 상품으로 등록되지 않아요. 사진은 이 브라우저에서만 보이고, AI 문구는 예시로 채워져요. 실제 등록은 기존 화면에서 해 주세요.</p>
            </div>
            <Link href="/seller" className="mk-btn mk-btn--green">
              기존 화면에서 실제로 등록하기
            </Link>
          </div>
        )}

        <div className="sw-card">
          <header className="sw-head">
            <h1>상품 등록</h1>
            <span>
              {step + 1} / {STEPS.length}단계
            </span>
          </header>
          <ol className="sw-progress">
            {STEPS.map((s, i) => (
              <li key={s.key}>
                <button
                  type="button"
                  className={i <= step ? 'is-on' : undefined}
                  aria-current={i === step ? 'step' : undefined}
                  onClick={() => go(i)}
                >
                  <span>{s.label}</span>
                </button>
              </li>
            ))}
          </ol>

          <div className="sw-body">
            <section className="sw-ask" aria-labelledby="sw-title">
              <div className="sw-ask__fields" key={current.key}>
                <div>
                  <h2 id="sw-title">{current.title}</h2>
                  <p className="sw-ask__desc">{current.desc}</p>
                </div>

                {current.key === 'photo' && (
                  <>
                    <div className="mk-field">
                      <span className="mk-field__label" id="sw-category">
                        상품 종류 <span className="mk-req">*</span>
                      </span>
                      <div className="mk-choices" role="group" aria-labelledby="sw-category">
                        {CATEGORIES.map((c) => (
                          <button key={c.value} type="button" className="mk-choice" aria-pressed={form.category === c.value} onClick={() => setCategory(c.value)}>
                            {c.label}
                          </button>
                        ))}
                      </div>
                      <span className="mk-field__hint">{CATEGORIES.find((c) => c.value === form.category)?.hint}</span>
                    </div>
                    <input ref={photoInput} type="file" accept="image/*" onChange={addPhoto} hidden />
                    <div className="mk-field">
                      <span className="mk-field__label">
                        상품 사진 <span className="mk-req">*</span>
                      </span>
                      <div className="mk-photos">
                        {PHOTO_SLOTS.map((p) => (
                          <PhotoSlot key={p.slot} slot={p.slot} label={p.label} url={photos[p.slot]} onPick={pickPhoto} onRemove={removePhoto} />
                        ))}
                      </div>
                      <span className="mk-field__hint">1장은 꼭 넣어 주세요. 대표 사진이 손님에게 가장 먼저 보여요.</span>
                    </div>
                    <div className="mk-field">
                      <span className="mk-field__label">상세 이미지 (선택)</span>
                      <div className="mk-photos">
                        <PhotoSlot slot={DETAIL_IMAGE_SLOT} label="상세 이미지" url={photos[DETAIL_IMAGE_SLOT]} onPick={pickPhoto} onRemove={removePhoto} detail />
                      </div>
                      <span className="mk-field__hint">세로로 긴 설명 이미지가 있으면 넣어 주세요. 상품 설명 맨 위에 보여요.</span>
                    </div>
                  </>
                )}

                {current.key === 'basic' && (
                  <>
                    <div className="mk-field">
                      <label htmlFor="sw-name">
                        상품 이름 <span className="mk-req">*</span>
                      </label>
                      <input id="sw-name" value={form.name} onChange={set('name')} placeholder="예) 충주 사과" maxLength={40} />
                    </div>
                    <OptionsEditor category={form.category} options={form.options} onChange={(options) => setForm({ ...form, options })} tried={false} />
                  </>
                )}

                {current.key === 'story' && (
                  <>
                    <div className="mk-field">
                      <label htmlFor="sw-note">상품 특징 · 손님께 알려줄 점</label>
                      <textarea
                        id="sw-note"
                        rows={4}
                        maxLength={800}
                        value={form.seller_note}
                        onChange={set('seller_note')}
                        placeholder="예) 아삭하고 달콤한 사과예요. 직접 재배했습니다."
                      />
                    </div>
                    <div className="mk-field">
                      <label htmlFor="sw-harvest">수확·선별 방식</label>
                      <input id="sw-harvest" value={form.harvest_note} onChange={set('harvest_note')} placeholder="예) 발송 당일 아침 수확" />
                    </div>
                    <button type="button" className="sw-ai" onClick={polish} disabled={copyLoading || !form.seller_note.trim()}>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
                        <path d="M10 3l1.8 5.2L17 10l-5.2 1.8L10 17l-1.8-5.2L3 10l5.2-1.8zM18 3v4M16 5h4" />
                      </svg>
                      {copyLoading ? 'AI가 다듬고 있어요…' : copy ? 'AI로 다시 다듬기' : 'AI로 문구 다듬기'}
                    </button>
                    {!form.seller_note.trim() && <span className="mk-field__hint">특징을 적으면 AI가 손님에게 보일 소개 문구로 다듬어 드려요.</span>}

                    {copy && (
                      <div className="sw-copy">
                        <p className="sw-copy__note">오른쪽 미리보기에 바로 반영돼요. 읽어 보고 고쳐 주세요.</p>
                        <div className="mk-field">
                          <label htmlFor="sw-summary">한 줄 소개</label>
                          <input id="sw-summary" maxLength={40} value={copy.summary} onChange={setCopyValue('summary')} />
                        </div>
                        <div className="mk-field">
                          <label htmlFor="sw-description">상품 설명</label>
                          <textarea id="sw-description" rows={5} value={copy.description} onChange={setCopyValue('description')} />
                          <span className="mk-field__hint">줄을 바꾸면 문단이 나뉘어요.</span>
                        </div>
                        <div className="mk-field">
                          <label htmlFor="sw-taste">맛·특징</label>
                          <input id="sw-taste" maxLength={80} value={copy.taste} onChange={setCopyValue('taste')} />
                        </div>
                        <div className="mk-field">
                          <label htmlFor="sw-dishes">이렇게 드세요</label>
                          <input id="sw-dishes" value={copy.dishes} onChange={setCopyValue('dishes')} />
                          <span className="mk-field__hint">쉼표(,)로 나눠 3개까지</span>
                        </div>
                        <div className="mk-field">
                          <span className="mk-field__label" id="sw-tags">
                            태그 ({shownTags.length}/{MAX_TAGS})
                          </span>
                          <div className="mk-choices" role="group" aria-labelledby="sw-tags">
                            {tagOptions.map((t) => (
                              <button
                                key={t}
                                type="button"
                                className="mk-choice"
                                aria-pressed={shownTags.includes(t)}
                                disabled={!shownTags.includes(t) && shownTags.length >= MAX_TAGS}
                                onClick={() => toggleTag(t)}
                              >
                                {t}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </>
                )}

                {current.key === 'keep' && (
                  <>
                    {keepField && <LegalField field={keepField} value={legal[keepField.key]} onChange={setLegalValue(keepField.key)} />}
                    <div className="mk-field">
                      <label htmlFor="sw-storage-tip">보관 팁 (선택)</label>
                      <input
                        id="sw-storage-tip"
                        maxLength={120}
                        value={copy?.storage_tip ?? ''}
                        onChange={setCopyValue('storage_tip')}
                        placeholder="예) 신문지에 하나씩 싸서 냉장 보관"
                      />
                    </div>
                    <details className="sw-fold">
                      <summary>배송·판매자 정보 (판매자 정보에서 가져와요)</summary>
                      <dl className="sw-inherited">
                        {INHERITED_FIELDS.map((f) => (
                          <div key={f.key}>
                            <dt>{f.label}</dt>
                            <dd>{inherited[f.key] || '—'}</dd>
                          </div>
                        ))}
                      </dl>
                      <span className="mk-field__hint">바꾸려면 생산자 센터의 ‘판매자 정보’에서 고쳐 주세요.</span>
                    </details>
                    <div className="sw-optional">
                      <span className="sw-optional__label">상품 페이지에 더 보여 줄 정보 (선택)</span>
                      {extraFields.map((f) =>
                        f.choices ? (
                          <ChoiceInput
                            key={f.key}
                            id={`sw-detail-${f.key}`}
                            label={f.label}
                            choices={f.choices}
                            suffix={f.suffix}
                            numeric={f.numeric}
                            value={details[f.key] ?? ''}
                            onChange={setDetail(f.key)}
                            placeholder={f.placeholder}
                            hint={f.hint}
                          />
                        ) : (
                          <div className="mk-field" key={f.key}>
                            <label htmlFor={`sw-detail-${f.key}`}>{f.label}</label>
                            <input
                              id={`sw-detail-${f.key}`}
                              value={details[f.key] ?? ''}
                              onChange={(e) => setDetail(f.key)(e.target.value)}
                              placeholder={f.placeholder}
                            />
                            {f.hint && <span className="mk-field__hint">{f.hint}</span>}
                          </div>
                        ),
                      )}
                    </div>
                  </>
                )}

                {current.key === 'check' && (
                  <>
                    {checkFields.map((f) => (
                      <LegalField key={f.key} field={f} value={legal[f.key]} onChange={setLegalValue(f.key)} />
                    ))}
                    {!checkFields.length && <p className="mk-field__hint">이 종류는 더 적을 법정 항목이 없어요.</p>}

                    {missing.length > 0 ? (
                      <div className="sw-missing" role="alert">
                        <strong>판매를 시작하려면 {missing.length}개를 더 채워 주세요</strong>
                        <ul>
                          {missing.map((m) => (
                            <li key={m.label}>
                              <span>{m.label}</span>
                              {m.step !== 'check' && (
                                <button type="button" className="mk-link-btn" onClick={() => go(STEP_OF[m.step])}>
                                  {STEP_OF[m.step] + 1}단계로 가기
                                </button>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : (
                      <p className="sw-ready" role="status">
                        필수 항목을 다 채웠어요. 판매를 시작할 수 있어요.
                      </p>
                    )}

                    <button type="button" className="mk-btn mk-btn--outline sw-full" onClick={() => setPreviewing(true)} disabled={!page}>
                      상품 페이지 전체 미리보기
                    </button>
                    <div className="mk-form__actions">
                      <button type="button" className="mk-btn mk-btn--outline" onClick={() => save(false)}>
                        작성 중으로 저장 {DEMO && '(시안)'}
                      </button>
                      <button type="button" className="mk-btn mk-btn--green" disabled={missing.length > 0} onClick={() => save(true)}>
                        판매 시작 {DEMO && '(시안)'}
                      </button>
                    </div>
                    {DEMO && <p className="mk-field__hint">시안이라 눌러도 저장되지 않아요.</p>}
                    {saved && (
                      <div className="sw-demo" role="status">
                        <p>
                          <strong>저장되지 않았어요</strong> 실제 화면이라면 여기서 {saved === 'publish' ? '판매가 시작돼요' : '작성 중으로 저장돼요'}. 이 시안은
                          상품을 등록하지 않아요.
                        </p>
                        <Link href="/seller">기존 화면에서 실제로 등록하기 →</Link>
                      </div>
                    )}
                  </>
                )}
              </div>

              <nav className="sw-nav" aria-label="단계 이동">
                <button type="button" onClick={() => go(step - 1)} disabled={step === 0}>
                  ← 이전
                </button>
                <div className="sw-nav__right">
                  {current.optional && (
                    <button type="button" className="sw-nav__skip" onClick={() => go(step + 1)}>
                      선택사항 건너뛰기
                    </button>
                  )}
                  {step < STEPS.length - 1 && (
                    <button type="button" className="sw-nav__next" onClick={() => go(step + 1)}>
                      다음 →
                    </button>
                  )}
                </div>
              </nav>
            </section>

            <aside className="sw-preview" aria-label="고객용 상세페이지 미리보기">
              <div className="sw-preview__head">
                <strong>고객용 미리보기</strong>
                <span>지금 작성 중: {current.label}</span>
              </div>
              <div className="sw-preview__scroll" ref={panel}>
                <div className="sw-preview__page" data-focus={current.key} style={{ width: PAGE_WIDTH, zoom }}>
                  {page ? <ProductDetailView {...page} preview /> : <p className="sw-preview__empty">판매 단위를 하나 이상 넣으면 보여요.</p>}
                </div>
              </div>
            </aside>
          </div>
        </div>
      </div>

      <button type="button" className="sw-mobile-preview" onClick={() => setPreviewing(true)} disabled={!page}>
        미리보기
      </button>

      {previewing && <ProductPreview page={page} onClose={closePreview} />}
    </div>
  )
}
