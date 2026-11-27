// node --import ./test/register.mjs --test ...  (package.json의 npm test)
// 시험용 모듈 해석기를 켭니다. 공개 주소·키는 가짜 값으로 둡니다 — 시험은 밖으로 요청을 보내지 않습니다.
import { register } from 'node:module'

process.env.NEXT_PUBLIC_SUPABASE_URL ||= 'https://example.supabase.co'
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||= 'test-publishable-key'
process.env.SUPABASE_SECRET_KEY ||= 'test-secret-key'

register('./loader.mjs', import.meta.url)
