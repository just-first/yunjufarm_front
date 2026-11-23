// 생산자 센터 '상품 페이지 미리보기'에 넘길 값. 저장 전 폼 값을, 저장했을 때의 상품 행 모양으로 바꾼 뒤
// 실제 상품 페이지와 같은 toPage()(src/lib/catalog/productView.js)로 화면 값을 만듭니다.
// 행을 만드는 기준은 서버 저장(src/lib/catalog/sellerProducts.js toRows)과 같습니다. 거기를 바꾸면 여기도 맞춰 주세요.

import { inheritedValues } from '@/data/sellerProfile.js'
import { toPage, optionName } from '@/lib/catalog/productView.js'
import { DETAIL_IMAGE_SLOT, NOTE_MAX, PHOTO_SLOTS, detailFields, kindExtra, legalFields, toProductionYear } from './productForm.js'

const toInt = (value) => Number(String(value ?? '').replace(/[^0-9]/g, '')) || 0
const pickFields = (fields, values) =>
  Object.fromEntries(fields.map((f) => [f.key, String(values?.[f.key] ?? '').trim()]).filter(([, v]) => v))

/**
 * @param {object} state
 * @param {object} state.form 기본 칸 (이름·종류·판매 단위·수확·메모)
 * @param {object} state.legal 법정 표시 칸
 * @param {object} state.details 상세 페이지 선택 칸
 * @param {Record<string, string>} state.photos { 자리: 주소 }
 * @param {object | null} state.copy 소개 문구 (화면에서 고치는 모양: description은 글, dishes는 요리 이름 배열로 따로)
 * @param {string[]} state.dishes '이렇게 드세요' 요리
 * @param {object[]} state.recipes 저장될 레시피 { title, summary, cook_minutes, difficulty, ingredients, steps, source }
 * @param {object} state.farmer 농가 / state.profile 판매자 정보
 * @param {object} [state.saved] 고치는 중이면 저장된 상품 (가격 갱신일·구매 제한)
 */
export function previewPage({ form, legal, details, photos, copy, dishes, recipes, farmer, profile, saved }) {
  const options = form.options.map((o) => {
    const amount = Number(o.amount)
    const note = String(o.note ?? '').trim().slice(0, NOTE_MAX) || null
    return { label: optionName({ amount, unit: o.unit, note }), amount, amount_unit: o.unit, note, price: toInt(o.price), stock: toInt(o.stock) }
  })
  const [main] = options
  const stock = options.reduce((sum, o) => sum + o.stock, 0)
  const base = form.category === 'base'

  const extra = pickFields(detailFields(form.category), details)
  if (extra.shelf_life_days) extra.shelf_life_days = toInt(extra.shelf_life_days)
  const facts = {
    ...inheritedValues(profile, farmer),
    ...pickFields(legalFields(form.category), legal),
    ...extra,
    net_weight: options.map((o) => o.label).join(' / '),
    quantity: options.filter((o) => o.note).map((o) => `${o.label} ${o.note}`).join(' / ') || null,
    harvest_note: form.harvest_note.trim() || null,
    seller_note: form.seller_note.trim() || null,
    season: (!base && copy?.season.trim()) || null,
    production_year: toProductionYear(form),
    extra: { price_basis: form.price_basis, ...kindExtra(form) },
  }
  for (const key of Object.keys(facts)) if (facts[key] === '') facts[key] = null

  const row = {
    slug: 'preview',
    category: form.category,
    name: form.name.trim(),
    unit: main.label,
    price: main.price,
    stock,
    status: stock > 0 ? 'active' : 'soldout',
    max_per_order: saved?.max_per_order ?? null,
    // 새로 저장하면 오늘이 가격 갱신일입니다. 고칠 때는 가격이 그대로면 저장된 날짜가 남습니다.
    price_updated_at: saved?.price_updated_at ?? new Date().toISOString(),
    produce_item: (!base && copy?.produce_item) || null,
    options,
    facts,
    images: [...PHOTO_SLOTS.map((p) => p.slot), DETAIL_IMAGE_SLOT].filter((slot) => photos[slot]).map((slot) => ({ slot, url: photos[slot] })),
    copy: copy && {
      summary: copy.summary.trim(),
      description: copy.description.split(/\n+/).map((p) => p.trim()).filter(Boolean).slice(0, 3),
      taste: copy.taste.trim(),
      storage_tip: copy.storage_tip.trim(),
      dishes,
      tags: copy.tags,
      seo_description: copy.seo_description.trim(),
    },
  }

  const shown = recipes.filter((r) => dishes.includes(r.title) && r.steps.length)
  return {
    ...toPage(row, {
      account: { farmer, profile },
      recipeCards: shown.map((r) => ({
        title: r.title,
        summary: r.summary || null,
        minutes: r.cook_minutes || null,
        difficulty: r.difficulty || null,
        image: r.image_url || null,
      })),
    }),
    previewRecipes: shown,
  }
}
