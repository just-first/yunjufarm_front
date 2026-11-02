// 휴대폰 사진은 한 장에 5~10MB라 그대로 보내면 느리고 저장소 한도(5MB)를 넘습니다.
// 브라우저에서 긴 변 1600px JPEG로 줄여 보냅니다. (보통 300KB 안팎)

const MAX_SIDE = 1600
const QUALITY = 0.85

/** @returns {Promise<Blob>} */
export async function shrinkImage(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('사진을 줄이지 못했어요.'))), 'image/jpeg', QUALITY),
  )
}

/** @returns {Promise<string>} 'data:image/jpeg;base64,...' */
export const toDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
