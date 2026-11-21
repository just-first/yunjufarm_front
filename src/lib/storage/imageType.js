// 올린 파일이 정말 사진인지 파일 앞부분(매직 바이트)으로 확인합니다.
// 브라우저가 보낸 형식(file.type)은 손님이 마음대로 바꿀 수 있어서, HTML 같은 파일을 image/jpeg라고 속여 올릴 수 있습니다.

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const ascii = (b, start, end) => String.fromCharCode(...b.subarray(start, end))

/** 파일 앞부분으로 본 형식. JPG·PNG·WEBP가 아니면 null */
export function sniffImageType(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes ?? [])
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b.length >= 8 && PNG.every((v, i) => b[i] === v)) return 'image/png'
  if (b.length >= 12 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP') return 'image/webp'
  return null
}

/** 파일 내용이 알린 형식(type)과 같은 사진이면 true */
export function contentMatchesType(bytes, type) {
  const actual = sniffImageType(bytes)
  return actual !== null && actual === type
}
