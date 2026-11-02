'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { formatPrice } from '@/data/products.js'
import MarketCard from '@/components/MarketCard.jsx'
import LabelScanner from './LabelScanner.jsx'
import { INHERITED_FIELDS, inheritedValues } from '@/data/sellerProfile.js'
import { MARKET_ITEMS } from '@/data/marketItems.js'
import { shrinkImage } from './image.js'
import OptionsEditor from './OptionsEditor.jsx'
import {
  CATEGORIES,
  PHOTO_SLOTS,
  baseOfUnit,
  detailFields,
  emptyOption,
  emptyValues,
  legalFields,
  missingLegal,
  optionLabel,
  optionsValid,
  parseLabel,
  tagsFor,
  unitBases,
} from './productForm.js'

const MENU = [
  { label: '상품 올리기', href: '/seller' },
  { label: '판매자 정보', href: '/seller/settings' },
  { label: '판매 중인 상품', href: '#mine' },
  { label: '주문 확인', href: '#' },
  { label: '정산 내역', href: '#' },
]

const toPrice = (text) => Number(String(text).replace(/[^0-9]/g, '')) || 0
const MAX_TAGS = 5
const PUBLIC_STATUS = ['active', 'soldout']

// AI 결과(배열)를 고치기 쉬운 글자로, 저장할 때 다시 배열로 바꿉니다.
const toEditable = (copy) => ({
  summary: copy.summary ?? '',
  description: (copy.description ?? []).join('\n\n'),
  taste: copy.taste ?? '',
  storage_tip: copy.storage_tip ?? '',
  dishes: (copy.dishes ?? []).join(', '),
  tags: copy.tags ?? [],
  seo_description: copy.seo_description ?? '',
  season: copy.season ?? '',
  produce_item: copy.produce_item ?? null,
})
const toSaved = (copy) => ({ ...copy, dishes: copy.dishes.split(/[,\n]/) })
const EMPTY_COPY = toEditable({})

// 소개 문구에 들어가는 입력. 이게 바뀌면 'AI로 다시 쓰기'를 안내합니다. 가격·수량·사진은 문구에 안 쓰므로 뺍니다.
const copyKeyOf = (form, legal, details) =>
  JSON.stringify([
    form.category,
    form.name.trim(),
    form.options.map((o) => `${o.amount}${o.unit} ${o.note}`.trim()),
    form.harvest_note.trim(),
    form.seller_note.trim(),
    legal,
    details,
  ])

// 저장된 상품(products + facts + images + copy) → 폼 값
function formFrom(product) {
  const f = product.facts ?? {}
  const pick = (fields) =>
    Object.fromEntries(fields.map((x) => [x.key, f[x.key] == null ? '' : String(f[x.key])]).filter(([, v]) => v))
  const form = {
    name: product.name,
    // amount·amount_unit이 없는 옛 단위('5kg')는 이름에서 나눠 읽습니다.
    options: (product.options ?? []).map((o) => {
      const parsed = parseLabel(o.label)
      return {
        id: o.id,
        amount: o.amount == null ? parsed.amount : String(Number(o.amount)),
        unit: o.amount_unit ?? parsed.unit,
        note: o.note ?? '',
        price: String(o.price),
        stock: String(o.stock),
      }
    }),
    category: product.category,
    harvest_note: f.harvest_note ?? '',
    seller_note: f.seller_note ?? '',
  }
  const legal = pick(legalFields(product.category))
  const details = pick(detailFields(product.category))
  const photos = Object.fromEntries((product.images ?? []).map((i) => [i.slot, i.url]))
  const copy = product.copy
    ? toEditable({ ...product.copy, season: f.season, produce_item: product.produce_item })
    : null
  const copyMeta = product.copy
    ? {
        key: copyKeyOf(form, legal, details),
        sourceHash: product.copy.source_hash,
        generatedAt: product.copy.generated_at,
        warnings: product.copy.warnings ?? [],
        edited: product.copy.author === 'seller',
      }
    : null
  return { form, legal, details, photos, copy, copyMeta }
}

