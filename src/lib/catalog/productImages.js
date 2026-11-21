import 'server-only'
import { randomUUID } from 'node:crypto'
import { db, must } from '@/lib/db/supabase.js'
import { contentMatchesType } from '@/lib/storage/imageType.js'

// 상품 사진을 Supabase Storage의 product-images 버킷(공개 읽기)에 올립니다. (0012_schema_fixes.sql 8장)
// 경로는 '판매자 uuid/임의 이름'으로, 로그인이 붙으면 Storage 정책(폴더 = auth.uid())과 그대로 맞습니다.
// 화면은 올리기 전에 사진을 줄여 보내지만(1600px JPEG), 서버도 형식·크기를 다시 봅니다.

const BUCKET = 'product-images'
export const MAX_BYTES = 5 * 1024 * 1024 // 버킷 file_size_limit과 같은 값
const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }

// 우리 버킷의 공개 주소만 상품 사진으로 받습니다. 아무 주소나 받으면 남의 사진·추적 픽셀을 걸 수 있습니다.
const publicPrefix = () => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${BUCKET}/`
export const isProductImageUrl = (url) =>
  typeof url === 'string' && url.startsWith(publicPrefix()) && !escapesBucket(url.slice(publicPrefix().length))

// '../'로 버킷 밖을 가리키는지. '%2e%2e'처럼 인코딩해 숨긴 것도 풀어서 봅니다. 풀 수 없는 주소는 막습니다.
function escapesBucket(path) {
  let current = path
  for (let i = 0; i < 3; i += 1) {
    if (current.includes('..') || current.includes('\\')) return true
    let decoded
    try {
      decoded = decodeURIComponent(current)
    } catch {
      return true
    }
    if (decoded === current) return false
    current = decoded
  }
  return true
}

/**
 * @param {File} file
 * @param {string} sellerId seller_profiles.user_id
 * @returns {Promise<{error: string} | {url: string}>}
 */
export async function uploadProductImage(file, sellerId) {
  return uploadToFolder(file, sellerId)
}

/**
 * 관리자 → 콘텐츠 관리 → 메인 배너 사진. 같은 버킷의 banners/ 폴더에 올립니다.
 * @param {File} file
 * @returns {Promise<{error: string} | {url: string}>}
 */
export async function uploadBannerImage(file) {
  return uploadToFolder(file, 'banners')
}

async function uploadToFolder(file, folder) {
  const ext = TYPES[file?.type]
  if (!ext) return { error: 'JPG·PNG·WEBP 사진만 올릴 수 있어요.' }
  if (file.size > MAX_BYTES) return { error: '사진이 너무 커요. 5MB 이하로 올려 주세요.' }
  const body = Buffer.from(await file.arrayBuffer())
  // 형식 이름만 사진이고 내용은 다른 파일(HTML 등)이면 받지 않습니다.
  if (!contentMatchesType(body, file.type)) return { error: 'JPG·PNG·WEBP 사진만 올릴 수 있어요.' }

  const path = `${folder}/${randomUUID()}.${ext}`
  must(
    await db()
      .storage.from(BUCKET)
      .upload(path, body, { contentType: file.type, cacheControl: '31536000' }),
  )
  return { url: db().storage.from(BUCKET).getPublicUrl(path).data.publicUrl }
}
