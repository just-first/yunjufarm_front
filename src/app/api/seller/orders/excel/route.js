import { handle } from '@/lib/api/handle.js'
import { requireSeller } from '@/lib/catalog/sellerAuth.js'
import { MAX_UPLOAD_BYTES, xlsxResponse } from '@/lib/excel/sheet.js'
import { shipFromSheet, shippingSheetFile } from '@/lib/seller/orderExcel.js'

// 생산자 센터 → 주문 확인 → 엑셀로 발송 처리 (src/lib/seller/orderExcel.js)
//
// GET  /api/seller/orders/excel   보낼 주문(결제 완료·상품 준비 중) 엑셀 내려받기. 송장번호 칸은 비어 있습니다.
// POST /api/seller/orders/excel   multipart: file(.xlsx), apply('1'이면 실제 발송 처리, 아니면 확인만)
//   → { results: [{ orderNo, rows, carrier, trackingNo, result, message, item? }], summary, notice }
//   주문마다 한 건 발송 처리(PATCH /api/seller/orders/{id} action: 'ship')와 같은 함수로 처리합니다.

export const GET = handle(async () => {
  const { user, error } = await requireSeller()
  if (error) return error
  const { buffer, filename } = await shippingSheetFile(user.id)
  return xlsxResponse(buffer, filename)
})

export const POST = handle(async (request) => {
  const { user, error } = await requireSeller()
  if (error) return error

  if (Number(request.headers.get('content-length')) > MAX_UPLOAD_BYTES + 64 * 1024) {
    return Response.json({ error: '파일이 너무 커요. 2MB 이하로 올려 주세요.' }, { status: 413 })
  }
  let form
  try {
    form = await request.formData()
  } catch {
    return Response.json({ error: '파일을 받지 못했어요.' }, { status: 400 })
  }
  const file = form.get('file')
  if (!(file instanceof File)) return Response.json({ error: '파일을 골라 주세요.' }, { status: 400 })

  const result = await shipFromSheet(user.id, file, { apply: form.get('apply') === '1' })
  if (result.error) return Response.json({ error: result.error }, { status: 400 })
  return Response.json(result)
})