// 자주 쓰는 값은 버튼으로, 그 밖의 값은 아래 칸에 직접 적습니다. 버튼을 다시 누르면 비웁니다(선택 항목일 때).
function ChoiceInput({ id, label, required, choices, value, onChange, placeholder, suffix = '', numeric, maxLength, hint, error }) {
  const custom = choices.includes(value) ? '' : value
  return (
    <div className="mk-field">
      <span className="mk-field__label" id={`${id}-label`}>
        {label} {required && <span className="mk-req">*</span>}
      </span>
      <div className="mk-choices" role="group" aria-labelledby={`${id}-label`}>
        {choices.map((c) => (
          <button
            key={c}
            type="button"
            className="mk-choice"
            aria-pressed={value === c}
            onClick={() => onChange(value === c && !required ? '' : c)}
          >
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
        maxLength={maxLength}
        onChange={(e) => onChange(numeric ? e.target.value.replace(/[^0-9]/g, '') : e.target.value)}
        placeholder={placeholder}
        aria-invalid={Boolean(error)}
      />
      {error && <span className="mk-field__error">{error}</span>}
      {hint && <span className="mk-field__hint">{hint}</span>}
    </div>
  )
}

export default function SellerStudio({ farmer, profile, initialItems }) {
  const [form, setForm] = useState(emptyValues)
  const [legal, setLegal] = useState({})
  const [details, setDetails] = useState({})
  const [photos, setPhotos] = useState({}) // { hero: url, texture: url, ... }
  const [uploading, setUploading] = useState({})
  const [photoError, setPhotoError] = useState('')
  const [tried, setTried] = useState(false)
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState(null)
  const [saveError, setSaveError] = useState('')
  const [items, setItems] = useState(initialItems)
  const [editing, setEditing] = useState(null) // 고치는 중인 상품 id
  // AI가 채운 소개 문구. meta: { key(어떤 입력으로 썼는지), sourceHash, generatedAt, warnings, edited }
  const [copy, setCopy] = useState(null)
  const [copyMeta, setCopyMeta] = useState(null)
  const [copyLoading, setCopyLoading] = useState(false)
  const [copyError, setCopyError] = useState('')
  const copyRequest = useRef(null)
  const photoInput = useRef(null)
  const photoSlot = useRef(null)
  const formRef = useRef(null)

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })
  // 용량(ml·L)은 가공식품에만 있습니다. 다른 종류로 바꾸면 무게로 돌립니다.
  const setCategory = (category) => {
    const allowed = unitBases(category).map((b) => b.value)
    const options = allowed.includes(baseOfUnit(form.options[0]?.unit))
      ? form.options
      : form.options.map((o) => ({ ...o, unit: emptyOption('weight').unit }))
    setForm({ ...form, category, options })
  }

  // 표시사항 사진에서 읽은 값을 각 칸에 넣습니다. 이름·무게는 기본 칸, 나머지는 법정 항목 칸입니다.
  const applyScan = (fields) => {
    const { name, net_weight: netWeight, ...rest } = fields
    const weight = parseLabel(netWeight)
    setForm((prev) => {
      const [first, ...rest] = prev.options
      // 첫 단위의 양이 비어 있을 때만 표시사항의 내용량(1.9kg 등)으로 채웁니다.
      const fill = baseOfUnit(weight.unit) && first && !String(first.amount).trim()
      return {
        ...prev,
        ...(name && !prev.name.trim() && { name }),
        ...(fill && { options: [{ ...first, amount: weight.amount, unit: weight.unit }, ...rest] }),
      }
    })
    const keys = legalFields('base').map((f) => f.key)
    setLegal((prev) => ({ ...prev, ...Object.fromEntries(Object.entries(rest).filter(([k]) => keys.includes(k))) }))
  }
  const setLegalValue = (key) => (e) => setLegal({ ...legal, [key]: e.target.value })
  const setDetail = (key) => (value) => setDetails({ ...details, [key]: value })

  const nameError = tried && !form.name.trim()
  const optionsOk = optionsValid(form.options)
  const main = form.options[0]

  const fields = legalFields(form.category)
  const extraFields = detailFields(form.category)
  const inherited = inheritedValues(profile, farmer)
  const missing = [...missingLegal(form.category, legal), ...(Object.keys(photos).length ? [] : ['상품 사진 1장'])]
  const canPublish = !missing.length && form.name.trim() && optionsOk

  const copyKey = copyKeyOf(form, legal, details)
  const copyStale = Boolean(copy && copyMeta && copyMeta.key !== copyKey)
  const payload = (extra = {}) => ({
    ...form,
    options: form.options.map((o) => ({ ...o, price: toPrice(o.price), stock: toPrice(o.stock) })),
    legal,
    details,
    images: Object.entries(photos).map(([slot, url]) => ({ slot, url })),
    farmerId: farmer.id,
    ...extra,
  })

  // ── 사진 ──
  const pickPhoto = (slot) => {
    photoSlot.current = slot
    photoInput.current?.click()
  }
  const uploadPhoto = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    const slot = photoSlot.current
    if (!file || !slot) return
    setPhotoError('')
    setUploading((u) => ({ ...u, [slot]: true }))
    try {
      const blob = await shrinkImage(file)
      const body = new FormData()
      body.append('file', new File([blob], 'photo.jpg', { type: 'image/jpeg' }))
      body.append('farmerId', String(farmer.id))
      const res = await fetch('/api/products/images', { method: 'POST', body })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.url) throw new Error(data?.error ?? '사진을 올리지 못했어요.')
      setPhotos((p) => ({ ...p, [slot]: data.url }))
    } catch (err) {
      setPhotoError(err.message || '사진을 올리지 못했어요. 다시 눌러 주세요.')
    } finally {
      setUploading((u) => ({ ...u, [slot]: false }))
    }
  }
  const removePhoto = (slot) => {
    const next = { ...photos }
    delete next[slot]
    setPhotos(next)
  }

  // ── AI 소개 문구: '채우기'를 누를 때만 부릅니다 ──
  const fillCopy = async () => {
    if (copy && copyMeta?.edited && !window.confirm('직접 고친 소개 문구가 새로 쓰여요. 계속할까요?')) return
    copyRequest.current?.abort()
    const controller = new AbortController()
    copyRequest.current = controller
    const key = copyKey
    setCopyLoading(true)
    setCopyError('')

    const res = await fetch('/api/products/copy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload()),
      signal: controller.signal,
    }).catch(() => null)
    const data = await res?.json().catch(() => null)
    if (controller.signal.aborted) return
    setCopyLoading(false)
    if (!res?.ok || !data?.copy) {
      setCopyError(data?.error ?? 'AI가 문구를 쓰지 못했어요. 잠시 후 다시 눌러 주세요.')
      return
    }
    setCopy(toEditable(data.copy))
    setCopyMeta({ key, sourceHash: data.sourceHash, generatedAt: data.generatedAt, warnings: data.warnings, edited: false })
  }
  const writeCopyMyself = () => {
    setCopy(EMPTY_COPY)
    setCopyMeta({ key: copyKey, warnings: [], edited: true })
  }

  const editCopy = (patch) => {
    setCopy({ ...copy, ...patch })
    setCopyMeta({ ...copyMeta, edited: true })
  }
  const setCopyValue = (key) => (e) => editCopy({ [key]: e.target.value })
  const toggleTag = (tag) => {
    const tags = copy.tags.includes(tag) ? copy.tags.filter((t) => t !== tag) : [...copy.tags, tag].slice(0, MAX_TAGS)
    editCopy({ tags })
  }

  // ── 폼 비우기 · 고치기 ──
  const reset = () => {
    copyRequest.current?.abort()
    setForm(emptyValues())
    setLegal({})
    setDetails({})
    setPhotos({})
    setPhotoError('')
    setTried(false)
    setSaveError('')
    setEditing(null)
    setCopy(null)
    setCopyMeta(null)
    setCopyLoading(false)
    setCopyError('')
  }

  const startEdit = (product) => {
    reset()
    const next = formFrom(product)
    setForm(next.form)
    setLegal(next.legal)
    setDetails(next.details)
    setPhotos(next.photos)
    setCopy(next.copy)
    setCopyMeta(next.copyMeta)
    setEditing(product.id)
    setDone(null)
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  // 저장(작성 중)과 판매 시작을 나눕니다.
  // 법정 표시 항목을 한 번에 다 적기는 어려우므로, 먼저 저장해 두고 나중에 '고치기'로 채웁니다.
  const save = (publish) => async (e) => {
    e.preventDefault()
    setTried(true)
    setSaveError('')
    if (!form.name.trim() || !optionsOk) return
    if (publish && missing.length) return

    setSaving(true)
    const body = payload({
      publish,
      ...(copy && {
        copy: { ...toSaved(copy), sourceHash: copyMeta?.sourceHash, generatedAt: copyMeta?.generatedAt, edited: copyMeta?.edited },
      }),
    })
    const res = await fetch(editing ? `/api/products/${editing}` : '/api/products', {
      method: editing ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).catch(() => null)
    const data = await res?.json().catch(() => null)
    setSaving(false)
    if (!res?.ok || !data?.product) {
      setSaveError(data?.error ?? '저장하지 못했어요. 잠시 후 다시 눌러 주세요.')
      return
    }

    const saved = data.product
    setItems(editing ? items.map((it) => (it.id === saved.id ? saved : it)) : [saved, ...items])
    setDone({
      name: saved.name,
      published: PUBLIC_STATUS.includes(saved.status),
      edited: Boolean(editing),
      slug: saved.slug,
      retired: data.retired ?? 0,
    })
    reset()
  }

  const patchItem = async (id, body) => {
    const res = await fetch(`/api/products/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).catch(() => null)
    const data = await res?.json().catch(() => null)
    if (data?.product) setItems((list) => list.map((it) => (it.id === id ? data.product : it)))
    else window.alert(data?.error ?? '바꾸지 못했어요. 잠시 후 다시 눌러 주세요.')
  }
  // 다시 팔 때는 단위마다 수량이 달라 '고치기'로 엽니다.
  const toggleSoldOut = (item) => (item.status === 'soldout' ? startEdit(item) : patchItem(item.id, { stock: 0 }))
  const removeItem = async (item) => {
    if (!window.confirm(`‘${item.name}’을(를) 지울까요? 되돌릴 수 없어요.`)) return
    const res = await fetch(`/api/products/${item.id}`, { method: 'DELETE' }).catch(() => null)
    if (!res?.ok) {
      window.alert('지우지 못했어요. 잠시 후 다시 눌러 주세요.')
      return
    }
    const data = res.status === 204 ? null : await res.json().catch(() => null)
    if (data?.hidden) {
      // 주문 기록이 있는 상품은 지우지 않고 숨깁니다 (후기·주문 내역 보존)
      setItems((list) => list.map((it) => (it.id === item.id ? { ...it, status: 'hidden' } : it)))
      window.alert('주문 기록이 있어 지우지 않고 숨겼어요. 손님에게는 보이지 않아요.')
    } else {
      setItems((list) => list.filter((it) => it.id !== item.id))
    }
    if (editing === item.id) reset()
  }

  const category = CATEGORIES.find((c) => c.value === form.category)
  const preview = {
    id: 'preview',
    name: form.name.trim() || '상품 이름',
    unit: main && !String(main.amount).trim() ? '' : optionLabel(main ?? { amount: 0, unit: '' }),
    price: toPrice(main?.price),
    image: photos.hero,
    summary: copy?.summary.trim() || '‘AI로 채우기’를 누르면 소개 문구가 들어가요',
  }

  return (
    <div className="mk mk-studio">
      <div className="mk-studio__bar">
        <div className="mk-wrap">
          <strong>윤주(주)농업회사법인 · 생산자 센터</strong>
          <span>
            {farmer.name} 님 · <Link href={`/people/${farmer.id}`}>내 상점 보기 →</Link>
          </span>
        </div>
      </div>

      <div className="mk-wrap mk-studio__layout">
        <nav className="mk-studio__menu" aria-label="생산자 메뉴">
          {MENU.map((m, i) => (
            <Link key={m.label} href={m.href} aria-current={i === 0 ? 'page' : undefined}>
              {m.label}
            </Link>
          ))}
        </nav>

        <div className="mk-studio__main">
          {done && (
            <div className="mk-done" role="status">
              <span className="mk-done__check" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m5 12 5 5L20 7" />
                </svg>
              </span>
              <div className="mk-done__text">
                <strong>{done.edited ? '고친 내용을 저장했어요' : done.published ? '판매를 시작했어요!' : '작성 중으로 저장했어요'}</strong>
                <p>
                  {done.published ? (
                    <>
                      ‘{done.name}’ 상품 페이지가 열렸어요. <Link href={`/products/${done.slug}`}>상품 페이지 보기 →</Link>
                      {done.retired > 0 && ` 뺀 단위 ${done.retired}개는 배송 중인 주문이 있어 판매중단으로 두었어요.`}
                    </>
                  ) : (
                    `‘${done.name}’은(는) 아직 손님에게 보이지 않아요. 아래 목록에서 ‘고치기’로 남은 항목을 채우면 판매를 시작할 수 있어요.`
                  )}
                </p>
              </div>
              <button type="button" className="mk-btn mk-btn--outline" onClick={() => setDone(null)}>
                닫기
              </button>
            </div>
          )}

          <div className="mk-studio__row" ref={formRef}>
            <form className="mk-panel mk-form" onSubmit={save(true)} noValidate>
              <div>
                <h1>{editing ? '상품 고치기' : '새 상품 올리기'}</h1>
                <p className="mk-form__hint">
                  <span className="mk-req">*</span> 표시만 채우면 바로 판매할 수 있어요. 여기 적은 내용만 상품 페이지에 나가요.
                  다 못 채우셨으면 ‘작성 중으로 저장’을 눌러 두고 나중에 이어서 하세요.
                </p>
                {editing && (
                  <button type="button" className="mk-link-btn" onClick={reset}>
                    고치기 그만두고 새 상품 올리기
                  </button>
                )}
              </div>

              <div className="mk-field">
                <span className="mk-field__label" id="sell-category">
                  무엇을 파시나요? <span className="mk-req">*</span>
                </span>
                <div className="mk-choices" role="group" aria-labelledby="sell-category">
                  {CATEGORIES.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      className="mk-choice"
                      aria-pressed={form.category === c.value}
                      onClick={() => setCategory(c.value)}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
                <span className="mk-field__hint">{category?.hint}</span>
              </div>

              <div className="mk-field">
                <span className="mk-field__label">
                  상품 사진 <span className="mk-req">*</span>
                </span>
                <input ref={photoInput} type="file" accept="image/*" onChange={uploadPhoto} hidden />
                <div className="mk-photos">
                  {PHOTO_SLOTS.map((p) => (
                    <div className="mk-photo" key={p.slot}>
                      {photos[p.slot] ? (
                        <>
                          <img src={photos[p.slot]} alt={`${p.label}`} />
                          <button type="button" className="mk-photo__remove" onClick={() => removePhoto(p.slot)} aria-label={`${p.label} 빼기`}>
                            ×
                          </button>
                        </>
                      ) : (
                        <button type="button" className="mk-photo-add" onClick={() => pickPhoto(p.slot)} disabled={uploading[p.slot]}>
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
                            <circle cx="12" cy="13" r="3.5" />
                          </svg>
                          {uploading[p.slot] ? '올리는 중…' : '사진 넣기'}
                        </button>
                      )}
                      <span className="mk-photo__label">{p.label}</span>
                    </div>
                  ))}
                </div>
                {photoError && <span className="mk-field__error">{photoError}</span>}
                <span className="mk-field__hint">1장은 꼭 넣어 주세요. 어느 칸이든 괜찮고, 넣은 사진만 상품 페이지에 보여요.</span>
              </div>

              <div className="mk-field">
                <label htmlFor="sell-name">
                  상품 이름 <span className="mk-req">*</span>
                </label>
                <input
                  id="sell-name"
                  value={form.name}
                  onChange={set('name')}
                  placeholder="예) 성환 배"
                  maxLength={40}
                  aria-invalid={nameError}
                  aria-describedby={nameError ? 'sell-name-error' : undefined}
                />
                {nameError && (
                  <span id="sell-name-error" className="mk-field__error">
                    상품 이름을 적어 주세요.
                  </span>
                )}
              </div>

              <OptionsEditor
                category={form.category}
                options={form.options}
                onChange={(options) => setForm({ ...form, options })}
                tried={tried}
              />

              <div className="mk-field">
                <label htmlFor="sell-harvest-note">수확·선별 방식</label>
                <input
                  id="sell-harvest-note"
                  value={form.harvest_note}
                  onChange={set('harvest_note')}
                  placeholder="예) 발송 당일 아침 수확"
                />
              </div>

              {/* 손님에게 보일 소개 문구는 AI가 씁니다. 판매자는 사실만 적습니다.
                  홍보 문구를 그대로 받으면 과장이 그대로 올라가기 때문입니다.
                  예전의 '알려줄 점'은 이 메모와 겹쳐서 합쳤습니다. (가공식품의 알레르기 표시는 아래에 따로 있음) */}
              <div className="mk-field">
                <label htmlFor="sell-note">상품 메모 · 손님께 알려줄 점</label>
                <textarea
                  id="sell-note"
                  rows={4}
                  maxLength={800}
                  value={form.seller_note}
                  onChange={set('seller_note')}
                  placeholder="예) 올해는 비가 적어 당도가 높음. 봉지 씌워 키워 껍질이 깨끗함. 받으시면 바로 냉장고에 넣어 주세요"
                />
                <span className="mk-field__hint">편하게 적어 주세요. AI가 이 메모로 손님에게 보일 소개를 써요.</span>
              </div>

              {/* 가공식품만 포장에 표시사항 표가 있습니다. 농산물에는 없어서 띄우지 않습니다. */}
              {form.category === 'base' && <LabelScanner onRead={applyScan} />}

              {/* 법정 표시 항목을 접어 두지 않고 그대로 펼칩니다.
                  숨겨 두면 '어디에 있는지 찾는' 단계가 하나 더 생겨서,
                  익숙하지 않은 분들이 판매 시작을 못 하고 막힙니다. */}
              {fields.map((f) => (
                <div className="mk-field" key={f.key}>
                  <label htmlFor={`legal-${f.key}`}>
                    {f.label} {f.required && <span className="mk-req">*</span>}
                  </label>
                  {f.choices ? (
                    <div className="mk-choices" role="group" aria-label={f.label}>
                      {f.choices.map((c) => (
                        <button
                          key={c}
                          type="button"
                          className="mk-choice"
                          aria-pressed={legal[f.key] === c}
                          onClick={() => setLegal({ ...legal, [f.key]: c })}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                  ) : f.textarea ? (
                    <textarea
                      id={`legal-${f.key}`}
                      rows={2}
                      value={legal[f.key] ?? ''}
                      onChange={setLegalValue(f.key)}
                      placeholder={f.placeholder}
                    />
                  ) : (
                    <input
                      id={`legal-${f.key}`}
                      type="text"
                      value={legal[f.key] ?? ''}
                      onChange={setLegalValue(f.key)}
                      placeholder={f.placeholder}
                    />
                  )}
                  {f.hint && <span className="mk-field__hint">{f.hint}</span>}
                </div>
              ))}

              {/* 상품 페이지의 '상품 정보'에 그대로 나가는 선택 항목입니다. 비우면 상품 페이지에서 빠집니다. */}
              <details className="mk-more" open={extraFields.some((f) => details[f.key])}>
                <summary>상품 페이지에 더 보여 줄 정보 (선택)</summary>
                {extraFields.map((f) =>
                  f.choices ? (
                    <ChoiceInput
                      key={f.key}
                      id={`detail-${f.key}`}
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
                      <label htmlFor={`detail-${f.key}`}>{f.label}</label>
                      <input
                        id={`detail-${f.key}`}
                        value={details[f.key] ?? ''}
                        onChange={(e) => setDetail(f.key)(e.target.value)}
                        placeholder={f.placeholder}
                      />
                      {f.hint && <span className="mk-field__hint">{f.hint}</span>}
                    </div>
                  ),
                )}
              </details>

              {/* AI(Claude Sonnet)는 '채우기'를 누를 때만 돕니다. 생산자가 보고 고친 그대로 저장됩니다.
                  법정 표시 항목은 AI가 채우지 않습니다. 틀리면 법 위반이라 생산자가 직접 적어야 합니다. */}
              <section className="mk-ai" aria-labelledby="ai-copy-title" aria-busy={copyLoading}>
                <div className="mk-ai__head">
                  <div>
                    <strong id="ai-copy-title">손님에게 보일 소개</strong>
                    <p>위 내용을 다 적고 ‘AI로 채우기’를 누르면 소개 문구·태그·제철을 채워 드려요. 읽어 보고 고쳐 주세요.</p>
                  </div>
                  <button
                    type="button"
                    className="mk-btn mk-btn--outline"
                    disabled={copyLoading || !form.name.trim() || !optionsOk}
                    onClick={fillCopy}
                  >
                    {copy ? 'AI로 다시 쓰기' : 'AI로 채우기'}
                  </button>
                </div>
                {!copy && !copyLoading && (
                  <button type="button" className="mk-link-btn" onClick={writeCopyMyself}>
                    AI 없이 직접 쓰기
                  </button>
                )}

                {copyLoading && (
                  <p className="mk-ai__status" role="status">
                    AI가 소개 문구를 쓰고 있어요. 10초쯤 걸려요…
                  </p>
                )}
                {copyError && (
                  <p className="mk-field__error" role="alert">
                    {copyError}
                  </p>
                )}
                {copyStale && !copyLoading && (
                  <p className="mk-field__hint">위 내용을 바꾸셨어요. 소개에도 반영하려면 ‘AI로 다시 쓰기’를 누르거나 직접 고쳐 주세요.</p>
                )}
                {copyMeta?.warnings?.length > 0 && (
                  <ul className="mk-ai__warn">
                    {copyMeta.warnings.map((w) => (
                      <li key={`${w.field}-${w.type}-${w.text}`}>{w.message}</li>
                    ))}
                  </ul>
                )}

                {copy && (
                  <>
                    <div className="mk-field">
                      <label htmlFor="copy-summary">한 줄 소개</label>
                      <input id="copy-summary" maxLength={40} value={copy.summary} onChange={setCopyValue('summary')} />
                      <span className="mk-field__hint">상품 목록 카드에 보여요. 40자까지</span>
                    </div>
                    <div className="mk-field">
                      <label htmlFor="copy-description">상품 설명</label>
                      <textarea id="copy-description" rows={6} value={copy.description} onChange={setCopyValue('description')} />
                      <span className="mk-field__hint">줄을 바꾸면 문단이 나뉘어요.</span>
                    </div>
                    <div className="mk-field">
                      <label htmlFor="copy-taste">맛·특징</label>
                      <input id="copy-taste" maxLength={80} value={copy.taste} onChange={setCopyValue('taste')} />
                    </div>
                    <div className="mk-field">
                      <label htmlFor="copy-storage-tip">보관 팁</label>
                      <textarea id="copy-storage-tip" rows={2} maxLength={120} value={copy.storage_tip} onChange={setCopyValue('storage_tip')} />
                    </div>
                    <div className="mk-field">
                      <label htmlFor="copy-dishes">이렇게 드세요</label>
                      <input id="copy-dishes" value={copy.dishes} onChange={setCopyValue('dishes')} />
                      <span className="mk-field__hint">쉼표(,)로 나눠 3개까지</span>
                    </div>
                    <div className="mk-field">
                      <span className="mk-field__label" id="copy-tags">
                        태그 ({copy.tags.length}/{MAX_TAGS})
                      </span>
                      <div className="mk-choices" role="group" aria-labelledby="copy-tags">
                        {tagsFor(form.category).map((t) => (
                          <button
                            key={t}
                            type="button"
                            className="mk-choice"
                            aria-pressed={copy.tags.includes(t)}
                            disabled={!copy.tags.includes(t) && copy.tags.length >= MAX_TAGS}
                            onClick={() => toggleTag(t)}
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                      <span className="mk-field__hint">상품 페이지에 보이고, 상추봇이 상품을 추천할 때 써요.</span>
                    </div>
                    {form.category !== 'base' && (
                      <>
                        <div className="mk-field">
                          <label htmlFor="copy-season">제철</label>
                          <input id="copy-season" maxLength={20} value={copy.season} onChange={setCopyValue('season')} placeholder="예) 9월 ~ 11월" />
                          <span className="mk-field__hint">상추봇이 ‘제철 상품’을 고를 때 써요.</span>
                        </div>
                        <div className="mk-field">
                          <span className="mk-field__label" id="copy-produce">
                            시세 비교할 농산물
                          </span>
                          <div className="mk-choices" role="group" aria-labelledby="copy-produce">
                            {[...MARKET_ITEMS.map((m) => m.produce), null].map((p) => (
                              <button
                                key={p ?? 'none'}
                                type="button"
                                className="mk-choice"
                                aria-pressed={copy.produce_item === p}
                                onClick={() => editCopy({ produce_item: p })}
                              >
                                {p ?? '해당 없음'}
                              </button>
                            ))}
                          </div>
                          <span className="mk-field__hint">상품 페이지에 시장 소매가(KAMIS)를 함께 보여 줘요.</span>
                        </div>
                      </>
                    )}
                  </>
                )}
              </section>

              {/* 판매자 정보에서 가져온 값. 다시 묻지 않고 '이렇게 들어간다'만 보여줍니다. */}
              <div className="mk-legal">
                <p className="mk-field__hint">
                  아래는 <Link href="/seller/settings">판매자 정보</Link>에서 가져왔어요. 그대로 들어갑니다.
                </p>
                <dl className="mk-dl">
                  {INHERITED_FIELDS.map((f) => (
                    <div key={f.key}>
                      <dt>{f.label}</dt>
                      <dd>{inherited[f.key] || <em>아직 비어 있어요</em>}</dd>
                    </div>
                  ))}
                </dl>
              </div>

              {tried && missing.length > 0 && (
                <p className="mk-field__error" role="alert">
                  판매를 시작하려면 이 항목이 필요해요: {missing.join(', ')}
                </p>
              )}
              {saveError && (
                <p className="mk-field__error" role="alert">
                  {saveError}
                </p>
              )}

              <div className="mk-form__actions">
                <button type="button" className="mk-btn mk-btn--outline" onClick={save(false)} disabled={saving}>
                  작성 중으로 저장
                </button>
                <button type="submit" className="mk-btn mk-btn--green mk-submit" disabled={!canPublish || saving}>
                  {saving ? '저장하는 중…' : editing ? '고친 내용으로 판매하기' : '판매 시작하기'}
                </button>
              </div>
            </form>

            <aside className="mk-preview" aria-label="구매자 화면 미리보기">
              <span className="mk-preview__label">구매자에게 이렇게 보여요</span>
              <MarketCard product={preview} farmer={farmer} href={null} />
            </aside>
          </div>

          <section className="mk-panel" id="mine">
            <h2>내 상품</h2>
            <p className="mk-form__hint">다 팔리면 ‘품절로 바꾸기’만 누르세요. 내용을 바꾸려면 ‘고치기’를 누르세요.</p>
            {items.length === 0 ? (
              <p className="mk-field__hint">아직 올린 상품이 없어요.</p>
            ) : (
              <ul className="mk-mine">
                {items.map((it) => {
                  const draft = it.status === 'draft'
                  const hidden = it.status === 'hidden'
                  const soldOut = it.status === 'soldout'
                  const units = it.options?.length ? it.options.map((o) => o.label).join(' · ') : it.unit
                  const lowest = it.options?.length ? Math.min(...it.options.map((o) => o.price)) : it.price
                  const image = it.images?.[0]?.url
                  return (
                    <li key={it.id}>
                      {image ? <img src={image} alt="" /> : <span className="mk-mine__noimg" aria-hidden="true" />}
                      <span className="mk-mine__info">
                        <strong>{it.name}</strong>
                        <span>
                          {units} · {formatPrice(lowest)}
                          {it.options?.length > 1 && '~'} ·{' '}
                          {draft ? '작성 중 · 손님에게 안 보임' : hidden ? '숨김' : soldOut ? '품절' : `판매 중 · ${it.stock}개 남음`}
                        </span>
                      </span>
                      <span className="mk-mine__actions">
                        {!draft && !hidden && (
                          <Link className="mk-btn mk-btn--outline" href={`/products/${it.slug}`}>
                            상품 페이지
                          </Link>
                        )}
                        <button type="button" className="mk-btn mk-btn--outline" onClick={() => startEdit(it)}>
                          고치기
                        </button>
                        {!draft && !hidden && (
                          <button type="button" className={`mk-btn ${soldOut ? 'mk-btn--lime' : 'mk-btn--dark'}`} onClick={() => toggleSoldOut(it)}>
                            {soldOut ? '다시 팔기' : '품절로 바꾸기'}
                          </button>
                        )}
                        <button type="button" className="mk-link-btn" onClick={() => removeItem(it)}>
                          지우기
                        </button>
                      </span>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
