import { handle } from '@/lib/api/handle.js'
import { requireSeller, requireSellerAccount } from '@/lib/catalog/sellerAuth.js'
import { MAX_FILE_BYTES, previewImport } from '@/lib/catalog/productImport.js'

// 엑셀로 상품 한꺼번에 올리기 (생산자 센터 /seller/import). 판매자 로그인이 필요합니다.
// 양식 파일은 저장소에 보관한 public/templates/product-upload-template.xlsx를 그대로 내려받습니다. (productTemplate.js)
//
// POST /api/products/import            multipart: file(.xlsx·.csv), farmerId
//   저장하지 않고 상품별로 묶어 검사만 합니다.
//   응답: { items: [{ key, rows, body, photos, errors, warnings, missing, categoryLabel }], notice }
//   notice: 엑셀 안에 붙여 넣은 사진이 있어 가져오지 않았다는 안내 (없으면 null)
//   실제 저장은 상품 하나씩 /api/products/import/item으로 보냅니다.

export const POST = handle(async (request) => {
  const login = await requireSeller()
  if (login.error) return login.error

  if (Number(request.headers.get('content-length')) > MAX_FILE_BYTES + 64 * 1024) {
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

  const gate = await requireSellerAccount(form.get('farmerId') || undefined)
  if (gate.error) return gate.error

  const result = await previewImport(file, gate.account)
  if (result.error) return Response.json({ error: result.error }, { status: 400 })
  return Response.json(result)
})
