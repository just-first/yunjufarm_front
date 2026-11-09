'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import SellerBar from './SellerBar.jsx'
import { formatPrice } from '@/data/products.js'
import MarketCard from '@/components/MarketCard.jsx'
import LabelScanner from './LabelScanner.jsx'
import { INHERITED_FIELDS, inheritedValues } from '@/data/sellerProfile.js'
import { MARKET_GROUPS, MARKET_ITEMS } from '@/data/marketItems.js'
import { shrinkDetailImage, shrinkImage } from './image.js'
import OptionsEditor from './OptionsEditor.jsx'
import ProductPreview from './ProductPreview.jsx'
import { previewPage } from './productPreview.js'
import { DISH_MAX, MAX_RECIPES, dishesOf, linesOf, recipeKeyOf, recipeToEditable, recipeToSaved } from './recipeForm.js'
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
  optionLabel,
  optionsValid,
  parseLabel,
  tagsFor,
  unitBases,
} from './productForm.js'

// 상품 관리 목록의 상태 표시와 위쪽 탭. (상품 status 값은 DB 그대로: active·soldout·draft·hidden)
const STATUS = {
  active: { label: '판매 중', tone: 'ok' },
  soldout: { label: '품절', tone: 'bad' },
  draft: { label: '작성 중', tone: 'draft' },
  hidden: { label: '숨김', tone: 'off' },
}
const FILTERS = [
  ['all', '전체'],
  ['active', '판매 중'],
  ['draft', '작성 중'],
  ['soldout', '품절'],
  ['hidden', '숨김'],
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

// 요리 이름은 쉼표로 나눠 적으므로 이름 안의 쉼표·줄바꿈은 뺍니다.
const dishName = (text) => String(text ?? '').replace(/[,\n]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, DISH_MAX)
/**
 * 요리를 '이렇게 드세요'에 넣은 소개 문구. 이미 있으면 그대로, 3개가 차 있으면 레시피 없는 요리 자리에 넣습니다.
 * 레시피는 이 칸의 요리만 저장되므로(서버 reviewRecipes) 새 레시피의 요리는 꼭 여기 들어가야 합니다. 넣을 자리가 없으면 null
 */
function withDish(copy, dish, recipeTitles) {
  const list = dishesOf(copy)
  if (list.includes(dish)) return copy
  if (list.length < MAX_RECIPES) return { ...copy, dishes: [...list, dish].join(', ') }
  const at = list.findIndex((d) => !recipeTitles.includes(d))
  return at < 0 ? null : { ...copy, dishes: list.map((d, i) => (i === at ? dish : d)).join(', ') }
}
const DIFFICULTIES = ['쉬움', '보통', '어려움']

const emptyRecipe = (title) => ({ ...recipeToEditable({ title }), edited: true, own: true })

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
  const [photoError, setPhotoError] = useState(null) // { slot, message }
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
  // AI 레시피(고칠 수 있는 글자). savedRecipeTitles: '고치기'로 불러온 저장된 레시피 — 빼고 저장하면 DB에서도 지웁니다.
  const [recipes, setRecipes] = useState([])
  const [savedRecipeTitles, setSavedRecipeTitles] = useState([])
  const [recipeLoading, setRecipeLoading] = useState(false) // false | 'load'(저장된 것 불러오기) | 'write'(AI가 쓰는 중)
  const [recipeError, setRecipeError] = useState('')
  const recipeRequest = useRef(null)
  const [recipeWriting, setRecipeWriting] = useState([]) // 지금 쓰고 있는 요리 이름
  const [adding, setAdding] = useState(null) // '레시피 추가' 칸 { name, error } (null이면 닫힘)
  const [savedList, setSavedList] = useState(null) // '저장된 레시피에서 고르기' { loading } | { error } | { key, recipes }
  const [previewing, setPreviewing] = useState(false)
  const closePreview = useCallback(() => setPreviewing(false), [])
  const photoInput = useRef(null)
  const photoSlot = useRef(null)
  const formRef = useRef(null)
  const [filter, setFilter] = useState('all') // 상품 관리 탭
  const [restock, setRestock] = useState(null) // '다시 팔기' 칸 { id, values: { 단위 id: 수량 글자 }, saving, error }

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
  const hasPhoto = PHOTO_SLOTS.some((p) => photos[p.slot])
  const missing = [...missingLegal(form.category, legal), ...(hasPhoto ? [] : ['상품 사진 1장'])]
  const canPublish = !missing.length && form.name.trim() && optionsOk

  const dishes = dishesOf(copy)
  const missingDishes = dishes.filter((d) => !recipes.some((r) => r.title === d))
  // 레시피는 원물(시세 비교 농산물, 없으면 상품 이름) 기준으로 저장됩니다. 서버 recipeKeyOf와 같은 값
  const recipeKey = recipeKeyOf(form, copy)
  const recipesFull = recipes.length >= MAX_RECIPES
  const canAskAI = Boolean(form.name.trim()) && optionsOk
  // 3개가 다 찬 '이렇게 드세요'에 새 요리를 넣으면 이 요리(레시피 없는 것) 자리에 들어갑니다.
  const replaceable = dishes.length >= MAX_RECIPES ? missingDishes[0] : null
  const pickable = (savedList?.recipes ?? []).filter((s) => s.title.length <= DISH_MAX && !recipes.some((r) => r.title === s.title))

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
    setPhotoError(null)
    setUploading((u) => ({ ...u, [slot]: true }))
    try {
      const blob = await (slot === DETAIL_IMAGE_SLOT ? shrinkDetailImage(file) : shrinkImage(file))
      const body = new FormData()
      body.append('file', new File([blob], 'photo.jpg', { type: 'image/jpeg' }))
      body.append('farmerId', String(farmer.id))
      const res = await fetch('/api/products/images', { method: 'POST', body })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.url) throw new Error(data?.error ?? '사진을 올리지 못했어요.')
      setPhotos((p) => ({ ...p, [slot]: data.url }))
    } catch (err) {
      setPhotoError({ slot, message: err.message || '사진을 올리지 못했어요. 다시 눌러 주세요.' })
    } finally {
      setUploading((u) => ({ ...u, [slot]: false }))
    }
  }
  const removePhoto = (slot) => {
    const next = { ...photos }
    delete next[slot]
    setPhotos(next)
  }

  // ── AI 소개 문구: '채우기'를 누를 때만 부릅니다. 문구가 오면 그 요리들의 레시피도 바로 이어서 씁니다 ──
  const fillCopy = async () => {
    const lost = [copy && copyMeta?.edited && '소개 문구', recipes.some((r) => r.edited) && '레시피'].filter(Boolean)
    if (lost.length && !window.confirm(`직접 고친 ${lost.join('와 ')}가 새로 쓰여요. 계속할까요?`)) return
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
    const next = toEditable(data.copy)
    setCopy(next)
    setCopyMeta({ key, sourceHash: data.sourceHash, generatedAt: data.generatedAt, warnings: data.warnings, edited: false })
    // 레시피도 새 요리에 맞춰 다시 씁니다. (같은 원물·요리로 저장된 레시피가 있으면 서버가 AI 없이 그것을 줍니다)
    setRecipes([])
    setAdding(null)
    setSavedList(null)
    if (dishesOf(next).length) writeRecipes(dishesOf(next), next)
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
  // 지금 상품 종류·원물에 맞는 태그만 셉니다. 원물을 바꿔 목록에서 빠진 태그는 세지 않고 다음에 고칠 때 버립니다.
  // (저장할 때 서버도 같은 기준으로 뺍니다)
  const tagOptions = copy ? tagsFor(form.category, { produce: copy.produce_item, name: form.name }) : []
  const shownTags = copy ? copy.tags.filter((t) => tagOptions.includes(t)) : []
  const toggleTag = (tag) => {
    const tags = shownTags.includes(tag) ? shownTags.filter((t) => t !== tag) : [...shownTags, tag].slice(0, MAX_TAGS)
    editCopy({ tags })
  }

  // ── 레시피: 요리(titles)마다 서버에 부탁합니다. 같은 원물·요리로 저장된 레시피가 있으면 그것을, 없으면 AI가 씁니다.
  //    fresh면 저장된 것을 쓰지 않고 AI가 새로 씁니다('AI로 다시 쓰기'). 비용 한도는 서버가 요리마다 셉니다. ──
  const writeRecipes = async (titles, c = copy, { fresh = false } = {}) => {
    recipeRequest.current?.abort()
    const controller = new AbortController()
    recipeRequest.current = controller
    setRecipeLoading('write')
    setRecipeWriting(titles)
    setRecipeError('')

    const res = await fetch('/api/products/recipes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload({ copy: toSaved(c), dishes: titles, fresh })),
      signal: controller.signal,
    }).catch(() => null)
    const data = await res?.json().catch(() => null)
    if (controller.signal.aborted) return
    setRecipeLoading(false)
    setRecipeWriting([])
    if (!res?.ok || !data?.recipes) {
      setRecipeError(data?.error ?? 'AI가 레시피를 쓰지 못했어요. 잠시 후 다시 눌러 주세요.')
      return
    }
    const incoming = data.recipes
      .map((r) => recipeToEditable(r, r.source ? { key: data.key, source: r.source } : null))
      .sort((a, b) => titles.indexOf(a.title) - titles.indexOf(b.title))
    // 같은 요리의 레시피는 그 자리에서 바꾸고, 새 요리는 뒤에 붙입니다.
    setRecipes((list) => [
      ...list.map((r) => incoming.find((n) => n.title === r.title) ?? r),
      ...incoming.filter((n) => !list.some((r) => r.title === n.title)),
    ])
    if (data.failed?.length) {
      setRecipeError(`${data.failed.map((f) => `‘${f.title}’`).join(', ')} 레시피는 쓰지 못했어요. ${data.failed[0].error}`)
    }
  }
  const rewriteRecipe = (r) => {
    if (r.edited && !window.confirm(`직접 고친 ‘${r.title}’ 레시피가 새로 쓰여요. 계속할까요?`)) return
    writeRecipes([r.title], copy, { fresh: true })
  }
  const writeMyself = (title) => setRecipes((list) => [...list, emptyRecipe(title)])
  const editRecipe = (uid, patch) => setRecipes((list) => list.map((r) => (r.uid === uid ? { ...r, ...patch, edited: true } : r)))
  const removeRecipe = (uid) => setRecipes((list) => list.filter((r) => r.uid !== uid))
  // 직접 쓴 레시피의 요리 이름을 바꾸면 '이렇게 드세요'의 이름도 같이 바꿉니다. 못 바꾸면 false
  const renameRecipe = (r, text) => {
    const title = dishName(text)
    if (!title || title === r.title) return false
    if (recipes.some((x) => x.uid !== r.uid && x.title === title)) {
      window.alert(`‘${title}’ 레시피가 이미 있어요. 다른 이름을 적어 주세요.`)
      return false
    }
    const list = dishesOf(copy)
    if (list.includes(r.title)) editCopy({ dishes: [...new Set(list.map((d) => (d === r.title ? title : d)))].join(', ') })
    editRecipe(r.uid, { title })
    return true
  }

  // '레시피 추가': 새 요리를 '이렇게 드세요'에 넣고, 직접 쓰거나 AI에게 맡깁니다.
  const addRecipe = (withAI) => {
    const title = dishName(adding?.name)
    const fail = (error) => setAdding({ ...adding, error })
    if (!title) return fail('요리 이름을 적어 주세요.')
    if (recipes.some((r) => r.title === title)) return fail('이미 레시피가 있는 요리예요.')
    const next = withDish(copy, title, recipes.map((r) => r.title))
    if (!next) return fail(`레시피는 ${MAX_RECIPES}개까지예요. 하나를 빼고 넣어 주세요.`)
    if (next !== copy) editCopy({ dishes: next.dishes })
    setAdding(null)
    if (withAI) writeRecipes([title], next)
    else writeMyself(title)
  }

  // '저장된 레시피에서 고르기': 이 원물로 저장된 레시피(다른 상품·관리자 것 포함)를 골라 넣습니다. AI 비용이 들지 않습니다.
  const openSaved = async () => {
    setAdding(null)
    setSavedList({ loading: true })
    const res = await fetch(`/api/products/recipes?${new URLSearchParams({ produce: recipeKey })}`).catch(() => null)
    const data = await res?.json().catch(() => null)
    if (!res?.ok || !data?.recipes) {
      setSavedList({ error: '저장된 레시피를 불러오지 못했어요. 잠시 후 다시 눌러 주세요.' })
      return
    }
    setSavedList({ key: data.key, recipes: data.recipes })
  }
  const pickSaved = (saved) => {
    const next = withDish(copy, saved.title, recipes.map((r) => r.title))
    if (!next) return
    if (next !== copy) editCopy({ dishes: next.dishes })
    setRecipes((list) => [...list, recipeToEditable(saved, { key: savedList.key, source: saved.source })])
    setSavedList(null)
  }

  // 고치는 상품의 요리로 저장된 레시피를 불러옵니다. 못 불러오면 저장 때 레시피를 건드리지 않습니다.
  const loadRecipes = async (productId) => {
    const controller = new AbortController()
    recipeRequest.current = controller
    setRecipeLoading('load')
    const res = await fetch(`/api/products/recipes?product=${productId}`, { signal: controller.signal }).catch(() => null)
    const data = await res?.json().catch(() => null)
    if (controller.signal.aborted) return
    setRecipeLoading(false)
    if (!res?.ok || !data?.recipes) {
      setRecipeError('저장된 레시피를 불러오지 못했어요. 새로고침 후 다시 ‘고치기’를 눌러 주세요.')
      return
    }
    setRecipes(data.recipes.map((r) => recipeToEditable(r, { key: data.key, source: 'ai' })))
    setSavedRecipeTitles(data.recipes.map((r) => r.title))
  }

  // ── 폼 비우기 · 고치기 ──
  const reset = () => {
    copyRequest.current?.abort()
    recipeRequest.current?.abort()
    setRecipes([])
    setSavedRecipeTitles([])
    setRecipeLoading(false)
    setRecipeError('')
    setRecipeWriting([])
    setAdding(null)
    setSavedList(null)
    setPreviewing(false)
    setForm(emptyValues())
    setLegal({})
    setDetails({})
    setPhotos({})
    setPhotoError(null)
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
    loadRecipes(product.id)
  }

  // 고치기 폼은 '고치기'를 눌렀을 때만 그려지므로, 그려진 뒤에 폼으로 스크롤합니다.
  useEffect(() => {
    if (editing) formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [editing])

  // 저장(작성 중)과 판매 시작을 나눕니다.
  // 법정 표시 항목을 한 번에 다 적기는 어려우므로, 먼저 저장해 두고 나중에 '고치기'로 채웁니다.
  const save = (publish) => async (e) => {
    e.preventDefault()
    setTried(true)
    setSaveError('')
    if (!form.name.trim() || !optionsOk) return
    if (publish && missing.length) return

    // '이렇게 드세요'에 남은 요리의 레시피만 저장하고, 불러왔다가 뺀 레시피는 지웁니다.
    // 저장된 레시피를 고치지 않고 그대로 쓴 것은 다시 보내지 않습니다(같은 원물이면 상품 페이지에 이미 보임).
    const kept = recipes.filter((r) => dishes.includes(r.title))
    const changed = kept.filter((r) => r.edited || r.from?.key !== recipeKey)
    const empty = changed.find((r) => !linesOf(r.steps).length)
    if (empty) {
      setSaveError(`‘${empty.title}’ 레시피의 만드는 법을 한 줄 이상 적어 주세요. 안 넣으려면 ‘이 레시피 빼기’를 눌러 주세요.`)
      return
    }

    setSaving(true)
    const body = payload({
      publish,
      ...(copy && {
        copy: { ...toSaved(copy), sourceHash: copyMeta?.sourceHash, generatedAt: copyMeta?.generatedAt, edited: copyMeta?.edited },
      }),
      recipes: changed.map(recipeToSaved),
      removedRecipes: savedRecipeTitles.filter((t) => !kept.some((r) => r.title === t)),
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
  // 다시 팔 때는 목록 안에 단위별 수량 칸만 엽니다. (단위가 없는 옛 상품은 '고치기'로)
  const toggleSoldOut = (item) => {
    if (item.status !== 'soldout') return patchItem(item.id, { stock: 0 })
    if (!item.options?.length) return startEdit(item)
    setRestock(restock?.id === item.id ? null : { id: item.id, values: {}, saving: false, error: '' })
  }
  const submitRestock = async (event) => {
    event.preventDefault()
    const stocks = Object.fromEntries(
      Object.entries(restock.values)
        .filter(([, v]) => v.trim() !== '')
        .map(([id, v]) => [id, Number(v)]),
    )
    if (!Object.values(stocks).some((n) => n > 0)) {
      setRestock({ ...restock, error: '한 단위 이상 수량을 적어 주세요.' })
      return
    }
    setRestock({ ...restock, saving: true, error: '' })
    const res = await fetch(`/api/products/${restock.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stocks }),
    }).catch(() => null)
    const data = await res?.json().catch(() => null)
    if (!data?.product) {
      setRestock((r) => r && { ...r, saving: false, error: data?.error ?? '바꾸지 못했어요. 잠시 후 다시 눌러 주세요.' })
      return
    }
    setItems((list) => list.map((it) => (it.id === data.product.id ? data.product : it)))
    setRestock(null)
  }
  const removeItem = async (item) => {
    if (!window.confirm(`‘${item.name}’을(를) 지울까요? 되돌릴 수 없어요.`)) return
    const res = await fetch(`/api/products/${item.id}`, { method: 'DELETE' }).catch(() => null)
    if (!res?.ok) {
      window.alert('지우지 못했어요. 잠시 후 다시 눌러 주세요.')
      return
    }
    const data = res.status === 204 ? null : await res.json().catch(() => null)
    if (data?.hidden) {
      // 주문 기록이 있는 상품은 지우지 않고 숨깁니다 (구매 후기·주문 내역 보존)
      setItems((list) => list.map((it) => (it.id === item.id ? { ...it, status: 'hidden' } : it)))
      window.alert('주문 기록이 있어 지우지 않고 숨겼어요. 손님에게는 보이지 않아요.')
    } else {
      setItems((list) => list.filter((it) => it.id !== item.id))
    }
    if (editing === item.id) reset()
  }

  // 상품 관리 탭: 상태별 개수. 고른 탭의 상품이 다 없어지면(예: 마지막 품절 상품을 다시 팔기) 전체로 돌아갑니다.
  const counts = {}
  for (const it of items) counts[it.status] = (counts[it.status] ?? 0) + 1
  const shownFilter = filter === 'all' || counts[filter] ? filter : 'all'
  const shownItems = shownFilter === 'all' ? items : items.filter((it) => it.status === shownFilter)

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
      <SellerBar farmer={farmer} />

      <div className="mk-wrap mk-studio__layout">
        <div className="mk-studio__main">
          <header className="mk-studio__head">
            <div>
              <h1>상품 관리</h1>
              <p className="mk-form__hint">다 팔리면 ‘품절로 바꾸기’만 누르세요. 내용을 바꾸려면 ‘고치기’를 누르세요.</p>
            </div>
            <Link href="/seller/register" className="mk-btn mk-btn--green">
              + 상품 등록
            </Link>
          </header>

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

          {/* 새 상품은 '상품 등록'(/seller/register)에서 올립니다. 이 폼은 '고치기'를 눌렀을 때만 보입니다. */}
          {editing && (
          <div className="mk-studio__row" ref={formRef}>
            <form className="mk-panel mk-form" onSubmit={save(true)} noValidate>
              <div>
                <h2 className="mk-form__title">상품 고치기</h2>
                <p className="mk-form__hint">
                  <span className="mk-req">*</span> 표시만 채우면 바로 판매할 수 있어요. 여기 적은 내용만 상품 페이지에 나가요.
                  다 못 채우셨으면 ‘작성 중으로 저장’을 눌러 두고 나중에 이어서 하세요.
                </p>
                <button type="button" className="mk-link-btn" onClick={reset}>
                  고치기 그만두기
                </button>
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
                {photoError && photoError.slot !== DETAIL_IMAGE_SLOT && <span className="mk-field__error">{photoError.message}</span>}
                <span className="mk-field__hint">1장은 꼭 넣어 주세요. 어느 칸이든 괜찮고, 넣은 사진만 상품 페이지에 보여요.</span>
              </div>

              <div className="mk-field">
                <span className="mk-field__label">상세 이미지 (선택)</span>
                <div className="mk-photos">
                  <div className="mk-photo mk-photo--detail">
                    {photos[DETAIL_IMAGE_SLOT] ? (
                      <>
                        <img src={photos[DETAIL_IMAGE_SLOT]} alt="상세 이미지" />
                        <button type="button" className="mk-photo__remove" onClick={() => removePhoto(DETAIL_IMAGE_SLOT)} aria-label="상세 이미지 빼기">
                          ×
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="mk-photo-add"
                        onClick={() => pickPhoto(DETAIL_IMAGE_SLOT)}
                        disabled={uploading[DETAIL_IMAGE_SLOT]}
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <rect x="6" y="3" width="12" height="18" rx="2" />
                          <path d="M9 8h6M9 12h6M9 16h4" />
                        </svg>
                        {uploading[DETAIL_IMAGE_SLOT] ? '올리는 중…' : '이미지 넣기'}
                      </button>
                    )}
                  </div>
                </div>
                {photoError?.slot === DETAIL_IMAGE_SLOT && <span className="mk-field__error">{photoError.message}</span>}
                <span className="mk-field__hint">
                  세로로 긴 상품 설명 이미지가 있으면 넣어 주세요. 상품 설명 맨 위에 그대로 보여요. 없으면 비워 두세요.
                </span>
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
                    <p>위 내용을 다 적고 ‘AI로 채우기’를 누르면 소개 문구·태그·제철과 요리 레시피를 채워 드려요. 읽어 보고 고쳐 주세요.</p>
                  </div>
                  <button
                    type="button"
                    className="mk-btn mk-btn--outline"
                    disabled={copyLoading || Boolean(recipeLoading) || !canAskAI}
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
                        태그 ({shownTags.length}/{MAX_TAGS})
                      </span>
                      <div className="mk-choices" role="group" aria-labelledby="copy-tags">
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
                          <label htmlFor="copy-produce">시세 비교할 농산물</label>
                          {/* 원물이 50개가 넘어 버튼 대신 종류별로 묶은 목록에서 고릅니다. AI가 먼저 골라 둡니다. */}
                          <select
                            id="copy-produce"
                            value={copy.produce_item ?? ''}
                            onChange={(e) => editCopy({ produce_item: e.target.value || null })}
                          >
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
                          <span className="mk-field__hint">상품 페이지에 시장 소매가(KAMIS)를 함께 보여 줘요.</span>
                        </div>
                      </>
                    )}
                  </>
                )}
              </section>

              {/* 레시피는 'AI로 채우기' 뒤에 요리마다 바로 씁니다. 같은 원물·요리로 저장된 레시피가 있으면 AI 없이 그것을 불러옵니다.
                  생산자가 읽고 고친 것을 상품과 함께 저장하고, 상품 페이지는 저장된 레시피만 보여 줍니다(손님이 누를 때 AI를 부르지 않음).
                  안 넣어도 판매할 수 있습니다. */}
              {copy && (
                <section className="mk-ai" aria-labelledby="ai-recipe-title" aria-busy={Boolean(recipeLoading)}>
                  <div className="mk-ai__head">
                    <div>
                      <strong id="ai-recipe-title">요리 레시피 (선택 · {MAX_RECIPES}개까지)</strong>
                      <p>‘이렇게 드세요’의 요리마다 레시피가 들어가요. 손님이 상품 페이지에서 요리를 누르면 보여요. 안 넣어도 판매할 수 있어요.</p>
                    </div>
                  </div>

                  {recipeLoading && (
                    <p className="mk-ai__status" role="status">
                      {recipeLoading === 'load'
                        ? '저장된 레시피를 불러오고 있어요…'
                        : `${recipeWriting.map((t) => `‘${t}’`).join(', ')} 레시피를 쓰고 있어요. 20초쯤 걸려요…`}
                    </p>
                  )}
                  {recipeError && (
                    <p className="mk-field__error" role="alert">
                      {recipeError}
                    </p>
                  )}

                  {/* 레시피가 없는 요리: AI가 못 썼거나, 생산자가 '이렇게 드세요'에 직접 적었거나, 레시피를 뺀 요리 */}
                  {!recipeLoading &&
                    missingDishes.map((d) => (
                      <div className="mk-recipe-missing" key={d}>
                        <span>‘{d}’ 레시피가 없어요</span>
                        <button
                          type="button"
                          className="mk-btn mk-btn--outline mk-btn--sm"
                          disabled={recipesFull || !canAskAI}
                          onClick={() => writeRecipes([d])}
                        >
                          AI로 쓰기
                        </button>
                        <button type="button" className="mk-btn mk-btn--outline mk-btn--sm" disabled={recipesFull} onClick={() => writeMyself(d)}>
                          직접 쓰기
                        </button>
                      </div>
                    ))}

                  {recipes.map((r, i) => (
                    <fieldset className="mk-recipe" key={r.uid}>
                      <legend>{r.title}</legend>
                      {!dishes.includes(r.title) && (
                        <p className="mk-field__error">‘이렇게 드세요’에 없는 요리라 저장하지 않아요.</p>
                      )}
                      {r.from && !r.edited && <p className="mk-field__hint">이미 저장된 레시피를 불러왔어요. 고치지 않으면 그대로 써요.</p>}
                      {r.own && (
                        <div className="mk-field">
                          <label htmlFor={`recipe-${i}-title`}>요리 이름</label>
                          {/* 다 적고 나서(칸을 벗어날 때) 바꿉니다. 한 글자씩 바꾸면 '이렇게 드세요'의 이름이 매번 바뀌어서요. */}
                          <input
                            id={`recipe-${i}-title`}
                            key={r.title}
                            defaultValue={r.title}
                            maxLength={DISH_MAX}
                            onBlur={(e) => {
                              if (!renameRecipe(r, e.target.value)) e.target.value = r.title
                            }}
                            onKeyDown={(e) => {
                              if (e.key !== 'Enter') return
                              e.preventDefault()
                              e.currentTarget.blur()
                            }}
                          />
                          <span className="mk-field__hint">‘이렇게 드세요’의 요리 이름도 같이 바뀌어요.</span>
                        </div>
                      )}
                      <div className="mk-field">
                        <label htmlFor={`recipe-${i}-summary`}>한 줄 설명</label>
                        <input
                          id={`recipe-${i}-summary`}
                          maxLength={80}
                          value={r.summary}
                          onChange={(e) => editRecipe(r.uid, { summary: e.target.value })}
                        />
                      </div>
                      <div className="mk-field">
                        <label htmlFor={`recipe-${i}-minutes`}>걸리는 시간 (분)</label>
                        <input
                          id={`recipe-${i}-minutes`}
                          inputMode="numeric"
                          maxLength={3}
                          value={r.cook_minutes}
                          onChange={(e) => editRecipe(r.uid, { cook_minutes: e.target.value.replace(/[^0-9]/g, '') })}
                          placeholder="예) 20"
                        />
                      </div>
                      <div className="mk-field">
                        <span className="mk-field__label" id={`recipe-${i}-difficulty`}>
                          난이도
                        </span>
                        <div className="mk-choices" role="group" aria-labelledby={`recipe-${i}-difficulty`}>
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
                      <div className="mk-field">
                        <label htmlFor={`recipe-${i}-ingredients`}>재료 (2인분)</label>
                        <textarea
                          id={`recipe-${i}-ingredients`}
                          rows={5}
                          value={r.ingredients}
                          onChange={(e) => editRecipe(r.uid, { ingredients: e.target.value })}
                          placeholder={'예) 배 1개\n생강 약간'}
                        />
                        <span className="mk-field__hint">한 줄에 하나씩 ‘재료 분량’으로 적어 주세요. 예) 배 1개</span>
                      </div>
                      <div className="mk-field">
                        <label htmlFor={`recipe-${i}-steps`}>만드는 법</label>
                        <textarea
                          id={`recipe-${i}-steps`}
                          rows={6}
                          value={r.steps}
                          onChange={(e) => editRecipe(r.uid, { steps: e.target.value })}
                        />
                        <span className="mk-field__hint">한 줄에 한 단계씩 적어 주세요.</span>
                      </div>
                      <div className="mk-recipe-add__row">
                        <button
                          type="button"
                          className="mk-btn mk-btn--outline mk-btn--sm"
                          disabled={Boolean(recipeLoading) || !canAskAI}
                          onClick={() => rewriteRecipe(r)}
                        >
                          {r.own && !r.steps.trim() ? 'AI에게 맡기기' : 'AI로 다시 쓰기'}
                        </button>
                        <button type="button" className="mk-btn mk-btn--outline mk-btn--sm" onClick={() => removeRecipe(r.uid)}>
                          이 레시피 빼기
                        </button>
                      </div>
                    </fieldset>
                  ))}

                  {adding ? (
                    <div className="mk-recipe-add">
                      <div className="mk-field">
                        <label htmlFor="recipe-new-title">어떤 요리의 레시피인가요?</label>
                        <input
                          id="recipe-new-title"
                          maxLength={DISH_MAX}
                          value={adding.name}
                          onChange={(e) => setAdding({ name: e.target.value, error: '' })}
                          onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
                          placeholder="예) 배 깍두기"
                          aria-invalid={Boolean(adding.error)}
                        />
                        {adding.error && <span className="mk-field__error">{adding.error}</span>}
                        <span className="mk-field__hint">
                          {replaceable
                            ? `‘이렇게 드세요’의 ‘${replaceable}’ 대신 들어가요.`
                            : '‘이렇게 드세요’에도 같이 들어가 상품 페이지에 보여요.'}
                        </span>
                      </div>
                      <div className="mk-recipe-add__row">
                        <button type="button" className="mk-btn mk-btn--outline" onClick={() => addRecipe(false)}>
                          직접 쓰기
                        </button>
                        <button
                          type="button"
                          className="mk-btn mk-btn--green"
                          disabled={Boolean(recipeLoading) || !canAskAI}
                          onClick={() => addRecipe(true)}
                        >
                          AI로 쓰기
                        </button>
                      </div>
                      <button type="button" className="mk-link-btn" onClick={() => setAdding(null)}>
                        그만두기
                      </button>
                    </div>
                  ) : (
                    <div className="mk-recipe-add__row">
                      <button
                        type="button"
                        className="mk-btn mk-btn--outline"
                        disabled={recipesFull || Boolean(recipeLoading)}
                        onClick={() => {
                          setSavedList(null)
                          setAdding({ name: '', error: '' })
                        }}
                      >
                        ＋ 레시피 추가
                      </button>
                      <button
                        type="button"
                        className="mk-btn mk-btn--outline"
                        disabled={recipesFull || Boolean(recipeLoading) || !recipeKey}
                        onClick={openSaved}
                      >
                        저장된 레시피에서 고르기
                      </button>
                    </div>
                  )}
                  {recipesFull && (
                    <p className="mk-field__hint">레시피는 {MAX_RECIPES}개까지예요. 다른 요리를 넣으려면 먼저 ‘이 레시피 빼기’를 눌러 주세요.</p>
                  )}

                  {savedList && !adding && (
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
                            <span className="mk-field__label" id="recipe-saved">
                              ‘{savedList.key}’ 레시피예요. 넣을 요리를 누르세요.
                            </span>
                            <div className="mk-choices" role="group" aria-labelledby="recipe-saved">
                              {pickable.map((saved) => (
                                <button key={saved.title} type="button" className="mk-choice" onClick={() => pickSaved(saved)}>
                                  {saved.title}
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
                  )}
                </section>
              )}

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
                <button
                  type="button"
                  className="mk-btn mk-btn--outline mk-preview-btn"
                  onClick={() => setPreviewing(true)}
                  disabled={!canAskAI || recipeLoading === 'write'}
                >
                  상품 페이지 미리보기
                </button>
                {/* AI가 레시피를 쓰는 중에 저장하면 쓰던 레시피가 사라지므로 잠시 막습니다. */}
                <button type="button" className="mk-btn mk-btn--outline" onClick={save(false)} disabled={saving || recipeLoading === 'write'}>
                  작성 중으로 저장
                </button>
                <button type="submit" className="mk-btn mk-btn--green mk-submit" disabled={!canPublish || saving || recipeLoading === 'write'}>
                  {saving ? '저장하는 중…' : editing ? '고친 내용으로 판매하기' : '판매 시작하기'}
                </button>
              </div>
            </form>

            <aside className="mk-preview" aria-label="구매자 화면 미리보기">
              <span className="mk-preview__label">구매자에게 이렇게 보여요</span>
              <MarketCard product={preview} farmer={farmer} href={null} />
              {/* 카드만으로는 상품 페이지 모습을 알기 어려워, 실제 상품 페이지 화면에 지금 적은 값을 넣어 띄웁니다. */}
              <button
                type="button"
                className="mk-btn mk-btn--outline mk-preview-btn"
                onClick={() => setPreviewing(true)}
                disabled={!canAskAI || recipeLoading === 'write'}
              >
                상품 페이지 미리보기
              </button>
              {!canAskAI && <span className="mk-field__hint">상품 이름과 판매 단위·가격을 적으면 볼 수 있어요.</span>}
            </aside>
          </div>
          )}

          <section className="mk-panel" id="mine" aria-label="내 상품 목록">
            {items.length === 0 ? (
              <div className="mk-mine__empty">
                <p>아직 올린 상품이 없어요.</p>
                <Link href="/seller/register" className="mk-btn mk-btn--green">
                  첫 상품 등록하기
                </Link>
              </div>
            ) : (
              <>
                <div className="mk-mine__tabs" role="group" aria-label="상태별로 보기">
                  {FILTERS.filter(([id]) => id === 'all' || counts[id]).map(([id, label]) => (
                    <button key={id} type="button" aria-pressed={shownFilter === id} onClick={() => setFilter(id)}>
                      {label} <span>{id === 'all' ? items.length : counts[id]}</span>
                    </button>
                  ))}
                </div>
                <ul className="mk-mine">
                  {shownItems.map((it) => {
                    const status = STATUS[it.status] ?? STATUS.hidden
                    const draft = it.status === 'draft'
                    const soldOut = it.status === 'soldout'
                    const live = PUBLIC_STATUS.includes(it.status)
                    const units = it.options?.length ? it.options.map((o) => o.label).join(' · ') : it.unit
                    const lowest = it.options?.length ? Math.min(...it.options.map((o) => o.price)) : it.price
                    const image = it.images?.[0]?.url
                    const note = draft
                      ? '손님에게 안 보여요. 빠진 항목을 채우면 판매할 수 있어요.'
                      : it.status === 'hidden'
                        ? it.hidden_reason
                          ? `관리자가 숨겼어요 (사유: ${it.hidden_reason})`
                          : '손님에게 안 보여요.'
                        : soldOut
                          ? '손님에게 품절로 보여요.'
                          : `재고 ${it.stock}개 남음`
                    return (
                      <li key={it.id} className={editing === it.id ? 'is-editing' : undefined}>
                        {image ? <img src={image} alt="" /> : <span className="mk-mine__noimg" aria-hidden="true" />}
                        <div className="mk-mine__info">
                          <span className="mk-mine__name">
                            <span className={`mk-mine__badge is-${status.tone}`}>{status.label}</span>
                            <strong>{it.name}</strong>
                          </span>
                          <span>
                            {units} · {formatPrice(lowest)}
                            {it.options?.length > 1 && '~'}
                          </span>
                          <span className={`mk-mine__note is-${status.tone}`}>{note}</span>
                          {live && (
                            <Link className="mk-mine__page" href={`/products/${it.slug}`}>
                              상품 페이지 보기 →
                            </Link>
                          )}
                        </div>
                        <div className="mk-mine__actions">
                          <button
                            type="button"
                            className={`mk-btn mk-btn--sm ${draft ? 'mk-btn--green' : 'mk-btn--outline'}`}
                            onClick={() => startEdit(it)}
                            disabled={editing === it.id}
                          >
                            {editing === it.id ? '고치는 중' : draft ? '이어서 쓰기' : '고치기'}
                          </button>
                          {live && (
                            <button
                              type="button"
                              className={`mk-btn mk-btn--sm mk-mine__toggle${soldOut ? ' is-soldout' : ''}`}
                              onClick={() => toggleSoldOut(it)}
                              aria-expanded={soldOut ? restock?.id === it.id : undefined}
                            >
                              {soldOut ? '다시 팔기' : '품절로 바꾸기'}
                            </button>
                          )}
                          <button type="button" className="mk-mine__delete" onClick={() => removeItem(it)} aria-label={`${it.name} 지우기`}>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
                            </svg>
                            지우기
                          </button>
                        </div>
                        {restock?.id === it.id && (
                          <form className="mk-mine__restock" onSubmit={submitRestock}>
                            <p>
                              <strong>단위마다 팔 수량을 적어 주세요.</strong> 비워 둔 단위는 품절로 남아요.
                            </p>
                            <div className="mk-mine__restock-fields">
                              {it.options.map((o) => (
                                <label key={o.id}>
                                  <span>{o.label}</span>
                                  <input
                                    type="number"
                                    inputMode="numeric"
                                    min="0"
                                    step="1"
                                    placeholder="0"
                                    value={restock.values[o.id] ?? ''}
                                    onChange={(e) => setRestock({ ...restock, values: { ...restock.values, [o.id]: e.target.value }, error: '' })}
                                  />
                                  개
                                </label>
                              ))}
                            </div>
                            {restock.error && (
                              <p className="mk-mine__restock-error" role="alert">
                                {restock.error}
                              </p>
                            )}
                            <div className="mk-mine__restock-actions">
                              <button type="submit" className="mk-btn mk-btn--sm mk-btn--green" disabled={restock.saving}>
                                {restock.saving ? '바꾸는 중…' : '다시 팔기 시작'}
                              </button>
                              <button type="button" className="mk-btn mk-btn--sm mk-btn--outline" onClick={() => setRestock(null)}>
                                그만두기
                              </button>
                            </div>
                          </form>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </>
            )}
          </section>
        </div>
      </div>

      {previewing && (
        <ProductPreview
          onClose={closePreview}
          page={previewPage({
            form,
            legal,
            details,
            photos,
            copy,
            dishes,
            // 상품 페이지 레시피 창과 같은 모양. 저장된 레시피를 그대로 쓴 것은 원래 출처(관리자·공공)대로 보입니다.
            recipes: recipes.map((r) => ({
              ...recipeToSaved(r),
              image_url: r.image_url,
              source: r.from && !r.edited ? r.from.source : 'ai',
            })),
            farmer,
            profile,
            saved: editing ? items.find((it) => it.id === editing) : null,
          })}
        />
      )}
    </div>
  )
}
