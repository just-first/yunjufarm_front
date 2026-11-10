import { getProduct } from './products.js'
import { getProductDetail } from './productDetails.js'
import { farmers } from './farmers.js'
import { SHIPPING_RULES } from './shipping.js'

// 장바구니에는 상품 id·옵션·수량만 담고, 가격·재고는 볼 때마다 상품 데이터에서 다시 계산합니다.
// 판매자가 가격을 바꾸면 장바구니에도 바로 반영되게 하기 위해서입니다.

export const unitPriceOf = (product, detail, option) =>
  option === product.unit ? product.price : (detail.optionPrices[option] ?? null)

export const farmerOf = (productId) => farmers.find((f) => f.crops.includes(productId)) ?? null

export function describeLine(item) {
  const product = getProduct(item.productId)
  if (!product) return null
  const detail = getProductDetail(product.id)
  const unitPrice = unitPriceOf(product, detail, item.option)
  const farmer = farmerOf(product.id)
  return {
    ...item,
    key: `${item.productId}|${item.option}`,
    product,
    farmer,
    // 보내는 곳 이름: 농가 상품은 농가, 윤주 가공품(농축액)은 윤주
    seller: farmer?.name ?? (product.maker ? '윤주(주)농업회사법인' : `${product.origin} 생산자`),
    unitPrice,
    // 재고와 상품별 구매 제한(maxQty) 중 작은 값까지만 담을 수 있습니다.
    stock: Math.min(detail.stock, detail.maxQty ?? Infinity),
    soldOut: detail.stock <= 0,
    total: unitPrice ? unitPrice * item.qty : 0,
  }
}

// 중개 마켓이라 생산자마다 따로 발송합니다. 배송비도 생산자별로 계산합니다. (규칙: data/shipping.js)
export function summarize(items, rules = SHIPPING_RULES) {
  const lines = items.map(describeLine).filter(Boolean)
  const buyable = lines.filter((l) => !l.soldOut && l.unitPrice)

  const groups = []
  for (const line of lines) {
    const id = line.seller
    let group = groups.find((g) => g.id === id)
    if (!group) {
      group = { id, name: line.seller, lines: [], subtotal: 0, shipping: 0 }
      groups.push(group)
    }
    group.lines.push(line)
  }
  for (const g of groups) {
    g.subtotal = g.lines.filter((l) => buyable.includes(l)).reduce((sum, l) => sum + l.total, 0)
    g.shipping = g.subtotal === 0 || g.subtotal >= rules.freeOver ? 0 : rules.fee
  }

  const subtotal = groups.reduce((sum, g) => sum + g.subtotal, 0)
  const shipping = groups.reduce((sum, g) => sum + g.shipping, 0)
  return { lines, buyable, groups, subtotal, shipping, total: subtotal + shipping }
}
