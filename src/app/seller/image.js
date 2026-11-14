// 휴대폰 사진은 한 장에 5~10MB라 그대로 보내면 느리고 저장소 한도(5MB)를 넘습니다.
// 브라우저에서 긴 변 1600px JPEG로 줄여 보냅니다. (보통 300KB 안팎)

const MAX_SIDE = 1600
const QUALITY = 0.85

/**
 * @param {File} file
 * @param {number} [maxSide] 긴 변 최대 길이. 메인 배너처럼 화면 폭 전체에 까는 사진은 크게(2400) 넘깁니다.
 * @returns {Promise<Blob>}
 */
export async function shrinkImage(file, maxSide = MAX_SIDE) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('사진을 줄이지 못했어요.'))), 'image/jpeg', QUALITY),
  )
}

// 상세 이미지는 세로로 아주 길어서(예: 860×12000) 긴 변 기준으로 줄이면 글씨가 안 보입니다.
// 그래서 가로 폭만 1000px로 맞춥니다. 세로가 너무 길면 휴대폰(특히 아이폰)이 그리지 못해 더 줄이고,
// 저장소 한도(5MB)를 넘으면 화질을 낮춰 다시 만듭니다.
const DETAIL_MAX_WIDTH = 1000
const DETAIL_MAX_HEIGHT = 16000
const DETAIL_MAX_BYTES = 5 * 1024 * 1024

/** @returns {Promise<Blob>} */
export async function shrinkDetailImage(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, DETAIL_MAX_WIDTH / bitmap.width, DETAIL_MAX_HEIGHT / bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  for (const quality of [QUALITY, 0.7, 0.55]) {
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
    if (!blob) throw new Error('사진을 줄이지 못했어요.')
    if (blob.size <= DETAIL_MAX_BYTES) return blob
  }
  throw new Error('상세 이미지가 너무 커요. 세로로 나눠 더 짧게 만들어 주세요.')
}

/** @returns {Promise<string>} 'data:image/jpeg;base64,...' */
export const toDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
