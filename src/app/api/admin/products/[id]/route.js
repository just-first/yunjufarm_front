import { after } from 'next/server'
import { adminFromRequest } from '@/lib/admin/apiGuard.js'
import { audit } from '@/lib/admin/audit.js'
import { forceEditProduct, hideProduct, setProductTaxType, unhideProduct } from '@/lib/admin/products.js'
import { refreshKnowledge } from '@/lib/ai/support/prompt.js'
import { handle } from '@/lib/api/handle.js'

// 관리자 → 상품 관리에서 상품 하나를 고칩니다.
// PATCH /api/admin/products/:id
//   { action: 'hide', reason }        숨김 (사유는 생산자에게 보여 줄 말)
//   { action: 'unhide' }              숨김 해제 — 재고가 있으면 판매 중, 없으면 품절
//   { action: 'edit', price, stock }  가격·재고 강제 수정
//   { action: 'tax', taxType }        부가세 구분 ('taxable' · 'tax_free' · '' 미지정)
//   응답: { item: { id, status, price?, stock, hidden_reason, tax_type? } }

export const PATCH = handle(async (request, { params }) => {
  const admin = await adminFromRequest(request)
  if (!admin) return Response.json({ error: '관리자 권한이 필요합니다.' }, { status: 401 })

  const { id } = await params
  let body
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: '잘못된 요청 형식입니다.' }, { status: 400 })
  }

  let result
  if (body?.action === 'hide') result = await hideProduct(id, body.reason)
  else if (body?.action === 'unhide') result = await unhideProduct(id)
  else if (body?.action === 'edit') result = await forceEditProduct(id, { price: body.price, stock: body.stock })
  else if (body?.action === 'tax') result = await setProductTaxType(id, body.taxType)
  else return Response.json({ error: 'action은 hide, unhide, edit, tax 중 하나입니다.' }, { status: 400 })

  if (result.error) return Response.json({ error: result.error }, { status: result.status ?? 400 })
  audit(admin, { action: `product.${body.action}`, targetType: 'product', targetId: id, after: body })
  after(() => refreshKnowledge({ force: true })) // 상추봇이 숨긴 상품을 안내하지 않게
  return Response.json({ item: result.item })
})
