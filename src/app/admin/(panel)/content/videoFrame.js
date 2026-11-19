// 영상의 한 장면을 JPEG로 뽑습니다. 메인 배너 영상의 대표 사진(영상이 뜨기 전·움직임 줄이기 손님에게 보이는 사진)에 씁니다.
// 첫 프레임은 검은 화면인 경우가 많아 기본은 1초 지점(짧은 영상은 길이의 10%)을 씁니다.

const MAX_SIDE = 2400 // 배너 사진과 같은 크기
const QUALITY = 0.85

/** 영상 정보(길이·가로세로)를 읽습니다. 다른 사이트 영상처럼 못 읽으면 throw */
export function loadVideo(src) {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video')
    video.muted = true
    video.playsInline = true
    video.preload = 'auto'
    video.crossOrigin = 'anonymous' // 저장소(다른 주소) 영상도 장면을 뽑을 수 있게
    video.onloadeddata = () => resolve(video)
    video.onerror = () => reject(new Error('영상을 열지 못했어요. MP4(H.264)나 WEBM인지 확인해 주세요.'))
    video.src = src
  })
}

export const defaultFrameTime = (duration) => (Number.isFinite(duration) ? Math.min(1, duration * 0.1) : 0)

/** 지금 화면에 멈춰 있는 장면을 JPEG Blob으로. 다른 사이트 영상이라 막히면 throw */
export function captureFrame(video) {
  const scale = Math.min(1, MAX_SIDE / Math.max(video.videoWidth, video.videoHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(video.videoWidth * scale)
  canvas.height = Math.round(video.videoHeight * scale)
  canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('장면을 뽑지 못했어요.'))), 'image/jpeg', QUALITY)
    } catch {
      reject(new Error('이 주소의 영상은 장면을 뽑을 수 없어요. 대표 사진을 따로 올려 주세요.'))
    }
  })
}

/** time초 지점으로 옮긴 뒤 그 장면을 뽑습니다. */
export function seekAndCapture(video, time) {
  return new Promise((resolve, reject) => {
    const done = () => captureFrame(video).then(resolve, reject)
    if (Math.abs(video.currentTime - time) < 0.01) return done()
    video.addEventListener('seeked', done, { once: true })
    video.currentTime = time
  })
}

/** 0:12 꼴 */
export const formatDuration = (sec) => {
  if (!Number.isFinite(sec)) return ''
  const s = Math.round(sec)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export const formatSize = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)}MB` : `${Math.max(1, Math.round(bytes / 1024))}KB`)
