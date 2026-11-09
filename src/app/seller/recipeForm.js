// 상품 등록 화면(단계별 등록 SellerWizard · 상품 관리의 고치기 SellerStudio)이 같이 쓰는 레시피 변환.

// '이렇게 드세요' 칸의 요리 이름들. 레시피는 이 요리마다 하나씩, 3개까지입니다. (서버 cleanCopy와 같은 30자)
export const MAX_RECIPES = 3
export const DISH_MAX = 30
export const dishesOf = (copy) =>
  [...new Set((copy?.dishes ?? '').split(/[,\n]/).map((d) => d.trim().slice(0, DISH_MAX)).filter(Boolean))].slice(0, MAX_RECIPES)

// 레시피는 원물(시세 비교 농산물, 없으면 상품 이름) 기준으로 저장됩니다. 서버 recipeKeyOf와 같은 값
export const recipeKeyOf = (form, copy) => (form.category !== 'base' && copy?.produce_item) || form.name.trim()

const toNumber = (text) => Number(String(text).replace(/[^0-9]/g, '')) || 0

// 레시피(배열)를 고치기 쉬운 글자로: 재료는 한 줄에 '재료 분량', 만드는 법은 한 줄에 한 단계
// uid: 화면에서 레시피를 가리키는 값(요리 이름은 바꿀 수 있어서). edited: 생산자가 고쳤거나 직접 쓴 것.
// from: DB에 저장된 레시피를 불러온 것 { key(원물 키), source } — 고치지 않으면 저장 때 다시 보내지 않습니다.
// own: '직접 쓰기'로 만든 것(요리 이름을 고칠 수 있음)
let lastUid = 0
export const recipeToEditable = (r, from = null) => ({
  uid: (lastUid += 1),
  title: r.title,
  summary: r.summary ?? '',
  cook_minutes: r.cook_minutes ? String(r.cook_minutes) : '',
  difficulty: r.difficulty ?? '',
  ingredients: (r.ingredients ?? []).map((i) => `${i.name} ${i.amount}`.trim()).join('\n'),
  steps: (r.steps ?? []).join('\n'),
  image_url: r.image_url ?? null,
  edited: false,
  own: false,
  from,
})
export const linesOf = (text) => text.split('\n').map((l) => l.trim()).filter(Boolean)
// '재료 분량' 한 줄 → { name, amount }. 이름('설탕 또는 꿀')과 분량('한 줌(약 100g)') 모두 띄어쓰기가 있을 수 있어,
// 둘째 칸부터 숫자·'약간'·'한' 같은 말로 시작하는 칸을 분량의 시작으로 봅니다. 없으면 마지막 칸이 분량입니다.
const AMOUNT_START = /^([0-9½¼¾⅓⅔]|약|한|두|세|네|반|조금|적당|취향|넉넉|살짝|소량)/
function splitIngredient(line) {
  const words = line.split(/\s+/)
  if (words.length < 2) return { name: line, amount: '' }
  const at = words.findIndex((w, i) => i > 0 && AMOUNT_START.test(w))
  const cut = at > 0 ? at : words.length - 1
  return { name: words.slice(0, cut).join(' '), amount: words.slice(cut).join(' ') }
}
export const recipeToSaved = (r) => ({
  title: r.title,
  summary: r.summary,
  cook_minutes: toNumber(r.cook_minutes) || null,
  difficulty: r.difficulty || null,
  ingredients: linesOf(r.ingredients).map(splitIngredient),
  steps: linesOf(r.steps),
})

export const DIFFICULTIES = ['쉬움', '보통', '어려움']
// '직접 쓰기'로 만든 빈 레시피
export const emptyRecipe = (title) => ({ ...recipeToEditable({ title }), edited: true, own: true })

// 요리 이름은 쉼표로 나눠 적으므로 이름 안의 쉼표·줄바꿈은 뺍니다.
export const dishName = (text) => String(text ?? '').replace(/[,\n]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, DISH_MAX)
/**
 * 요리를 '이렇게 드세요'에 넣은 소개 문구. 이미 있으면 그대로, 3개가 차 있으면 레시피 없는 요리 자리에 넣습니다.
 * 레시피는 이 칸의 요리만 저장되므로(서버 reviewRecipes) 새 레시피의 요리는 꼭 여기 들어가야 합니다. 넣을 자리가 없으면 null
 */
export function withDish(copy, dish, recipeTitles) {
  const list = dishesOf(copy)
  if (list.includes(dish)) return copy
  if (list.length < MAX_RECIPES) return { ...copy, dishes: [...list, dish].join(', ') }
  const at = list.findIndex((d) => !recipeTitles.includes(d))
  return at < 0 ? null : { ...copy, dishes: list.map((d, i) => (i === at ? dish : d)).join(', ') }
}
