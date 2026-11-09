// 엑셀로 상품 올리기 양식 파일을 만들어 저장소에 보관합니다.
// 사용법: npm run template:build  → public/templates/product-upload-template.xlsx
//
// 칸 정의·예시·도움말은 src/lib/catalog/productTemplate.js에 있습니다. 거기를 바꾸면 이 스크립트로 파일을 다시 만들어 함께 커밋하세요.
// 앱 코드는 '@/...' 경로를 쓰므로, Node가 '@/'를 src/로 찾도록 잠깐 연결해 둡니다.
import { mkdir, writeFile } from 'node:fs/promises'
import { register } from 'node:module'

const root = new URL('../', import.meta.url)
const hooks = `
let src
export function initialize(data) { src = data.src }
export function resolve(specifier, context, next) {
  if (specifier.startsWith('@/')) return next(new URL(specifier.slice(2), src).href, context)
  return next(specifier, context)
}`
register(`data:text/javascript,${encodeURIComponent(hooks)}`, { data: { src: new URL('src/', root).href } })

const { TEMPLATE_PATH, buildTemplate } = await import('../src/lib/catalog/productTemplate.js')
const out = new URL(`public${TEMPLATE_PATH}`, root)
await mkdir(new URL('./', out), { recursive: true })
await writeFile(out, await buildTemplate())
console.log(`양식 파일을 만들었어요 → public${TEMPLATE_PATH}`)
