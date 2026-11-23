// 상품 화면(단계별 등록·고치기 SellerWizard · 상품 관리 SellerStudio)이 같이 쓰는 값 변환.
import { produceKind } from '@/data/marketItems.js'
import { cleanBlocks, detailFields, legalFields, parseLabel, toKind, toPriceBasis } from './productForm.js'

// AI 소개 문구(배열)를 고치기 쉬운 글자로, 저장할 때 다시 배열로 바꿉니다.
export const toEditable = (copy) => ({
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
export const toSaved = (copy) => ({ ...copy, dishes: copy.dishes.split(/[,\n]/) })
export const EMPTY_COPY = toEditable({})

/**
 * 저장된 상품(products + facts + images + copy) → 화면 값.
 * copyMeta: { sourceHash, generatedAt, warnings, edited } — 생산자가 직접 쓴 문구면 edited
 */
export function formFrom(product) {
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
    price_basis: toPriceBasis(f.extra?.price_basis),
    harvest_note: f.harvest_note ?? '',
    seller_note: f.seller_note ?? '',
    tax_type: product.tax_type ?? '',
    // 종류를 저장하기 전에 올린 상품은 원물(시세 비교 품목)로 짐작합니다.
    kind: product.category === 'produce' ? toKind(f.extra?.kind) || produceKind(product.produce_item) || '' : '',
    variety: f.extra?.variety ?? '',
    brix: f.extra?.brix == null ? '' : String(f.extra.brix),
    production_year: f.production_year == null ? '' : String(f.production_year),
    milled_on: f.extra?.milled_on ?? '',
    blocks: cleanBlocks(f.extra?.blocks),
  }
  const legal = pick(legalFields(product.category))
  const details = pick(detailFields(product.category))
  const photos = Object.fromEntries((product.images ?? []).map((i) => [i.slot, i.url]))
  const copy = product.copy ? toEditable({ ...product.copy, season: f.season, produce_item: product.produce_item }) : null
  const copyMeta = product.copy
    ? {
        sourceHash: product.copy.source_hash,
        generatedAt: product.copy.generated_at,
        warnings: product.copy.warnings ?? [],
        edited: product.copy.author === 'seller',
      }
    : null
  return { form, legal, details, photos, copy, copyMeta }
}
