// next/headers 가짜: 쿠키 없는 요청
export async function cookies() {
  return { get: () => undefined, getAll: () => [], set: () => {}, delete: () => {}, has: () => false }
}
export async function headers() {
  return new Headers()
}
