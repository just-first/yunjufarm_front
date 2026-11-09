import { after } from 'next/server'
import { refreshKnowledge } from '@/lib/ai/support/prompt.js'
import { handle } from '@/lib/api/handle.js'
import { takeQuota } from '@/lib/api/quota.js'
import { DETAIL_IMAGE_SLOT, PHOTO_SLOTS } from '@/app/seller/productForm.js'
import { requireSellerAccount } from '@/lib/catalog/sellerAuth.js'
import { uploadProductImage } from '@/lib/catalog/productImages.js'
import { fetchRemoteImage } from '@/lib/catalog/remoteImage.js'
import { addSellerProduct } from '@/lib/catalog/sellerProducts.js'

// POST /api/products/import/item   엑셀 미리보기에서 고른 상품 하나를 저장합니다.
//   { body: {name, category, options, legal, details, harvest_note, seller_note},
//     photos: [{ slot, url }], publish, farmerId }
//   1) 사진 주소에서 사진을 받아 우리 버킷에 올립니다. (못 받은 사진은 빼고 이유를 돌려줍니다)
//   2) 상품 등록 폼과 같은 addSellerProduct로 저장합니다. 검사도 같습니다.
//   publish가 true여도 판매 조건(표시 항목·사진)이 안 되면 작성 중(draft)으로 저장합니다.
//   응답: { product: {id, name, slug, status}, photoErrors: [{slot, message}], draftReason }

const SLOTS = new Set([...PHOTO_SLOTS.map((p) => p.slot), DETAIL_IMAGE_SLOT])
const BODY_KEYS = ['name', 'category', 'options', 'legal', 'details', 'harvest_note', 'seller_note']

export const POST = handle(async (request) => {
  let input
  try {
    input = await request.json()
  } catch {
    return Response.json({ error: '잘못된 요청 형식입니다.' }, { status: 400 })
  }

  const gate = await requireSellerAccount(input?.farmerId)
  if (gate.error) return gate.error

  const blocked = await takeQuota(request, 'import')
  if (blocked) return Response.json({ error: blocked }, { status: 429 })

  // 엑셀에서 온 칸만 받습니다. (AI 문구·레시피 등은 엑셀로 올리지 않습니다)
  const body = Object.fromEntries(BODY_KEYS.map((k) => [k, input?.body?.[k]]))
  const photos = (Array.isArray(input?.photos) ? input.photos : [])
    .filter((p) => SLOTS.has(p?.slot) && typeof p?.url === 'string')
    .filter((p, i, list) => list.findIndex((q) => q.slot === p.slot) === i)

  const photoErrors = []
  const images = (
    await Promise.all(
      photos.map(async ({ slot, url }) => {
        const fetched = await fetchRemoteImage(url)
        if (fetched.error) return photoErrors.push({ slot, message: fetched.error }) && null
        const saved = await uploadProductImage(fetched.file, gate.account.farmer.sellerId)
        if (saved.error) return photoErrors.push({ slot, message: saved.error }) && null
        return { slot, url: saved.url }
      }),
    )
  ).filter(Boolean)

  let draftReason = null
  let result = await addSellerProduct({ ...body, images, publish: input?.publish === true }, gate.account)
  if (result.error && input?.publish === true) {
    // 판매 시작 조건이 안 되면 작성 중으로라도 저장합니다. 그 이유는 화면에 알려 줍니다.
    draftReason = result.error
    result = await addSellerProduct({ ...body, images, publish: false }, gate.account)
  }
  if (result.error) return Response.json({ error: result.error, photoErrors }, { status: 400 })

  const { id, name, slug, status } = result.product
  // 판매 중으로 올라간 상품만 상추봇 색인에 반영합니다. 여러 개를 연달아 올리므로 force 없이 불러
  // 1분에 한 번만 다시 색인합니다. (작성 중 상품은 손님·상추봇에게 안 보입니다)
  if (status !== 'draft') after(() => refreshKnowledge())
  return Response.json({ product: { id, name, slug, status }, photoErrors, draftReason }, { status: 201 })
})
