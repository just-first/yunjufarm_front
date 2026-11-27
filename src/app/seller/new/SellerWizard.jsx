'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import Link from 'next/link'
import SellerBar from '../SellerBar.jsx'
import ProductDetailView from '@/app/products/[id]/ProductDetailView.jsx'
import { INHERITED_FIELDS, inheritedValues } from '@/data/sellerProfile.js'
import { MARKET_GROUPS, MARKET_ITEMS } from '@/data/marketItems.js'
import { SHOW_MARKET_PRICE } from '@/lib/prices/visibility.js'
import LabelScanner from '../LabelScanner.jsx'
import BrixCertificate from '../BrixCertificate.jsx'
import OptionsEditor from '../OptionsEditor.jsx'
import ProductPreview from '../ProductPreview.jsx'
import VoiceButton from '../VoiceButton.jsx'
import AiDraft from './AiDraft.jsx'
import PhotoCards, { PhotoSlot } from './PhotoCards.jsx'
import SeasonPicker from '../SeasonPicker.jsx'
import useDraftPhotos from './useDraftPhotos.js'
import { droppedMessage, readVoice } from './readVoice.js'
import { MAX_CARDS, cardsFrom, cardsToPage, hiddenCards, newCard, normalizeHero, placementOf } from './cards.js'
import { shrinkDetailImage, shrinkImage } from '../image.js'
import { previewPage } from '../productPreview.js'
import { EMPTY_COPY, formFrom, toEditable, toSaved } from '../editForm.js'
import {
  DIFFICULTIES,
  DISH_MAX,
  MAX_RECIPES,
  dishesOf,
  emptyRecipe,
  linesOf,
  recipeKeyOf,
  recipeToEditable,
  recipeToSaved,
  withDish,
} from '../recipeForm.js'
import {
  BLOCK_TEXT_MAX,
  BLOCK_TITLE_MAX,
  BLOCK_TOPICS,
  BRIX_MAX,
  CATEGORIES,
  DETAIL_IMAGE_SLOT,
  MILLED_ON_ORDER,
  PRODUCE_KINDS,
  TAX_TYPES,
  baseOfUnit,
  detailFields,
  emptyOption,
  emptyValues,
  isRice,
  legalFields,
  missingKindFields,
  missingLegal,
  optionLabel,
  optionsValid,
  parseLabel,
  tagsFor,
  taxHint,
  unitBases,
  yearChoices,
} from '../productForm.js'
import { LoadingOverlay, Spinner } from '@/components/Progress.jsx'
import { uploadImage } from '../uploadImage.js'

// 단계별 상품 등록·고치기(디자인 A). 왼쪽은 한 단계씩 질문, 오른쪽은 실제 상품 상세페이지(ProductDetailView)를
// 저장 전 값으로 그려 스크롤을 따라오게 둡니다. 지금 단계에 해당하는 영역은 wizard.css가 강조합니다.
//
// 만드는 방식은 둘입니다. 결과는 둘 다 같은 '사진+글 카드'(cards.js)이고, 카드는 1단계에서 고칩니다.
//   - AI로 한 번에(mode 'ai'): 사진 여러 장 + 말 한마디 → 버튼 하나로 칸·카드·소개 문구·레시피 초안 (AiDraft, runDraft)
//   - 직접 하나씩(mode 'manual'): 카드마다 사진 1장 + 글을 직접 채웁니다. AI를 부르지 않습니다.
//     (마이크 받아쓰기는 브라우저 기능이라 남깁니다. 레시피는 직접 쓰거나 저장된 레시피에서 고릅니다.)
//
// 사진·AI 문구·레시피·저장은 상품 관리(SellerStudio)와 같은 API
// (/api/products/images · /api/products/copy · /api/products/recipes · /api/products)를 씁니다.
//
// product: 고치기(/seller/edit/[id]). 저장된 상품을 불러와 아무 단계로나 가서 고치고 PUT으로 저장합니다.
//
// demo: 로그인 없이 보는 데모(/demo/seller-new). API를 부르지 않습니다 — 사진은 브라우저 안에서만 보이고,
// AI 문구는 예시로 만들고, 저장은 하지 않습니다.

const STEPS = [
  { key: 'photo', label: '사진·글', title: '사진과 글', desc: '' },
  { key: 'basic', label: '이름·가격', title: '이름과 가격', desc: '판매 단위별 가격·수량' },
  { key: 'story', label: '소개·레시피', title: '소개와 레시피', desc: '', optional: true },
  { key: 'keep', label: '보관·배송', title: '보관과 배송', desc: '보관법 필수 · 나머지 선택', optional: true },
  { key: 'check', label: '최종 확인', title: '최종 확인', desc: '법정 표시 항목 · 빠진 곳' },
]
const STEP_OF = Object.fromEntries(STEPS.map((s, i) => [s.key, i]))

// '말로 한 번에 채우기'로 채운 칸 → 확인 목록에 보일 이름, 고치러 갈 단계·작성칸
const VOICE_FIELDS = {
  category: { label: '상품 종류', step: 'photo', field: '#sw-category', show: (v) => CATEGORIES.find((c) => c.value === v)?.label },
  kind: { label: '농산물 종류', step: 'photo', field: '#sw-kind', show: (v) => PRODUCE_KINDS.find((k) => k.value === v)?.label },
  name: { label: '상품 이름', step: 'basic', field: '#sw-name' },
  variety: { label: '품종', step: 'keep', field: '#sw-variety' },
  brix: { label: '당도', step: 'keep', field: '#sw-brix', show: (v) => `${v}브릭스` },
  production_year: { label: '생산연도', step: 'keep', field: '#sw-year', show: (v) => `${v}년산` },
  harvest_note: { label: '수확·선별 방식', step: 'story', field: '#sw-harvest' },
  seller_note: { label: '상품 특징', step: 'story', field: '#sw-note', show: (v) => (v.length > 40 ? `${v.slice(0, 40)}…` : v) },
}
// 법으로 알려야 하는 항목은 들은 값을 바로 넣지 않고 생산자가 '맞아요'를 눌러야 넣습니다.
const VOICE_LEGAL = {
  storage_type: { label: '보관 방법', show: (v) => v },
  milled_on: { label: '도정일', show: (v) => v },
}
// 무게·가격이 말로 채운 그대로인지 비교할 때 씁니다.
const optionKey = (options) => JSON.stringify(options.map((o) => [String(o.amount), o.unit, String(o.price).replace(/[^0-9]/g, '')]))
const wonText = (price) => `${Number(String(price).replace(/[^0-9]/g, '') || 0).toLocaleString('ko-KR')}원`

// 미리보기에서 단계마다 보여 줄 곳. 처음 보이는 영역으로 스크롤합니다.
const FOCUS = {
  photo: '.gallery',
  basic: '.detail__info',
  story: '#desc',
  keep: '#shipping',
  check: '#notice',
}

// 모바일 미리보기에서 누른 영역 → 고칠 단계와 작성칸. 안쪽 영역(요약·태그·사양·상세 이미지)을 먼저 적습니다.
// field가 없으면 그 단계 맨 위로 갑니다.
const EDIT_TARGETS = [
  { selector: '.detail-blocks', step: 'photo', field: '#sw-cards' },
  { selector: '.detail__summary', step: 'story', field: '#sw-summary' },
  { selector: '.tags', step: 'story', field: '#sw-tags' },
  { selector: '.detail__specs', step: 'keep' },
  { selector: '.detail-long', step: 'photo' },
  { selector: '.gallery', step: 'photo', field: '#sw-cards' },
  { selector: '.detail__info', step: 'basic', field: '#sw-name' },
  { selector: '#desc', step: 'story', field: '#sw-description' },
  { selector: '#shipping', step: 'keep' },
  { selector: '#shelf', step: 'keep' },
  { selector: '#notice', step: 'check' },
]

// 미리보기는 데스크톱 상세페이지 폭으로 그린 뒤 패널 폭에 맞춰 줄입니다.
const PAGE_WIDTH = 1120
const MAX_TAGS = 5

const PUBLIC_STATUS = ['active', 'soldout']
const toPrice = (text) => Number(String(text).replace(/[^0-9]/g, '')) || 0

// 'AI로 문구 다듬기' 시안용 예시. 실제로는 /api/products/copy가 판매자 메모로 씁니다.
function demoCopy(form) {
  const name = form.name.trim() || '이 상품'
  const note = form.seller_note.trim().replace(/\s+/g, ' ')
  const first = note.split(/(?<=[.!?요다])\s/)[0] ?? ''
  const tags = tagsFor(form.category, { name: form.name }).slice(0, 3)
  return {
    summary: (first || `정성껏 길러 보내는 ${name}`).slice(0, 40),
    // 실제 AI처럼 한두 문장만 씁니다. (productCopy.js AI_DESCRIPTION)
    description: (note || `${name}을(를) 생산자가 직접 골라 보내 드려요.`).slice(0, 120),
    taste: note ? note.slice(0, 80) : '',
    storage_tip: '받으시면 바로 냉장 보관하시고, 드시기 전에 씻어 주세요.',
    dishes: form.category === 'base' ? '' : '그대로, 샐러드',
    tags,
    seo_description: `${name} 산지 직송`,
    season: '',
    produce_item: null,
  }
}

