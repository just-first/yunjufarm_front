// 장바구니·주문서의 줄 계산입니다. 브라우저와 서버 어디서나 씁니다.
// 상품 정보(products)는 /api/cart/products가 DB에서 읽어 준 값입니다. (src/lib/shop/cartProducts.js)
// 중개 마켓이라 판매자마다 따로 발송하고, 배송비도 판매자별 설정(기본값 src/data/shipping.js)으로 계산합니다.

const UNAVAILABLE = { name: '판매가 끝난 상품', image: null }

/**
 * @param {{productId: string, option: string, qty: number}} item
 * @param {Record<string, object|null>} products slug → 상품 정보 (null이면 판매하지 않는 상품)
 */
export function describeLine(item, products) {
  const key = `${item.productId}|${item.option}`
  const product = products[item.productId]
  const option = product?.options.find((o) => o.label === item.option)
  if (!product || !option) {
    // 숨김·삭제된 상품이나 판매중단된 단위. 주문에서 빠지고, 화면은 지우기 버튼만 보여 줍니다.
    return {
      ...item,
      key,
      product: { id: item.productId, ...UNAVAILABLE, ...(product && { name: product.name, image: product.image }) },
      seller: '-',
      sellerId: null,
      unavailable: true,
      unitPrice: null,
      stock: 0,
      soldOut: true,
      total: 0,
    }
  }
  const unitPrice = option.price ?? null
  return {
    ...item,
    key,
    product,
    seller: product.seller.name,
    sellerId: product.seller.id,
    unavailable: false,
    unitPrice,
    // 남은 수량과 상품별 구매 제한(maxQty) 중 작은 값까지만 담을 수 있습니다.
    stock: Math.min(option.stock, product.maxQty ?? Infinity),
    soldOut: product.soldOut || option.stock <= 0,
    total: unitPrice ? unitPrice * item.qty : 0,
  }
}

export function summarize(items, products) {
  const lines = items.map((it) => describeLine(it, products))
  const buyable = lines.filter((l) => !l.soldOut && l.unitPrice)

  const groups = []
  for (const line of lines) {
    const id = line.sellerId ?? 'unavailable'
    let group = groups.find((g) => g.id === id)
    if (!group) {
      const seller = line.unavailable ? null : line.product.seller
      group = {
        id,
        name: seller?.name ?? '판매하지 않는 상품',
        fee: seller?.fee ?? 0,
        freeOver: seller ? seller.freeOver : null, // null = 무료배송 없음
        lines: [],
        subtotal: 0,
        shipping: 0,
      }
      groups.push(group)
    }
    group.lines.push(line)
  }
  for (const g of groups) {
    g.subtotal = g.lines.filter((l) => buyable.includes(l)).reduce((sum, l) => sum + l.total, 0)
    const free = g.freeOver != null && g.subtotal >= g.freeOver
    g.shipping = g.subtotal === 0 || free ? 0 : g.fee
  }

  const subtotal = groups.reduce((sum, g) => sum + g.subtotal, 0)
  const shipping = groups.reduce((sum, g) => sum + g.shipping, 0)
  return { lines, buyable, groups, subtotal, shipping, total: subtotal + shipping }
}
