// 띄어쓰기·대소문자와 상관없이 찾도록 맞춥니다. ('성환배' → '성환 배' 도 찾음)
const normalize = (s) => String(s ?? '').replace(/\s/g, '').toLowerCase()

// 상품 이름·원물(품목)·한 줄 소개·태그·산지·생산자 이름에서 검색어를 찾습니다.
// list는 storefront.listStoreProducts()가 돌려준 상품 카드(DB 값)입니다.
export function searchProducts(query, list = []) {
  const q = normalize(query)
  if (!q) return list
  return list.filter((p) =>
    [p.name, p.produceItem, p.summary, p.origin, ...(p.tags ?? []), p.farmer?.name, p.unit].some((text) => normalize(text).includes(q)),
  )
}