// 시안용 예시 레시피. 실제로는 /api/products/recipes가 씁니다.
const demoRecipe = (dish, form) => ({
  title: dish,
  summary: `${form.name.trim() || '이 상품'}으로 간단히 만드는 ${dish}`,
  cook_minutes: 10,
  difficulty: '쉬움',
  ingredients: [{ name: form.name.trim() || '이 상품', amount: '적당량' }],
  steps: ['깨끗이 씻어 물기를 빼요.', '먹기 좋은 크기로 손질해 담아요.'],
})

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

const EyeIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
)

// 데모의 AI 초안 카드 글. 실제로는 /api/products/photo-layout이 사진을 보고 씁니다.
const nowIso = () => new Date().toISOString()

const demoCardText = (i) =>
  i === 0 ? { title: '', text: '' } : { title: BLOCK_TOPICS[(i - 1) % BLOCK_TOPICS.length], text: '(시안) 실제로는 AI가 사진과 말씀을 보고 이 자리에 짧은 글을 써요.' }

export default function SellerWizard({ farmer, profile, product = null, demo = false }) {
  const editing = product?.id ?? null
  const [initial] = useState(() => (product ? formFrom(product) : null))
  const [step, setStep] = useState(0)
  const [form, setForm] = useState(() => initial?.form ?? emptyValues())
  const [legal, setLegal] = useState(initial?.legal ?? {})
  const [details, setDetails] = useState(initial?.details ?? {})
  // 만드는 방식: 'ai' | 'manual'. 새 상품은 처음에 고릅니다. 고칠 때는 AI 문구가 있던 상품이면 'ai'입니다.
  const [mode, setMode] = useState(() => (initial ? (initial.copyMeta?.generatedAt ? 'ai' : 'manual') : null))
  // 사진+글 카드. 갤러리 사진과 사진·글 블록은 카드에서 만듭니다(cardsToPage).
  const [cards, setCardsRaw] = useState(() => (initial ? cardsFrom(initial.photos, initial.form.blocks) : []))
  // 카드 밖의 사진은 긴 상세 이미지 하나뿐입니다.
  const [photos, setPhotos] = useState(() => (initial?.photos?.[DETAIL_IMAGE_SLOT] ? { [DETAIL_IMAGE_SLOT]: initial.photos[DETAIL_IMAGE_SLOT] } : {}))
  const [uploading, setUploading] = useState({})
  const [photoError, setPhotoError] = useState(null) // { slot, message }
  // 말로 채운 결과 { values: 채운 칸의 값, options: 채운 무게·가격(optionKey) | null, checked: 무게·가격 확인, suggest: 법정 항목 제안 }
  const [voice, setVoice] = useState(null)
  // AI가 채운 소개 문구. meta: { sourceHash, generatedAt, warnings, edited }
  const [copy, setCopy] = useState(initial?.copy ?? null)
  const [copyMeta, setCopyMeta] = useState(initial?.copyMeta ?? null)
  const [copyLoading, setCopyLoading] = useState(false)
  const [copyError, setCopyError] = useState('')
  const copyRequest = useRef(null)
  // AI 레시피: '이렇게 드세요' 요리마다 하나. 화면에서는 보기·다시 쓰기만 합니다.
  // savedRecipeTitles: 고치기로 불러온 저장된 레시피 — 요리를 빼고 저장하면 DB에서도 지웁니다.
  const [recipes, setRecipes] = useState([])
  const [savedRecipeTitles, setSavedRecipeTitles] = useState([])
  const [recipeLoading, setRecipeLoading] = useState(Boolean(editing))
  const [recipeWriting, setRecipeWriting] = useState([]) // 지금 쓰고 있는 요리 이름
  const [recipeError, setRecipeError] = useState('')
  const recipeRequest = useRef(null)
  const [savedList, setSavedList] = useState(null) // '저장된 레시피에서 고르기' { loading } | { error } | { key, recipes }
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [done, setDone] = useState(null)
  const [saved, setSaved] = useState(null) // 데모: 누른 버튼만 기억합니다 ('draft' | 'publish')
  const [previewing, setPreviewing] = useState(false)
  const closePreview = useCallback(() => setPreviewing(false), [setPreviewing])
  const [jump, setJump] = useState(null) // 미리보기에서 고르고 온 작성칸 { step, field }
  const photoInput = useRef(null)
  const photoSlot = useRef(null)
  const panel = useRef(null)
  // 'AI로 한 번에'에 적어 둔 이야기. 단계를 오가며 칸이 다시 그려져도 남깁니다.
  const draftText = useRef('')
  const [zoom, setZoom] = useState(0.5)
  const draft = useDraftPhotos({ demo, farmerId: farmer.id })
  // 마지막 AI 초안 { running, stages: { read|photos|copy: {state, msg} }, excluded: [후보 사진 id] }
  const [draftRun, setDraftRun] = useState(null)
  const [draftOpen, setDraftOpen] = useState(!initial)

  const current = STEPS[step]
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })
  const setCategory = (category) => {
    const allowed = unitBases(category).map((b) => b.value)
    const options = allowed.includes(baseOfUnit(form.options[0]?.unit))
      ? form.options
      : form.options.map((o) => ({ ...o, unit: emptyOption('weight').unit }))
    setForm({ ...form, category, options, kind: category === 'produce' ? form.kind : '' })
  }
  // 말로 적은 문장을 칸 끝에 붙입니다.
  const appendText = (key, max) => (text) =>
    setForm((prev) => ({ ...prev, [key]: [prev[key].trim(), text].filter(Boolean).join(' ').slice(0, max) }))
  // ── 사진+글 카드 ── (★대표는 늘 사진이 있는 카드 하나)
  const setCards = (fn) => setCardsRaw((prev) => normalizeHero(fn(prev)))
  // patch: 값 또는 (카드) => 값. 마이크처럼 늦게 오는 글은 함수로 받아 최신 카드에 붙입니다.
  const setCard = (id, patch) => setCards((list) => list.map((c) => (c.id === id ? { ...c, ...(typeof patch === 'function' ? patch(c) : patch) } : c)))
  const addCard = (patch) => setCards((list) => (list.length < MAX_CARDS ? [...list, newCard(patch)] : list))
  // 데모 사진은 브라우저 주소(blob:)라 빼면 놓아 줍니다. (AI 후보 사진 주소는 후보 칸이 놓아 줍니다)
  const dropUrl = (url) => {
    if (demo && url?.startsWith('blob:') && !draft.ownsUrl(url)) URL.revokeObjectURL(url)
  }
  const removeCard = (card) => {
    dropUrl(card.image)
    setCards((list) => list.filter((c) => c.id !== card.id))
  }
  const removeCardImage = (card) => {
    dropUrl(card.image)
    setCard(card.id, { image: '', hero: false })
  }
  const setHero = (id) => setCards((list) => list.map((c) => ({ ...c, hero: c.id === id })))
  const moveCard = (id, d) =>
    setCards((list) => {
      const next = [...list]
      const i = next.findIndex((c) => c.id === id)
      const j = i + d
      if (i < 0 || j < 0 || j >= next.length) return list
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })
  const pageData = cardsToPage(cards)
  const hidden = hiddenCards(cards)
  const setLegalValue = (key) => (value) => setLegal({ ...legal, [key]: value })
  // 가공식품 표시사항 사진에서 읽은 값을 넣습니다. 이름·무게는 2단계 칸, 나머지는 법정 항목 칸입니다.
  const applyScan = (fields) => {
    const { name, net_weight: netWeight, ...rest } = fields
    const weight = parseLabel(netWeight)
    setForm((prev) => {
      const [first, ...others] = prev.options
      // 첫 단위의 양이 비어 있을 때만 표시사항의 내용량(1.9kg 등)으로 채웁니다.
      const fill = baseOfUnit(weight.unit) && first && !String(first.amount).trim()
      return {
        ...prev,
        ...(name && !prev.name.trim() && { name }),
        ...(fill && { options: [{ ...first, amount: weight.amount, unit: weight.unit }, ...others] }),
      }
    })
    const keys = legalFields('base').map((f) => f.key)
    setLegal((prev) => ({ ...prev, ...Object.fromEntries(Object.entries(rest).filter(([k]) => keys.includes(k))) }))
  }
  const setDetail = (key) => (value) => setDetails({ ...details, [key]: value })

  // ── 말로 한 번에 채우기 ──
  // 들은 칸만 채웁니다. 이미 적어 둔 상품 특징에는 뒤에 붙입니다. 법정 항목(보관 방법·도정일)은 suggest로만 둡니다.
  // AI 답을 기다리는 사이 생산자가 다른 칸(사진·글 블록 등)을 고칠 수 있어, 답이 온 시점의 최신 값(prev)에 덧붙입니다.
  const voiceForm = (prev, fields) => {
    const { options: said = [], category, ...rest } = fields
    const cat = category || prev.category
    const next = { ...prev, category: cat, kind: cat === 'produce' ? prev.kind : '' }
    if (!unitBases(cat).some((b) => b.value === baseOfUnit(next.options[0]?.unit))) {
      next.options = next.options.map((o) => ({ ...o, unit: emptyOption('weight').unit }))
    }
    const values = category ? { category: cat } : {}
    for (const key of Object.keys(VOICE_FIELDS)) {
      if (key === 'category' || key === 'storage_type' || key === 'milled_on' || !rest[key]) continue
      if (key === 'kind' && cat !== 'produce') continue
      next[key] = key === 'seller_note' && prev.seller_note.trim() ? `${prev.seller_note.trim()} ${rest[key]}`.slice(0, 800) : rest[key]
      values[key] = next[key]
    }
    if (said.length) {
      next.options = said.map((o) => ({
        ...emptyOption(baseOfUnit(o.unit) ?? 'weight'),
        amount: o.amount,
        unit: o.unit,
        price: o.price ? String(o.price) : '',
        note: o.note ?? '',
      }))
    }
    return { next, values }
  }
  const applyVoice = (fields) => {
    const { options: said = [], storage_type: storageType, milled_on: milledOn, category } = fields
    const cat = category || form.category
    const { next, values } = voiceForm(form, fields)
    setForm((prev) => voiceForm(prev, fields).next)
    const suggest = Object.fromEntries(
      Object.entries({ storage_type: storageType, milled_on: cat === 'produce' ? milledOn : '' }).filter(([, v]) => v),
    )
    setVoice({ values, options: said.length ? optionKey(next.options) : null, checked: false, suggest })
  }
  // 무게·가격: '맞아요'를 눌렀거나 생산자가 직접 고쳤으면 확인된 것으로 봅니다.
  const voicePriceOpen = Boolean(voice?.options) && !voice.checked && optionKey(form.options) === voice.options
  const acceptSuggest = (key) => {
    const value = voice.suggest[key]
    if (key === 'milled_on') setForm((prev) => ({ ...prev, milled_on: value }))
    else setLegal((prev) => ({ ...prev, [key]: value }))
    setVoice((prev) => ({ ...prev, suggest: Object.fromEntries(Object.entries(prev.suggest).filter(([k]) => k !== key)) }))
  }
  const dropSuggest = (key) =>
    setVoice((prev) => ({ ...prev, suggest: Object.fromEntries(Object.entries(prev.suggest).filter(([k]) => k !== key)) }))

  // 보관법(storage_type)은 4단계, 나머지 법정 항목은 5단계에서 묻습니다.
  const fields = legalFields(form.category)
  const keepField = fields.find((f) => f.key === 'storage_type')
  const checkFields = fields.filter((f) => f.key !== 'storage_type')
  const extraFields = detailFields(form.category)
  const inherited = inheritedValues(profile, farmer)
  const optionsOk = optionsValid(form.options)
  const hasPhoto = Object.keys(pageData.photos).length > 0
  const produce = form.category === 'produce'
  const grain = produce && form.kind === 'grain'

  // 빠진 필수 항목은 다음 단계로 넘어가는 걸 막지 않고, 최종 확인에서 모아 보여 줍니다.
  const missing = [
    !hasPhoto && { label: '맨 위 상품 사진 1장', step: 'photo' },
    !form.name.trim() && { label: '상품 이름', step: 'basic' },
    !optionsOk && { label: '판매 단위의 양·가격', step: 'basic' },
    produce && !form.kind && { label: '농산물 종류 (과일·채소·곡류)', step: 'photo' },
    ...missingLegal(form.category, legal).map((label) => ({ label, step: label === keepField?.label ? 'keep' : 'check' })),
    ...missingKindFields(form).map((label) => ({ label, step: 'keep' })),
    voicePriceOpen && { label: '말로 채운 무게·가격 확인', step: 'basic' },
  ].filter(Boolean)

  const go = (i) => {
    setSaved(null)
    setSaveError('')
    setStep(Math.min(Math.max(i, 0), STEPS.length - 1))
  }

  // 미리보기에서 영역을 누르면: 미리보기를 닫고 그 단계로 가서 작성칸을 보여 줍니다.
  const editFromPreview = (target) => {
    setPreviewing(false)
    go(STEP_OF[target.step])
    setJump({ ...target, at: Date.now() })
  }

  useEffect(() => {
    if (!jump) return
    const field = jump.field && document.querySelector(jump.field)
    const el = field?.closest('.mk-field') ?? field ?? document.querySelector('.sw-ask')
    if (!el) return
    el.scrollIntoView({ behavior: 'smooth', block: field ? 'center' : 'start' })
    el.classList.add('sw-jump')
    const timer = setTimeout(() => el.classList.remove('sw-jump'), 1800)
    return () => clearTimeout(timer)
  }, [jump])

  useEffect(() => {
    if (!voice) return
    const marked = Object.entries(VOICE_FIELDS)
      .filter(([key]) => voice.values[key] !== undefined && String(form[key]) === String(voice.values[key]))
      .map(([, f]) => document.querySelector(f.field)?.closest('.mk-field'))
      .filter(Boolean)
    marked.forEach((el) => el.classList.add('sw-voiced'))
    return () => marked.forEach((el) => el.classList.remove('sw-voiced'))
  }, [voice, form, step])

  // 저장·AI 요청에 보낼 값. 갤러리 사진·블록은 카드에서 만듭니다.
  // base: AI 초안처럼 setForm이 아직 반영되기 전의 값으로 보낼 때 넘깁니다.
  const payload = (extra = {}, base = form) => ({
    ...base,
    blocks: pageData.blocks,
    options: base.options.map((o) => ({ ...o, price: toPrice(o.price), stock: toPrice(o.stock) })),
    legal,
    details,
    images: Object.entries({ ...pageData.photos, ...photos }).map(([slot, url]) => ({ slot, url })),
    farmerId: farmer.id,
    ...extra,
  })

  // ── 사진 (데모: 올리지 않고 이 브라우저 안에서만 보여 줍니다) ──
  // slot: 'card:<카드 id>' 또는 상세 이미지('detail')
  const pickPhoto = (slot) => {
    photoSlot.current = slot
    photoInput.current?.click()
  }
  const putPhoto = async (slot, file) => {
    const cardId = slot.startsWith('card:') ? slot.slice(5) : null
    const put = (url) => (cardId ? setCard(cardId, { image: url }) : setPhotos((p) => ({ ...p, [slot]: url })))
    if (demo) {
      dropUrl(cardId ? cards.find((c) => c.id === cardId)?.image : photos[slot])
      put(URL.createObjectURL(file))
      return
    }
    setPhotoError(null)
    // { progress: null } = 사진 줄이는 중(준비 중), 0~1 = 올린 양. 사진 칸에 진행 막대로 보입니다.
    setUploading((u) => ({ ...u, [slot]: { progress: null } }))
    try {
      const blob = await (slot === DETAIL_IMAGE_SLOT ? shrinkDetailImage(file) : shrinkImage(file))
      const url = await uploadImage({
        blob,
        farmerId: farmer.id,
        onProgress: (progress) => setUploading((u) => ({ ...u, [slot]: { progress } })),
      })
      put(url)
    } catch (err) {
      setPhotoError({ slot, message: err.message || '사진을 올리지 못했어요. 다시 눌러 주세요.' })
    } finally {
      setUploading((u) => ({ ...u, [slot]: false }))
    }
  }
  const addPhoto = (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file && photoSlot.current) putPhoto(photoSlot.current, file)
  }
  // '사진 여러 장 넣기': 한 장마다 카드를 만들고 각각 올립니다. (AI 없음)
  const addCardFiles = (files) => {
    const list = files.filter((f) => f.type.startsWith('image/')).slice(0, Math.max(MAX_CARDS - cards.length, 0))
    const made = list.map(() => newCard())
    setCards((prev) => [...prev, ...made].slice(0, MAX_CARDS))
    list.forEach((file, i) => putPhoto(`card:${made[i].id}`, file))
  }
  const removePhoto = (slot) => {
    dropUrl(photos[slot])
    const rest = { ...photos }
    delete rest[slot]
    setPhotos(rest)
  }

  // ── AI 문구: 판매자가 적은 특징·이름으로 소개 문구·태그를 씁니다 (데모: 예시 결과). 받았으면 true ──
  // base: 아직 화면에 반영되기 전의 값(AI 초안에서 말로 채운 이름·가격)으로 쓸 때 넘깁니다.
  const polish = async ({ base = form, ask = true } = {}) => {
    if (ask && copyMeta?.edited && !window.confirm('직접 고친 소개 문구가 새로 쓰여요. 계속할까요?')) return false
    copyRequest.current?.abort()
    const controller = new AbortController()
    copyRequest.current = controller
    setCopyLoading(true)
    setCopyError('')
    let data
    let ok
    if (demo) {
      await new Promise((r) => setTimeout(r, 900))
      data = { copy: null, demo: demoCopy(base) }
      ok = true
    } else {
      const res = await fetch('/api/products/copy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload({}, base)),
        signal: controller.signal,
      }).catch(() => null)
      data = await res?.json().catch(() => null)
      ok = Boolean(res?.ok && data?.copy)
    }
    if (controller.signal.aborted) return false
    setCopyLoading(false)
    if (!ok) {
      setCopyError(data?.error ?? 'AI가 문구를 쓰지 못했어요. 잠시 후 다시 눌러 주세요.')
      return false
    }
    // 4단계에서 직접 적은 보관 팁은 AI 결과로 덮지 않습니다.
    const next = data.demo ?? toEditable(data.copy)
    setCopy((prev) => (prev?.storage_tip.trim() ? { ...next, storage_tip: prev.storage_tip } : next))
    setCopyMeta(
      data.demo
        ? { warnings: [], edited: false, generatedAt: nowIso() }
        : { sourceHash: data.sourceHash, generatedAt: data.generatedAt, warnings: data.warnings ?? [], edited: false },
    )
    // 문구의 요리가 바뀌었으니 레시피도 새로 채웁니다. (같은 원물·요리로 저장된 레시피가 있으면 서버가 AI 없이 그것을 줍니다)
    setRecipes([])
    writeRecipes(dishesOf(next), next, { base })
    return true
  }

  // ── AI로 한 번에: 말 읽기·사진 고르기를 함께 하고, 이어서 사진 올리기·소개 문구를 함께 합니다 ──
  const runDraft = async (text) => {
    const filled = cards.some((c) => c.image || c.title.trim() || c.text.trim()) || copy
    if (filled && !window.confirm('지금 카드와 소개 문구를 새 초안으로 바꿔요. 직접 고친 내용도 바뀝니다. 계속할까요?')) return
    const photosGiven = draft.items.length > 0
    const stage = (key, state, msg = '') => setDraftRun((r) => ({ ...r, stages: { ...r.stages, [key]: { state, msg } } }))
    setDraftRun({
      running: true,
      excluded: [],
      stages: {
        read: text ? { state: 'run' } : { state: 'skip', msg: '이야기 없음 · 2단계에서 입력' },
        photos: photosGiven ? { state: 'run' } : { state: 'skip', msg: '사진 없음 · 아래 카드에 직접' },
        copy: { state: 'wait' },
      },
    })
    const context = JSON.stringify({ story: text, name: form.name, category: form.category, kind: form.kind, variety: form.variety }).slice(0, 2000)
    const [said, laid] = await Promise.allSettled([text ? readVoice(text, demo) : null, photosGiven ? draft.layout(context) : null])

    // 1) 말 → 칸. 화면에는 applyVoice가 넣고, 바로 이어 쓰는 소개 문구는 같은 값(base)으로 씁니다.
    let base = form
    if (text) {
      if (said.status === 'fulfilled') {
        const { fields, dropped } = said.value
        applyVoice(fields)
        base = voiceForm(form, fields).next
        stage('read', 'ok', `아래에서 확인${dropped.length ? ` ${droppedMessage(dropped)}` : ''}`)
      } else stage('read', 'fail', said.reason?.message)
    }

    // 2) 사진 올리기 → 카드, 3) 소개 문구·레시피 — 둘은 서로 기다리지 않습니다.
    const makeCards = async () => {
      if (!photosGiven) return
      if (laid.status !== 'fulfilled') {
        stage('photos', 'fail', `${laid.reason?.message ?? ''} 아래 카드에 직접 넣어 주세요.`.trim())
        return
      }
      const picked = laid.value.selected.slice(0, MAX_CARDS)
      const left = [...laid.value.selected.slice(MAX_CARDS).map((s) => s.id), ...laid.value.excluded]
      try {
        const urls = await draft.upload(picked.map((s) => s.id))
        const made = urls.map(({ id, url }, i) => {
          const s = picked.find((p) => p.id === id)
          const words = demo && !s.title && !s.text ? demoCardText(i) : s
          // 보일 자리는 AI가 본 사진 종류로 정합니다(농장·밭 사진은 상품 설명에만). 판매자가 카드에서 바꿀 수 있습니다.
          return newCard({
            image: url,
            hero: i === 0,
            title: words.title.slice(0, BLOCK_TITLE_MAX),
            text: words.text.slice(0, BLOCK_TEXT_MAX),
            ...(i === 0 ? {} : placementOf(s.slot)),
          })
        })
        cards.forEach((c) => dropUrl(c.image))
        setCards(() => made)
        setDraftRun((r) => ({ ...r, excluded: left }))
        stage('photos', 'ok', made.length ? `${made.length}장을 카드로 만들었어요.${left.length ? ` ${left.length}장은 뺐어요.` : ''}` : 'AI가 쓸 만한 사진을 못 골랐어요. 아래 카드에 직접 넣어 주세요.')
      } catch (err) {
        stage('photos', 'fail', err.message)
      }
    }
    const writeCopy = async () => {
      if (!base.name.trim() || !optionsValid(base.options)) {
        stage('copy', 'skip', '상품 이름과 무게·가격이 있어야 써요. 2단계에서 채운 뒤 3단계에서 ‘소개 문구 쓰기’를 눌러 주세요.')
        return
      }
      stage('copy', 'run')
      const ok = await polish({ base, ask: false })
      stage('copy', ok ? 'ok' : 'fail', ok ? '3단계에서 확인' : '3단계에서 다시 시도')
    }
    await Promise.all([makeCards(), writeCopy()])
    setDraftRun((r) => ({ ...r, running: false }))
    setDraftOpen(false)
  }
  // AI가 뺀 사진을 카드로 넣습니다.
  const pickExcluded = async (id) => {
    if (cards.length >= MAX_CARDS) return
    try {
      const [{ url }] = await draft.upload([id])
      addCard({ image: url })
      setDraftRun((r) => ({ ...r, excluded: r.excluded.filter((x) => x !== id) }))
    } catch (err) {
      setPhotoError({ slot: 'draft', message: err.message })
    }
  }

  // ── 레시피: 요리(titles)마다 서버에 부탁합니다. fresh면 저장된 것 말고 AI가 새로 씁니다('다시 쓰기') ──
  const writeRecipes = async (titles, c = copy, { fresh = false, base = form } = {}) => {
    recipeRequest.current?.abort()
    setRecipeError('')
    if (!titles.length) {
      setRecipeWriting([])
      return
    }
    const controller = new AbortController()
    recipeRequest.current = controller
    setRecipeWriting(titles)
    let data
    if (demo) {
      await new Promise((r) => setTimeout(r, 700))
      data = { recipes: titles.map((t) => demoRecipe(t, base)) }
    } else {
      const res = await fetch('/api/products/recipes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload({ copy: toSaved(c), dishes: titles, fresh }, base)),
        signal: controller.signal,
      }).catch(() => null)
      data = await res?.json().catch(() => null)
      if (!res?.ok) data = { error: data?.error }
    }
    if (controller.signal.aborted) return
    setRecipeWriting([])
    if (!data?.recipes) {
      setRecipeError(data?.error ?? 'AI가 레시피를 쓰지 못했어요. 잠시 후 다시 눌러 주세요.')
      return
    }
    const incoming = data.recipes.map((r) => recipeToEditable(r, r.source ? { key: data.key, source: r.source } : null))
    // 같은 요리의 레시피는 그 자리에서 바꾸고, 새 요리는 뒤에 붙입니다.
    setRecipes((list) => [
      ...list.map((r) => incoming.find((n) => n.title === r.title) ?? r),
      ...incoming.filter((n) => !list.some((r) => r.title === n.title)),
    ])
    if (data.failed?.length) {
      setRecipeError(`${data.failed.map((f) => `‘${f.title}’`).join(', ')} 레시피는 쓰지 못했어요. ${data.failed[0].error}`)
    }
  }
  useEffect(() => {
    if (!editing) return
    const controller = new AbortController()
    ;(async () => {
      const res = await fetch(`/api/products/recipes?product=${editing}`, { signal: controller.signal }).catch(() => null)
      const data = await res?.json().catch(() => null)
      if (controller.signal.aborted) return
      setRecipeLoading(false)
      if (!res?.ok || !data?.recipes) {
        setRecipeError('저장된 레시피를 불러오지 못했어요. 새로고침해 주세요.')
        return
      }
      setRecipes(data.recipes.map((r) => recipeToEditable(r, { key: data.key, source: 'ai' })))
      setSavedRecipeTitles(data.recipes.map((r) => r.title))
    })()
    return () => controller.abort()
  }, [editing])

  // 요리 칸을 고치고 나오면, 레시피가 없는 요리만 채웁니다. (쓰는 중이던 요리도 여기 다시 들어갑니다)
  const fillMissingRecipes = () => {
    if (recipeLoading) return
    const todo = dishesOf(copy).filter((d) => !recipes.some((r) => r.title === d))
    if (todo.length) writeRecipes(todo)
    else if (recipeWriting.length) writeRecipes([])
  }
  const editRecipe = (uid, patch) => setRecipes((list) => list.map((r) => (r.uid === uid ? { ...r, ...patch, edited: true } : r)))
  const writeMyself = (title) => setRecipes((list) => [...list.filter((r) => r.title !== title), emptyRecipe(title)])
  const rewriteRecipe = (r) => {
    if (r.edited && !window.confirm(`직접 고친 ‘${r.title}’ 레시피가 새로 쓰여요. 계속할까요?`)) return
    writeRecipes([r.title], copy, { fresh: true })
  }
  // 레시피를 빼면 '이렇게 드세요'에서도 그 요리를 뺍니다. (남겨 두면 요리 칸을 고칠 때 AI가 다시 채워서요)
  const removeRecipe = (r) => {
    setRecipes((list) => list.filter((x) => x.uid !== r.uid))
    editCopy({ dishes: dishesOf(copy).filter((d) => d !== r.title).join(', ') })
  }
  // '저장된 레시피에서 고르기': 이 원물로 저장된 레시피(다른 상품·관리자 것 포함)를 골라 넣습니다. AI 비용이 들지 않습니다.
  const openSaved = async () => {
    setSavedList({ loading: true })
    const res = await fetch(`/api/products/recipes?${new URLSearchParams({ produce: recipeKeyOf(form, copy) })}`).catch(() => null)
    const data = await res?.json().catch(() => null)
    if (!res?.ok || !data?.recipes) {
      setSavedList({ error: '저장된 레시피를 불러오지 못했어요. 잠시 후 다시 눌러 주세요.' })
      return
    }
    setSavedList({ key: data.key, recipes: data.recipes })
  }
  const pickSaved = (saved) => {
    const next = withDish(copy, saved.title, shownRecipes.map((r) => r.title))
    if (!next) return
    if (next !== copy) editCopy({ dishes: next.dishes })
    setRecipes((list) => [...list.filter((r) => r.title !== saved.title), recipeToEditable(saved, { key: savedList.key, source: saved.source })])
    setSavedList(null)
  }

  const editCopy = (patch) => {
    setCopy({ ...(copy ?? EMPTY_COPY), ...patch })
    setCopyMeta({ ...(copyMeta ?? { warnings: [] }), edited: true })
  }
  const setCopyValue = (key) => (e) => editCopy({ [key]: e.target.value })
  const appendCopy = (key, max, sep = ' ') => (text) =>
    editCopy({ [key]: [String(copy?.[key] ?? '').trim(), text].filter(Boolean).join(sep).slice(0, max) })
  // 직접 방식은 소개 문구를 처음부터 직접 적습니다. (AI 문구가 없으면 빈 칸)
  const shownCopy = copy ?? EMPTY_COPY
  const aiMode = mode === 'ai'
  // AI 문구는 서버가 이름·판매 단위를 확인한 뒤 씁니다.
  const copyReady = Boolean(form.name.trim()) && optionsOk
  const tagOptions = tagsFor(form.category, { produce: copy?.produce_item, name: form.name, kind: form.kind })
  const shownTags = (copy?.tags ?? []).filter((t) => tagOptions.includes(t))
  const toggleTag = (tag) =>
    editCopy({ tags: shownTags.includes(tag) ? shownTags.filter((t) => t !== tag) : [...shownTags, tag].slice(0, MAX_TAGS) })

  // 작성 중 저장도 이름과 판매 단위는 있어야 합니다(서버와 같은 기준). 판매 시작은 빠진 필수 항목이 없어야 합니다.
  // '이렇게 드세요'에 남아 있는 요리의 레시피만 보여 주고 저장합니다.
  const dishes = dishesOf(copy)
  const shownRecipes = dishes.map((d) => recipes.find((r) => r.title === d)).filter(Boolean)
  // 레시피가 없는 요리: AI가 못 썼거나, 불러온 상품에 없던 것
  const missingDishes = recipeLoading ? [] : dishes.filter((d) => !recipes.some((r) => r.title === d) && !recipeWriting.includes(d))
  const recipeBusy = recipeLoading || recipeWriting.length > 0
  const pickable = (savedList?.recipes ?? []).filter((x) => x.title.length <= DISH_MAX && !shownRecipes.some((r) => r.title === x.title))

  const save = async (publish) => {
    setSaveError('')
    if (draftRun?.running || copyLoading || Object.values(uploading).some(Boolean)) {
      setSaveError(draftRun?.running || copyLoading ? 'AI가 초안을 만들고 있어요. 다 끝나면 저장해 주세요.' : '사진을 올리고 있어요. 다 끝나면 저장해 주세요.')
      return
    }
    if (!form.name.trim() || !optionsOk) {
      setSaveError('저장하려면 상품 이름과 판매 단위의 양·가격이 있어야 해요. 2단계에서 채워 주세요.')
      return
    }
    if (publish && missing.length) return
    if (recipeWriting.length || recipeLoading) {
      setSaveError(recipeLoading ? '저장된 레시피를 불러오고 있어요. 잠시 후 다시 눌러 주세요.' : '레시피를 쓰고 있어요. 다 쓰이면 다시 눌러 주세요.')
      return
    }
    // 판매 중인 상품을 작성 중으로 저장하면 손님에게서 내려갑니다.
    const sending = shownRecipes.filter((r) => r.edited || r.from?.key !== recipeKeyOf(form, copy))
    const empty = sending.find((r) => !linesOf(r.steps).length)
    if (empty) {
      setSaveError(`‘${empty.title}’ 레시피의 만드는 법을 한 줄 이상 적어 주세요. 3단계에서 고칠 수 있어요.`)
      return
    }
    if (editing && !publish && PUBLIC_STATUS.includes(product.status) && !window.confirm('작성 중으로 저장하면 손님에게 상품이 보이지 않아요. 계속할까요?')) return
    if (demo) {
      setSaved(publish ? 'publish' : 'draft')
      return
    }

    setSaving(true)
    const res = await fetch(editing ? `/api/products/${editing}` : '/api/products', {
      method: editing ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(
        payload({
          publish,
          ...(copy && {
            copy: { ...toSaved(copy), sourceHash: copyMeta?.sourceHash, generatedAt: copyMeta?.generatedAt, edited: copyMeta?.edited },
          }),
          // 저장된 레시피를 그대로 받은 것(같은 원물)은 이미 상품 페이지에 보이므로 다시 보내지 않습니다.
          recipes: sending.map(recipeToSaved),
          // 불러온 레시피 중 요리를 뺀 것은 지웁니다.
          removedRecipes: savedRecipeTitles.filter((t) => !shownRecipes.some((r) => r.title === t)),
        }),
      ),
    }).catch(() => null)
    const data = await res?.json().catch(() => null)
    setSaving(false)
    if (!res?.ok || !data?.product) {
      setSaveError(data?.error ?? '저장하지 못했어요. 잠시 후 다시 눌러 주세요.')
      return
    }
    setDone({
      name: data.product.name,
      slug: data.product.slug,
      published: PUBLIC_STATUS.includes(data.product.status),
      retired: data.retired ?? 0,
    })
    window.scrollTo({ top: 0 })
  }

  // ── 미리보기 ──
  // 판매 단위를 다 지우면 상세페이지를 그릴 수 없어 미리보기를 비웁니다.
  const page = form.options.length
    ? previewPage({
        form: { ...form, blocks: pageData.blocks },
        legal,
        details,
        photos: { ...pageData.photos, ...photos },
        copy,
        dishes,
        // 상품 페이지 레시피 창과 같은 모양. 저장된 레시피를 그대로 쓴 것은 원래 출처(관리자·공공)대로 보입니다.
        recipes: shownRecipes.map((r) => ({ ...recipeToSaved(r), image_url: r.image_url, source: r.from && !r.edited ? r.from.source : 'ai' })),
        farmer,
        profile,
      })
    : null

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

  // 말로 채운 뒤 보여 주는 확인 목록. only='price'면 무게·가격만 (2단계 위)
  const voiceReview = (only) => {
    if (!voice) return null
    const filled = only ? [] : Object.keys(voice.values).filter((k) => VOICE_FIELDS[k])
    const suggest = only ? [] : Object.keys(voice.suggest)
    const price = Boolean(voice.options)
    if (only && !voicePriceOpen) return null
    if (!filled.length && !suggest.length && !price) return null
    return (
      <div className="sw-voice-review" role="status">
        {!only && <strong className="sw-voice-review__title">AI가 채운 내용 · 확인해 주세요</strong>}
        {filled.length > 0 && (
          <ul className="sw-voice-list">
            {filled.map((key) => {
              const f = VOICE_FIELDS[key]
              const value = form[key]
              return (
                <li key={key}>
                  <span>{f.label}</span>
                  <b>{(f.show ? f.show(String(value)) : value) || '(비움)'}</b>
                  <button type="button" className="mk-link-btn" onClick={() => editFromPreview({ step: f.step, field: f.field })}>
                    고치기
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        {price && (
          <div className={`sw-voice-price${voicePriceOpen ? '' : ' is-ok'}`}>
            <span className="sw-voice-price__label">무게·가격</span>
            {form.options.map((o, i) => (
              <p key={i} className="sw-voice-price__row">
                <b>{o.amount ? optionLabel(o) : '양 없음'}</b>
                <b>{o.price ? wonText(o.price) : '가격 없음'}</b>
              </p>
            ))}
            {voicePriceOpen ? (
              <>
                <p className="sw-voice-price__ask">들은 무게와 가격이 맞나요? 잘못 들으면 손해가 날 수 있어요.</p>
                <div className="sw-voice-price__actions">
                  <button type="button" className="mk-btn mk-btn--green" onClick={() => setVoice({ ...voice, checked: true })}>
                    네, 맞아요
                  </button>
                  <button type="button" className="mk-btn mk-btn--outline" onClick={() => editFromPreview({ step: 'basic', field: '#sw-name' })}>
                    고칠게요
                  </button>
                </div>
              </>
            ) : (
              <p className="sw-voice-price__ok">✓ 무게·가격을 확인했어요</p>
            )}
          </div>
        )}
        {suggest.length > 0 && (
          <div className="sw-voice-legal">
            <p>법으로 손님께 알려야 하는 항목이에요. 맞을 때만 넣어 주세요.</p>
            {suggest.map((key) => (
              <div key={key} className="sw-voice-legal__row">
                <p className="sw-voice-legal__item">
                  <span>{VOICE_LEGAL[key].label}</span>
                  <b>{VOICE_LEGAL[key].show(voice.suggest[key])}</b>
                </p>
                <div className="sw-voice-price__actions">
                  <button type="button" className="mk-btn mk-btn--green" onClick={() => acceptSuggest(key)}>
                    네, 맞아요
                  </button>
                  <button type="button" className="mk-btn mk-btn--outline" onClick={() => dropSuggest(key)}>
                    아니에요
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    )
  }

  if (done) {
    return (
      <div className="mk mk-studio sw-page">
        <SellerBar farmer={farmer} demo={demo} />
        <div className="mk-wrap sw">
          <div className="mk-done" role="status">
            <span className="mk-done__check" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="m5 12 5 5L20 7" />
              </svg>
            </span>
            <div className="mk-done__text">
              <strong>{editing ? '고친 내용을 저장했어요' : done.published ? '판매를 시작했어요!' : '작성 중으로 저장했어요'}</strong>
              <p>
                {done.published ? (
                  <>
                    ‘{done.name}’ {editing ? '상품 페이지에 고친 내용이 보여요.' : '상품 페이지가 열렸어요.'}{' '}
                    <Link href={`/products/${done.slug}`}>상품 페이지 보기 →</Link>
                  </>
                ) : (
                  `‘${done.name}’은(는) 아직 손님에게 보이지 않아요. 상품 관리에서 ‘이어서 쓰기’로 남은 항목을 채우면 판매를 시작할 수 있어요.`
                )}
                {done.retired > 0 && ` 뺀 단위 ${done.retired}개는 배송 중인 주문이 있어 판매중단으로 두었어요.`}
              </p>
            </div>
            <span className="mk-done__actions">
              <Link href="/seller" className="mk-btn mk-btn--green">
                상품 관리에서 보기
              </Link>
              {editing ? (
                <a href={`/seller/edit/${editing}`} className="mk-btn mk-btn--outline">
                  더 고치기
                </a>
              ) : (
                // 같은 주소라 Link로는 화면이 비워지지 않아, 새로 불러와 빈 등록 화면을 엽니다.
                <a href="/seller/new" className="mk-btn mk-btn--outline">
                  다른 상품 올리기
                </a>
              )}
            </span>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="mk mk-studio sw-page">
      <SellerBar farmer={farmer} demo={demo} />
      {/* 저장하는 동안 화면 전체 로딩 창 (두 번 누르거나 다른 걸 고치지 않게) */}
      <LoadingOverlay open={saving} label={editing ? '고친 내용을 저장하고 있어요' : '상품을 저장하고 있어요'} />

      <div className="mk-wrap sw">
        {demo && (
          <div className="sw-demo sw-demo--banner" role="note">
            <div>
              <strong>저장되지 않는 디자인 시안이에요</strong>
              <p>여기서 적은 내용은 상품으로 등록되지 않아요. 사진은 이 브라우저에서만 보이고, AI 문구는 예시로 채워져요. 실제 등록은 판매자 계정으로 판매자 센터에서 해 주세요.</p>
            </div>
            <Link href="/seller" className="mk-btn mk-btn--green">
              판매자 센터로 가기
            </Link>
          </div>
        )}

        <div className="sw-card">
          <header className="sw-head">
            <h1>{editing ? '상품 고치기' : '상품 등록'}</h1>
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
                  {current.desc && <p className="sw-ask__desc">{current.desc}</p>}
                </div>

                {current.key === 'photo' && (
                  <>
                    <div className="sw-mode" role="group" aria-label="만드는 방식">
                      <button type="button" className="sw-mode__btn" aria-pressed={mode === 'ai'} onClick={() => setMode('ai')} disabled={draftRun?.running}>
                        <strong>AI로 한 번에</strong>
                        <span>사진 + 말 한마디 → 자동 완성</span>
                      </button>
                      <button type="button" className="sw-mode__btn" aria-pressed={mode === 'manual'} onClick={() => setMode('manual')} disabled={draftRun?.running}>
                        <strong>직접 하나씩</strong>
                        <span>사진·글 직접 입력</span>
                      </button>
                    </div>
                  </>
                )}

                {current.key === 'photo' && mode && (
                  <>
                    {mode === 'ai' && (
                      <AiDraft
                        draft={draft}
                        demo={demo}
                        run={draftRun}
                        open={draftOpen}
                        onOpen={() => setDraftOpen(true)}
                        onRun={runDraft}
                        getText={() => draftText.current}
                        onText={(text) => {
                          draftText.current = text
                        }}
                        onUseExcluded={pickExcluded}
                        canAddCard={cards.length < MAX_CARDS}
                      />
                    )}
                    {photoError?.slot === 'draft' && <span className="mk-field__error">{photoError.message}</span>}
                    {voiceReview()}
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
                    <div className="mk-field">
                      <span className="mk-field__label" id="sw-tax">
                        부가세 구분
                      </span>
                      <div className="mk-choices" role="group" aria-labelledby="sw-tax">
                        {TAX_TYPES.map((t) => (
                          <button key={t.value || 'unknown'} type="button" className="mk-choice" aria-pressed={form.tax_type === t.value} onClick={() => setForm({ ...form, tax_type: t.value })}>
                            {t.label}
                          </button>
                        ))}
                      </div>
                      <span className="mk-field__hint">{taxHint(form.category)}</span>
                    </div>
                    {produce && (
                      <div className="mk-field">
                        <span className="mk-field__label" id="sw-kind">
                          어떤 농산물인가요? <span className="mk-req">*</span>
                        </span>
                        <div className="mk-choices" role="group" aria-labelledby="sw-kind">
                          {PRODUCE_KINDS.map((k) => (
                            <button key={k.value} type="button" className="mk-choice" aria-pressed={form.kind === k.value} onClick={() => setForm({ ...form, kind: k.value })}>
                              {k.label}
                            </button>
                          ))}
                        </div>
                        <span className="mk-field__hint">
                          {PRODUCE_KINDS.find((k) => k.value === form.kind)?.hint ?? '손님이 과일·채소·곡류로 골라 볼 때 써요.'}
                          {grain && ' 곡류는 생산연도와 도정일(쌀)을 4단계에서 물어요.'}
                        </span>
                      </div>
                    )}
                    {/* 가공식품만 포장에 표시사항 표가 있습니다. */}
                    {form.category === 'base' && !demo && (
                      <LabelScanner onRead={applyScan} desc="포장 뒷면 표시사항 촬영 → 자동 입력" />
                    )}
                    <input ref={photoInput} type="file" accept="image/*" onChange={addPhoto} hidden />
                    {/* AI 방식은 초안을 만든 뒤(또는 고칠 때·카드가 있을 때) 카드를 보여 줍니다. */}
                    {(mode === 'manual' || !draftOpen || cards.length > 0) && (
                      <PhotoCards
                        cards={cards}
                        hidden={hidden}
                        uploading={uploading}
                        photoError={photoError}
                        onPick={pickPhoto}
                        onAddFiles={addCardFiles}
                        onChange={setCard}
                        onAdd={addCard}
                        onMove={moveCard}
                        onRemove={removeCard}
                        onRemoveImage={removeCardImage}
                        onHero={setHero}
                      />
                    )}
                    <div className="mk-field">
                      <span className="mk-field__label">상세 이미지 (선택)</span>
                      <div className="mk-photos">
                        <PhotoSlot
                          slot={DETAIL_IMAGE_SLOT}
                          label="상세 이미지"
                          url={photos[DETAIL_IMAGE_SLOT]}
                          uploading={uploading[DETAIL_IMAGE_SLOT]}
                          onPick={pickPhoto}
                          onRemove={removePhoto}
                          detail
                        />
                      </div>
                      {photoError?.slot === DETAIL_IMAGE_SLOT && <span className="mk-field__error">{photoError.message}</span>}
                      <span className="mk-field__hint">선택 · 상품 설명 맨 위에 표시</span>
                    </div>
                  </>
                )}

                {current.key === 'basic' && (
                  <>
                    {voiceReview('price')}
                    <div className="mk-field">
                      <label htmlFor="sw-name">
                        상품 이름 <span className="mk-req">*</span>
                      </label>
                      <input id="sw-name" value={form.name} onChange={set('name')} placeholder="예) 충주 사과" maxLength={40} />
                    </div>
                    <OptionsEditor
                      category={form.category}
                      kind={produce ? form.kind : ''}
                      options={form.options}
                      onChange={(options) => setForm({ ...form, options })}
                      tried={false}
                      basis={form.price_basis}
                      onBasisChange={(price_basis) => setForm({ ...form, price_basis })}
                    />
                  </>
                )}

                {current.key === 'story' && (
                  <>
                    <div className="mk-field">
                      <label htmlFor="sw-note">상품 특징 · 손님께 알려줄 점</label>
                      <VoiceButton onText={appendText('seller_note', 800)} label="말로 적기 (마이크)" />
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
                    {aiMode && (
                      <>
                        <button type="button" className="sw-ai" onClick={() => polish()} disabled={copyLoading || recipeBusy || !copyReady}>
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
                            <path d="M10 3l1.8 5.2L17 10l-5.2 1.8L10 17l-1.8-5.2L3 10l5.2-1.8zM18 3v4M16 5h4" />
                          </svg>
                          {copyLoading ? 'AI가 쓰고 있어요…' : copy ? '소개 문구만 다시 쓰기' : '소개 문구 쓰기'}
                        </button>
                        {!copyReady && <span className="mk-field__hint">2단계 이름·가격 입력 후 사용</span>}
                      </>
                    )}
                    {copyLoading && !demo && (
                      <p className="mk-ai__status" role="status">
                        AI가 소개 문구를 쓰고 있어요. 10초쯤 걸리고, 이어서 레시피도 채워요…
                      </p>
                    )}
                    {copyError && (
                      <p className="mk-field__error" role="alert">
                        {copyError}
                      </p>
                    )}
                    {copyMeta?.warnings?.length > 0 && (
                      <ul className="mk-ai__warn">
                        {copyMeta.warnings.map((w) => (
                          <li key={`${w.field}-${w.type}-${w.text}`}>{w.message}</li>
                        ))}
                      </ul>
                    )}

                    <div className="sw-copy">
                        <p className="sw-copy__note">
                          {copy ? '미리보기에 바로 반영' : '상품 이름 아래 한 줄'}
                        </p>
                        <div className="mk-field">
                          <label htmlFor="sw-summary">한 줄 소개</label>
                          <VoiceButton onText={appendCopy('summary', 40)} label="말로 적기 (마이크)" />
                          <input id="sw-summary" maxLength={40} value={shownCopy.summary} onChange={setCopyValue('summary')} placeholder="예) 아침에 따서 보내는 아삭한 신고배" />
                        </div>
                        <div className="mk-field">
                          <label htmlFor="sw-description">상품 설명</label>
                          <VoiceButton onText={appendCopy('description', 900)} label="말로 적기 (마이크)" />
                          <textarea id="sw-description" rows={3} value={shownCopy.description} onChange={setCopyValue('description')} />
                          <span className="mk-field__hint">한두 줄</span>
                        </div>
                        <div className="mk-field">
                          <label htmlFor="sw-taste">맛·특징</label>
                          <VoiceButton onText={appendCopy('taste', 80)} label="말로 적기 (마이크)" />
                          <input id="sw-taste" maxLength={80} value={shownCopy.taste} onChange={setCopyValue('taste')} />
                        </div>
                        <div className="mk-field">
                          <label htmlFor="sw-dishes">이렇게 드세요</label>
                          <input
                            id="sw-dishes"
                            value={shownCopy.dishes}
                            onChange={setCopyValue('dishes')}
                            onBlur={aiMode ? fillMissingRecipes : undefined}
                            placeholder="예) 그대로, 배숙"
                          />
                          <span className="mk-field__hint">
                            {aiMode ? '쉼표로 구분 · 최대 3개 · 레시피 자동 작성' : '쉼표로 구분 · 최대 3개'}
                          </span>
                        </div>
                        <div className="sw-recipes" aria-live="polite" aria-busy={recipeBusy}>
                          <span className="mk-field__label">레시피 (상품 페이지에 보여요)</span>
                          {shownRecipes.map((r) => (
                            <details key={r.uid} className="sw-recipe" open={r.own && !r.steps.trim() ? true : undefined}>
                              <summary>
                                <strong>{r.title}</strong>
                                <span>{[r.cook_minutes && `${r.cook_minutes}분`, r.difficulty, r.own ? '직접 씀' : r.edited && '고침'].filter(Boolean).join(' · ')}</span>
                              </summary>
                              {r.from && !r.edited && <p className="mk-field__hint">이미 저장된 레시피를 불러왔어요. 고치지 않으면 그대로 써요.</p>}
                              <div className="mk-field">
                                <label htmlFor={`sw-recipe-${r.uid}-summary`}>한 줄 설명</label>
                                <input id={`sw-recipe-${r.uid}-summary`} maxLength={80} value={r.summary} onChange={(e) => editRecipe(r.uid, { summary: e.target.value })} />
                              </div>
                              <div className="sw-recipe__row">
                                <div className="mk-field">
                                  <label htmlFor={`sw-recipe-${r.uid}-minutes`}>걸리는 시간 (분)</label>
                                  <input
                                    id={`sw-recipe-${r.uid}-minutes`}
                                    inputMode="numeric"
                                    maxLength={3}
                                    value={r.cook_minutes}
                                    onChange={(e) => editRecipe(r.uid, { cook_minutes: e.target.value.replace(/[^0-9]/g, '') })}
                                    placeholder="예) 20"
                                  />
                                </div>
                                <div className="mk-field">
                                  <span className="mk-field__label" id={`sw-recipe-${r.uid}-difficulty`}>
                                    난이도
                                  </span>
                                  <div className="mk-choices" role="group" aria-labelledby={`sw-recipe-${r.uid}-difficulty`}>
                                    {DIFFICULTIES.map((d) => (
                                      <button
                                        key={d}
                                        type="button"
                                        className="mk-choice"
                                        aria-pressed={r.difficulty === d}
                                        onClick={() => editRecipe(r.uid, { difficulty: r.difficulty === d ? '' : d })}
                                      >
                                        {d}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              </div>
                              <div className="mk-field">
                                <label htmlFor={`sw-recipe-${r.uid}-ingredients`}>재료 (2인분)</label>
                                <textarea
                                  id={`sw-recipe-${r.uid}-ingredients`}
                                  rows={4}
                                  value={r.ingredients}
                                  onChange={(e) => editRecipe(r.uid, { ingredients: e.target.value })}
                                  placeholder={'예) 배 1개\n생강 약간'}
                                />
                                <span className="mk-field__hint">한 줄에 하나씩 ‘재료 분량’으로 적어 주세요.</span>
                              </div>
                              <div className="mk-field">
                                <label htmlFor={`sw-recipe-${r.uid}-steps`}>만드는 법</label>
                                <textarea id={`sw-recipe-${r.uid}-steps`} rows={5} value={r.steps} onChange={(e) => editRecipe(r.uid, { steps: e.target.value })} />
                                <span className="mk-field__hint">한 줄에 한 단계씩 적어 주세요.</span>
                              </div>
                              <div className="sw-recipe__actions">
                                {aiMode && (
                                  <button type="button" className="mk-link-btn" disabled={recipeBusy} onClick={() => rewriteRecipe(r)}>
                                    {r.own && !r.steps.trim() ? 'AI에게 맡기기' : 'AI로 다시 쓰기'}
                                  </button>
                                )}
                                <button type="button" className="mk-link-btn sw-recipe__remove" onClick={() => removeRecipe(r)}>
                                  이 레시피 빼기
                                </button>
                              </div>
                            </details>
                          ))}
                          {missingDishes.map((d) => (
                            <div className="mk-recipe-missing" key={d}>
                              <span>‘{d}’ 레시피가 없어요</span>
                              {aiMode && (
                                <button type="button" className="mk-btn mk-btn--outline mk-btn--sm" disabled={recipeBusy} onClick={() => writeRecipes([d])}>
                                  AI로 쓰기
                                </button>
                              )}
                              <button type="button" className="mk-btn mk-btn--outline mk-btn--sm" onClick={() => writeMyself(d)}>
                                직접 쓰기
                              </button>
                            </div>
                          ))}
                          {recipeLoading && (
                            <p className="mk-ai__status" role="status">
                              저장된 레시피를 불러오고 있어요…
                            </p>
                          )}
                          {recipeWriting.length > 0 && (
                            <p className="mk-ai__status" role="status">
                              {recipeWriting.map((t) => `‘${t}’`).join(', ')} 레시피를 쓰고 있어요…
                            </p>
                          )}
                          {recipeError && (
                            <p className="mk-field__error" role="alert">
                              {recipeError}
                            </p>
                          )}
                          {!demo &&
                            (savedList ? (
                              <div className="mk-recipe-add">
                                {savedList.loading && (
                                  <p className="mk-ai__status" role="status">
                                    저장된 레시피를 찾고 있어요…
                                  </p>
                                )}
                                {savedList.error && (
                                  <p className="mk-field__error" role="alert">
                                    {savedList.error}
                                  </p>
                                )}
                                {savedList.recipes &&
                                  (pickable.length ? (
                                    <>
                                      <span className="mk-field__label" id="sw-recipe-saved">
                                        ‘{savedList.key}’ 레시피예요. 넣을 요리를 누르세요.
                                      </span>
                                      <div className="mk-choices" role="group" aria-labelledby="sw-recipe-saved">
                                        {pickable.map((x) => (
                                          <button key={x.title} type="button" className="mk-choice" onClick={() => pickSaved(x)}>
                                            {x.title}
                                          </button>
                                        ))}
                                      </div>
                                    </>
                                  ) : (
                                    <p className="mk-field__hint">‘{savedList.key}’로 저장된 레시피 중 더 넣을 것이 없어요.</p>
                                  ))}
                                <button type="button" className="mk-link-btn" onClick={() => setSavedList(null)}>
                                  닫기
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                className="mk-btn mk-btn--outline mk-btn--sm sw-recipe__pick"
                                disabled={recipeBusy || shownRecipes.length >= MAX_RECIPES || !recipeKeyOf(form, copy)}
                                onClick={openSaved}
                              >
                                저장된 레시피에서 고르기
                              </button>
                            ))}
                          <span className="mk-field__hint">
                            {shownRecipes.length >= MAX_RECIPES
                              ? `레시피는 ${MAX_RECIPES}개까지예요. 다른 요리를 넣으려면 하나를 빼 주세요.`
                              : ''}
                          </span>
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
                        {form.category !== 'base' && (
                          <>
                            <div className="mk-field">
                              <label htmlFor="sw-season">제철</label>
                              <SeasonPicker id="sw-season" value={shownCopy.season} onChange={(season) => editCopy({ season })} />
                              <span className="mk-field__hint">비워 두면 AI가 채움</span>
                            </div>
                            <div className="mk-field">
                              <label htmlFor="sw-produce">{SHOW_MARKET_PRICE ? '시세 비교할 농산물' : '농산물 종류'}</label>
                              {/* 원물이 50개가 넘어 버튼 대신 종류별로 묶은 목록에서 고릅니다. AI가 먼저 골라 둡니다. */}
                              <select id="sw-produce" value={shownCopy.produce_item ?? ''} onChange={(e) => editCopy({ produce_item: e.target.value || null })}>
                                <option value="">해당 없음</option>
                                {MARKET_GROUPS.map((g) => (
                                  <optgroup key={g} label={g}>
                                    {MARKET_ITEMS.filter((m) => m.group === g).map((m) => (
                                      <option key={m.produce} value={m.produce}>
                                        {m.produce}
                                      </option>
                                    ))}
                                  </optgroup>
                                ))}
                              </select>
                              <span className="mk-field__hint">
                                {SHOW_MARKET_PRICE ? '상품 페이지에 시장 소매가(KAMIS)를 함께 보여 줘요.' : '레시피를 묶는 기준으로 써요.'}
                              </span>
                            </div>
                          </>
                        )}
                      </div>
                    {/* 당도 성적서는 상품 id가 있어야 해서 이미 저장한 상품에서만 (상품 저장과 따로 바로 저장) */}
                    {editing && !demo ? (
                      <BrixCertificate productId={editing} />
                    ) : (
                      !demo && <p className="mk-field__hint">당도 성적서는 상품을 저장한 뒤 &apos;고치기&apos;에서 올릴 수 있어요.</p>
                    )}
                  </>
                )}

                {current.key === 'keep' && (
                  <>
                    {produce && form.kind && (
                      <div className="sw-kind-fields" id="sw-kind-fields">
                        {grain && (
                          <>
                            <ChoiceInput
                              id="sw-year"
                              label="생산연도 *"
                              choices={yearChoices()}
                              suffix="년"
                              numeric
                              value={form.production_year}
                              onChange={(v) => setForm({ ...form, production_year: v.slice(0, 4) })}
                              placeholder="직접 적기 예) 2025"
                              hint="곡류는 언제 거둔 것인지 꼭 알려야 해요."
                            />
                            <div className="mk-field">
                              <label htmlFor="sw-milled">
                                도정일 {isRice(form.name) && <span className="mk-req">*</span>}
                              </label>
                              <div className="mk-choices">
                                <button
                                  type="button"
                                  className="mk-choice"
                                  aria-pressed={form.milled_on === MILLED_ON_ORDER}
                                  onClick={() => setForm({ ...form, milled_on: form.milled_on === MILLED_ON_ORDER ? '' : MILLED_ON_ORDER })}
                                >
                                  {MILLED_ON_ORDER}해요
                                </button>
                              </div>
                              <input
                                id="sw-milled"
                                type="date"
                                value={/^\d{4}-\d{2}-\d{2}$/.test(form.milled_on) ? form.milled_on : ''}
                                onChange={(e) => setForm({ ...form, milled_on: e.target.value })}
                              />
                              <span className="mk-field__hint">쌀·현미는 도정한 날을 알려야 해요. 주문마다 도정하면 위 버튼을 눌러 주세요.</span>
                            </div>
                          </>
                        )}
                        <div className="mk-field">
                          <label htmlFor="sw-variety">품종 (선택)</label>
                          <input
                            id="sw-variety"
                            maxLength={30}
                            value={form.variety}
                            onChange={set('variety')}
                            placeholder={grain ? '예) 삼광, 추청' : form.kind === 'fruit' ? '예) 신고, 부사' : '예) 청양'}
                          />
                        </div>
                        {form.kind === 'fruit' && (
                          <div className="mk-field">
                            <label htmlFor="sw-brix">당도 (선택)</label>
                            <input
                              id="sw-brix"
                              inputMode="decimal"
                              maxLength={4}
                              value={form.brix}
                              onChange={(e) => setForm({ ...form, brix: e.target.value.replace(/[^0-9.]/g, '') })}
                              placeholder="예) 13"
                            />
                            <span className="mk-field__hint">당도계로 잰 브릭스(°Bx) 숫자예요. {BRIX_MAX} 이하로 적어 주세요. 재지 않았으면 비워 두세요.</span>
                          </div>
                        )}
                      </div>
                    )}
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
                      <span className="mk-field__hint">바꾸려면 판매자 센터의 ‘판매자 정보’에서 고쳐 주세요.</span>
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
                    {(voicePriceOpen || Object.keys(voice?.suggest ?? {}).length > 0) && voiceReview()}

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
                    {saveError && (
                      <p className="mk-field__error" role="alert">
                        {saveError}
                      </p>
                    )}
                    <div className="mk-form__actions">
                      <button type="button" className="mk-btn mk-btn--outline" disabled={saving} onClick={() => save(false)}>
                        작성 중으로 저장 {demo && '(시안)'}
                      </button>
                      <button type="button" className="mk-btn mk-btn--green" disabled={saving || missing.length > 0} onClick={() => save(true)}>
                        {saving ? <Spinner label="저장 중" /> : editing ? '고친 내용으로 판매하기' : `판매 시작${demo ? ' (시안)' : ''}`}
                      </button>
                    </div>
                    {demo ? (
                      <p className="mk-field__hint">시안이라 눌러도 저장되지 않아요.</p>
                    ) : (
                      <p className="mk-field__hint">작성 중 저장 → 상품 관리에서 이어 쓰기</p>
                    )}
                    {saved && (
                      <div className="sw-demo" role="status">
                        <p>
                          <strong>저장되지 않았어요</strong> 실제 화면이라면 여기서 {saved === 'publish' ? '판매가 시작돼요' : '작성 중으로 저장돼요'}. 이 시안은
                          상품을 등록하지 않아요.
                        </p>
                        <Link href="/seller">판매자 센터로 가기 →</Link>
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

            <aside className={`sw-preview ${draftRun?.running || copyLoading ? 'is-generating' : ''}`} aria-label="고객용 상세페이지 미리보기">
              <div className="sw-preview__head">
                <strong>고객용 미리보기</strong>
                {draftRun?.running || copyLoading ? (
                  <span className="sw-preview__live">
                    <i aria-hidden="true" /> AI 작성 중
                  </span>
                ) : (
                  <span>{current.label}</span>
                )}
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

      {/* 모바일에서만 보이는 플로팅 버튼. 작성 중 언제든 눌러 손님 화면을 봅니다. (넓은 화면은 오른쪽에 미리보기가 늘 떠 있음) */}
      <button type="button" className="sw-mobile-preview" onClick={() => setPreviewing(true)} disabled={!page}>
        <EyeIcon />
        미리보기
      </button>

      {previewing && <ProductPreview page={page} onClose={closePreview} editTargets={EDIT_TARGETS} onEdit={editFromPreview} />}
    </div>
  )
}
