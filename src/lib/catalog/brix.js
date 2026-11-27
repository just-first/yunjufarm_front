import 'server-only'
import { db, must } from '@/lib/db/supabase.js'
import { contentMatchesType } from '@/lib/storage/imageType.js'
import { toBrixView } from './brixCertificate.js'

// 상품 당도 성적서 읽기·저장·지우기 (표: product_brix_certificates, 0040)
//
// - 표가 아직 없으면(마이그레이션 적용 전) 읽기는 "없음"으로 답합니다. 상품 상세는 지금과 똑같이 보입니다.
// - 결과지 사진은 비공개 버킷 seller-documents의 '<판매자 id>/brix/<상품 id>/<시각>.<확장자>'에 둡니다.
//   화면(손님)에는 내보내지 않고 증빙으로만 보관합니다.
// - 이 파일은 소유권을 확인하지 않습니다. 부르는 API가 requireProductOwner로 먼저 확인합니다.

const TABLE = 'product_brix_certificates'
const BUCKET = 'seller-documents'
const COLUMNS = 'product_id, seller_id, brix, measured_on, agency, sample_note, document_path, updated_at'
// seller-documents 버킷이 받는 사진 형식 (webp는 버킷에서 받지 않음)
const DOC_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png' }
export const DOC_MAX_BYTES = 8 * 1024 * 1024 // 버킷 제한(10MB)보다 조금 작게

/** 표가 아직 없을 때 나는 오류인지 (PostgREST: PGRST205, Postgres: 42P01) */
export const isTableMissing = (error) => ['PGRST205', '42P01'].includes(error?.code)

/** 손님 화면용: 상품의 성적서 → { brix: '13.2', measuredOn, agency, sampleNote } | null. 어떤 오류든 null(상세 화면은 그대로) */
export async function getProductBrix(productId) {
  try {
    const { data, error } = await db().from(TABLE).select(COLUMNS).eq('product_id', productId).maybeSingle()
    if (error) {
      if (!isTableMissing(error)) console.error('[brix] 성적서를 읽지 못했습니다', error.message)
      return null
    }
    return toBrixView(data)
  } catch (error) {
    console.error('[brix] 성적서를 읽지 못했습니다', error?.message)
    return null
  }
}

/** 판매자 화면용: { ready: false } = 표 준비 전, { ready: true, certificate: view|null, hasDocument } */
export async function getOwnBrix(productId) {
  const { data, error } = await db().from(TABLE).select(COLUMNS).eq('product_id', productId).maybeSingle()
  if (error) {
    if (isTableMissing(error)) return { ready: false, certificate: null, hasDocument: false }
    must({ data, error })
  }
  return { ready: true, certificate: toBrixView(data), hasDocument: Boolean(data?.document_path) }
}

/**
 * 'data:image/jpeg;base64,...' → { type, ext, bytes } | { error }
 * 사진 형식 이름과 실제 내용(매직 바이트)이 같아야 받습니다.
 */
export function decodeDocument(dataUrl) {
  const match = typeof dataUrl === 'string' ? dataUrl.match(/^data:(image\/(?:jpeg|png));base64,([A-Za-z0-9+/=]+)$/) : null
  if (!match) return { error: '결과지 사진은 JPG·PNG로 올려 주세요.' }
  const bytes = Buffer.from(match[2], 'base64')
  if (bytes.length === 0 || bytes.length > DOC_MAX_BYTES) return { error: '사진이 너무 커요. 다시 찍어 올려 주세요.' }
  if (!contentMatchesType(bytes, match[1])) return { error: '결과지 사진은 JPG·PNG로 올려 주세요.' }
  return { type: match[1], ext: DOC_TYPES[match[1]], bytes }
}

/**
 * 판매자가 확인한 값을 저장합니다. 결과지 사진이 새로 오면 올리고, 예전 사진은 지웁니다.
 * @param {{ productId: string, sellerId: string, value: object, document?: {type, ext, bytes} }} input value는 validateCertificate().value
 * @returns {Promise<{ ready: false } | { ready: true, certificate: object }>}
 */
export async function saveBrix({ productId, sellerId, value, document }) {
  const before = await db().from(TABLE).select('document_path').eq('product_id', productId).maybeSingle()
  if (before.error) {
    if (isTableMissing(before.error)) return { ready: false }
    must(before)
  }
  const oldPath = before.data?.document_path ?? null

  let newPath = null
  if (document) {
    newPath = `${sellerId}/brix/${productId}/${Date.now()}.${document.ext}`
    must(await db().storage.from(BUCKET).upload(newPath, document.bytes, { contentType: document.type, upsert: false }))
  }

  const row = {
    product_id: productId,
    seller_id: sellerId,
    ...value,
    document_path: newPath ?? oldPath,
    updated_at: new Date().toISOString(),
  }
  const saved = await db().from(TABLE).upsert(row, { onConflict: 'product_id' }).select(COLUMNS).single()
  if (saved.error) {
    // 표에 못 넣었으면 방금 올린 사진은 남기지 않습니다.
    if (newPath) await db().storage.from(BUCKET).remove([newPath]).catch(() => {})
    if (isTableMissing(saved.error)) return { ready: false }
    must(saved)
  }
  if (newPath && oldPath && oldPath !== newPath) await db().storage.from(BUCKET).remove([oldPath]).catch(() => {})
  return { ready: true, certificate: toBrixView(saved.data) }
}

/** 성적서와 결과지 사진을 지웁니다. 표가 없으면 { ready: false } */
export async function deleteBrix(productId) {
  const removed = await db().from(TABLE).delete().eq('product_id', productId).select('document_path')
  if (removed.error) {
    if (isTableMissing(removed.error)) return { ready: false }
    must(removed)
  }
  const paths = (removed.data ?? []).map((r) => r.document_path).filter(Boolean)
  if (paths.length) await db().storage.from(BUCKET).remove(paths).catch(() => {})
  return { ready: true }
}
