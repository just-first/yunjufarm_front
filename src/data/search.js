import { allProducts } from './products.js'
import { farmerOf } from './cart.js'

// 띄어쓰기·대소문자와 상관없이 찾도록 맞춥니다. ('성환배' → '성환 배' 도 찾음)
const normalize = (s) => s.replace(/\s/g, '').toLowerCase()

// 상품 이름·한 줄 소개·태그·산지·생산자 이름에서 검색어를 찾습니다.
export function searchProducts(query, list = allProducts) {
  const q = normalize(query)
  if (!q) return list
  return list.filter((p) =>
    [p.name, p.summary, p.origin, ...p.tags, farmerOf(p.id)?.name ?? '', p.maker ?? ''].some((text) => normalize(text).includes(q)),
  )
}
