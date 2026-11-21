import 'server-only'
import { randomUUID } from 'node:crypto'
import { db, must } from '@/lib/db/supabase.js'
import { contentMatchesType } from '@/lib/storage/imageType.js'

// 손님이 올리는 사진 (구매 후기·1:1 문의). 경로는 '{회원 uuid}/{임의 이름}'이라 Storage 정책(폴더 = auth.uid())과 맞습니다.
// - 구매 후기: review-images (공개 버킷) → 공개 주소를 reviews.images에 저장
// - 1:1 문의: inquiry-images (비공개 버킷, 개인정보가 찍힐 수 있음) → 경로를 inquiries.images에 저장하고,
//   보여 줄 때 서버가 1시간짜리 주소(signed URL)를 만듭니다.
// 화면은 올리기 전에 사진을 줄여 보내지만(src/app/seller/image.js), 서버도 형식·크기를 다시 봅니다.

export const MAX_BYTES = 5 * 1024 * 1024 // 버킷 file_size_limit과 같은 값
export const MAX_PHOTOS = 3
const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
const BUCKETS = { review: { id: 'review-images', public: true }, inquiry: { id: 'inquiry-images', public: false } }
const SIGNED_SECONDS = 3600
const FILE = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/i

export const isImageKind = (kind) => Object.hasOwn(BUCKETS, kind)

const publicPrefix = (kind) => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${BUCKETS[kind].id}/`

/**
 * @param {'review'|'inquiry'} kind
 * @returns {Promise<{error: string} | {url: string, path: string}>}
 */
export async function uploadUserImage(kind, file, userId) {
  const bucket = BUCKETS[kind]
  if (!bucket) return { error: '사진을 올릴 곳을 알 수 없어요.' }
  const ext = TYPES[file?.type]
  if (!ext) return { error: 'JPG·PNG·WEBP 사진만 올릴 수 있어요.' }
  if (file.size > MAX_BYTES) return { error: '사진이 너무 커요. 5MB 이하로 올려 주세요.' }
  const body = Buffer.from(await file.arrayBuffer())
  // 형식 이름만 사진이고 내용은 다른 파일(HTML 등)이면 받지 않습니다.
  if (!contentMatchesType(body, file.type)) return { error: 'JPG·PNG·WEBP 사진만 올릴 수 있어요.' }

  const path = `${userId}/${randomUUID()}.${ext}`
  must(
    await db()
      .storage.from(bucket.id)
      .upload(path, body, { contentType: file.type, cacheControl: '31536000' }),
  )
  if (bucket.public) return { path, url: db().storage.from(bucket.id).getPublicUrl(path).data.publicUrl }
  const { data } = await db().storage.from(bucket.id).createSignedUrl(path, SIGNED_SECONDS)
  return { path, url: data?.signedUrl ?? '' }
}

/** 구매 후기 사진 주소 확인: 우리 버킷의 '본인 폴더' 공개 주소만 받습니다. 최대 MAX_PHOTOS장 */
export function cleanReviewImages(list, userId) {
  if (list == null) return { images: [] }
  if (!Array.isArray(list)) return { error: '사진 목록 형식이 잘못됐어요.' }
  const images = [...new Set(list)]
  if (images.length > MAX_PHOTOS) return { error: `사진은 ${MAX_PHOTOS}장까지 붙일 수 있어요.` }
  const prefix = publicPrefix('review')
  const ok = images.every((u) => typeof u === 'string' && u.startsWith(prefix) && FILE.test(u.slice(prefix.length)) && u.slice(prefix.length).startsWith(`${userId}/`))
  return ok ? { images } : { error: '올린 사진만 붙일 수 있어요.' }
}

/** 1:1 문의 사진 경로 확인: 본인 폴더 경로만 받습니다. 최대 MAX_PHOTOS장 */
export function cleanInquiryImages(list, userId) {
  if (list == null) return { images: [] }
  if (!Array.isArray(list)) return { error: '사진 목록 형식이 잘못됐어요.' }
  const images = [...new Set(list)]
  if (images.length > MAX_PHOTOS) return { error: `사진은 ${MAX_PHOTOS}장까지 붙일 수 있어요.` }
  const ok = images.every((p) => typeof p === 'string' && FILE.test(p) && p.startsWith(`${userId}/`))
  return ok ? { images } : { error: '올린 사진만 붙일 수 있어요.' }
}

/** 문의 사진 경로들 → 경로별 잠깐 쓰는 주소 Map */
export async function signInquiryImages(paths) {
  const unique = [...new Set(paths.filter(Boolean))]
  if (!unique.length) return new Map()
  const { data, error } = await db().storage.from(BUCKETS.inquiry.id).createSignedUrls(unique, SIGNED_SECONDS)
  if (error) {
    console.error('[storage] 문의 사진 주소를 만들지 못했어요', error.message)
    return new Map()
  }
  return new Map((data ?? []).filter((d) => d.signedUrl).map((d) => [d.path, d.signedUrl]))
}
