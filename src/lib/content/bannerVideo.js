import 'server-only'
import { randomUUID } from 'node:crypto'
import { db, must } from '@/lib/db/supabase.js'

// 메인 배너 영상(mp4·webm)·GIF를 Supabase Storage의 banner-videos 버킷(공개 읽기)에 올립니다. (0031_banner_video.sql)
// 서버 함수(Vercel)는 4.5MB 넘는 요청을 못 받으므로, 파일은 서버를 거치지 않습니다.
// 서버는 관리자인지·형식·크기만 보고 1회용 업로드 주소를 내주고, 브라우저가 그 주소로 바로 올립니다.
// 버킷도 형식·크기(8MB)를 다시 막습니다.

const BUCKET = 'banner-videos'
export const MAX_VIDEO_BYTES = 8 * 1024 * 1024 // 버킷 file_size_limit과 같은 값
const TYPES = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'image/gif': 'gif' }

/**
 * @param {{type: unknown, size: unknown}} file 올릴 파일의 형식·크기(바이트)
 * @returns {Promise<{error: string, status?: number} | {path: string, token: string, url: string}>} url은 올린 뒤의 공개 주소
 */
export async function createBannerVideoUpload({ type, size }) {
  const ext = TYPES[type]
  if (!ext) return { error: 'MP4·WEBM 영상이나 GIF만 올릴 수 있어요.' }
  if (!(Number(size) > 0)) return { error: '파일 크기를 알 수 없어요.' }
  if (Number(size) > MAX_VIDEO_BYTES) return { error: '영상이 너무 커요. 8MB 이하로 올려 주세요. (15초 안팎 720p 권장)' }

  const path = `${randomUUID()}.${ext}`
  const { data, error } = await db().storage.from(BUCKET).createSignedUploadUrl(path)
  // 0031을 아직 안 돌려 버킷이 없으면 '처리하지 못했어요' 대신 할 일을 알려 줍니다.
  if (error && /not found|does not exist/i.test(error.message)) {
    return { error: '영상 저장소(banner-videos)가 아직 없어요. supabase/migrations/0031_banner_video.sql을 먼저 적용해 주세요.', status: 503 }
  }
  const { token } = must({ data, error })
  return { path, token, url: db().storage.from(BUCKET).getPublicUrl(path).data.publicUrl }
}
