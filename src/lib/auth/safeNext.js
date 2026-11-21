const MAX = 300
const INTERNAL_PATH = /^\/(?!\/)/
// URL 파서는 일부 제어 문자를 버리고 역슬래시를 경로 구분자로 읽습니다.
const UNSAFE_CHAR = /[\s\\\p{Cc}]/u
const BASE = 'http://same-site.invalid'

/** 이 사이트 안의 경로면 true */
export function isSafeNext(next) {
  if (typeof next !== 'string' || next.length > MAX || !INTERNAL_PATH.test(next) || UNSAFE_CHAR.test(next)) return false
  try {
    return new URL(next, BASE).origin === BASE
  } catch {
    return false
  }
}

/** 로그인 뒤 돌아갈 경로. 이 사이트 안의 경로가 아니면 '/' */
export const safeNext = (next) => (isSafeNext(next) ? next : '/')
